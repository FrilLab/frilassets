#!/usr/bin/env python3
"""Build and validate the FrilAssets catalog and FrilAdd v2 registry."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]
TYPES = {
    "assets": ("model", "models", "asset"),
    "icons": ("icon", "icons", "image"),
    "sprites": ("sprite", "sprites", "image"),
    "materials": ("material", "materials", "material"),
    "textures": ("texture", "textures", "texture"),
    "images": ("image", "images", "image"),
    "effects": ("effect", "effects", "other"),
    "environments": ("environment", "environments", "environment"),
    "audio": ("audio", "audio", "other"),
}
CATEGORIES = {
    "model": {"architecture", "objects", "publications", "stationery", "wedding", "elements"},
    "icon": {"elements", "interface"},
    "sprite": {"characters", "elements", "props", "tiles"},
    "material": {"paper", "wax", "fabric", "metal", "wood", "stone", "concrete"},
    "texture": {"surfaces", "patterns", "ornaments"},
    "image": {"botanical", "backgrounds", "illustrations", "frames"},
    "effect": {"elements", "transitions", "particles"},
    "environment": {"studio", "outdoor", "interior"},
    "audio": {"ambience", "music", "sound-effects"},
}
FACETS = ("tags", "themes", "useCases", "capabilities")
CREATION_METHODS = {
    "ai-generated",
    "ai-assisted",
    "procedural",
    "handmade",
    "adapted",
    "imported",
}
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
IDENTIFIER = re.compile(r"[a-z0-9][a-z0-9._-]{0,127}")
VERSION = re.compile(
    r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)"
    r"(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?"
)
SEGMENT = re.compile(r"[A-Za-z0-9._-]*[A-Za-z0-9_-]")
DEVICE = re.compile(r"(?:con|prn|aux|nul|com[1-9]|lpt[1-9])", re.IGNORECASE)
RESERVED = {".git", ".hg", ".svn", ".jj", ".friladd", ".friladd.json", "friladd.lock.json"}
MIB = 1024 * 1024
RUNTIME_FORMATS = {
    "icon": {".svg"},
    "sprite": {".png"},
    "material": {".json", ".mtlx"},
    "texture": {".png", ".webp", ".jpg", ".jpeg", ".exr", ".ktx2"},
    "image": {".svg", ".png", ".webp", ".jpg", ".jpeg", ".avif"},
    "environment": {".hdr", ".exr", ".png", ".webp", ".jpg", ".jpeg", ".ktx2"},
    "audio": {".ogg", ".wav", ".mp3", ".flac", ".m4a"},
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def object_pairs(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, f"Duplicate JSON key: {key}")
        result[key] = value
    return result


def read_json(path):
    with path.open(encoding="utf-8") as stream:
        value = json.load(stream, object_pairs_hook=object_pairs)
    require(isinstance(value, dict), f"{path}: expected a JSON object")
    return value


def string_list(value):
    require(isinstance(value, list) and all(isinstance(item, str) for item in value),
            "Expected a list of strings")
    return value


def asset_id(value):
    require(isinstance(value, str) and all(SLUG.fullmatch(part) for part in value.split("/")),
            f"Invalid asset ID: {value!r}")
    return value


def portable(value):
    require(isinstance(value, str), f"Expected a relative path: {value!r}")
    for part in value.split("/"):
        lower = part.lower()
        require(SEGMENT.fullmatch(part) and not DEVICE.fullmatch(part.split(".", 1)[0])
                and lower not in RESERVED and not lower.startswith(".friladd-"),
                f"Nonportable path: {value!r}")
    return value


def checked_path(base, value, directory=False):
    path = base
    for part in portable(value).split("/"):
        path /= part
        require(not path.is_symlink(), f"Symlink in path: {path}")
        require(any(child.name == part for child in path.parent.iterdir()), f"Missing path or case mismatch: {path}")
    require(path.is_dir() if directory else path.is_file(), f"Missing required path: {path}")
    return path


def unique_paths(paths):
    prefixes = {}
    files = set()
    for path in sorted(paths, key=str.lower):
        parts = path.split("/")
        for count in range(1, len(parts) + 1):
            prefix = "/".join(parts[:count])
            key = prefix.lower()
            require(prefixes.setdefault(key, prefix) == prefix and key not in files,
                    f"Path collision: {path}")
        files.add(path.lower())


def fingerprint(path):
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"sha256": digest, "size": path.stat().st_size}


def validate_glb(path, runtime):
    """Check the container and ensure referenced glTF buffers/images ship with it."""
    with path.open("rb") as stream:
        magic, version, length = struct.unpack("<4sII", stream.read(12))
        chunk_size, chunk_type = struct.unpack("<I4s", stream.read(8))
        require(magic == b"glTF" and version == 2 and length == path.stat().st_size
                and chunk_type == b"JSON" and 0 < chunk_size <= length - 20,
                f"Invalid GLB container: {path}")
        gltf = json.loads(stream.read(chunk_size), object_pairs_hook=object_pairs)
    for resource in gltf.get("buffers", []) + gltf.get("images", []):
        uri = resource.get("uri")
        if uri is not None and not uri.startswith("data:"):
            require(portable(uri) in runtime, f"{path}: undeclared GLB resource {uri!r}")


def inventory(manifest, base):
    files = manifest["files"]
    require(isinstance(files, dict), "files must map roles to paths")
    known = {}
    for role, values in files.items():
        for value in [values] if isinstance(values, str) else string_list(values):
            path = checked_path(base, value, directory=role.endswith("Dir"))
            if not role.endswith("Dir"):
                known[value] = path
    for group in manifest.get("distribution", {}).values():
        if not isinstance(group, list):
            continue
        for record in group:
            record = {"path": record} if isinstance(record, str) else record
            value = record["path"]
            if value.endswith("/"):
                checked_path(base, value[:-1], directory=True)
                continue
            path = checked_path(base, value)
            known[value] = path
            check_fingerprint(path, record.get("sha256"), record.get("sizeBytes"))
            for dependency in string_list(record.get("requires", [])):
                checked_path(base, dependency)
    for entry in manifest["provenance"]:
        for key in ("path", "script"):
            if key in entry:
                path = checked_path(base, entry[key])
                if key == "path":
                    check_fingerprint(path, entry.get("sha256"), entry.get("sizeBytes"))
    for value, record in manifest.get("integrity", {}).items():
        require(value in known, f"Integrity entry is not a declared file: {value}")
        require({"sha256", "size"} == record.keys(), f"Expected SHA-256 and size for {value}")
        check_fingerprint(known[value], record["sha256"], record["size"])
    if "glb" in files:
        check_fingerprint(known[files["glb"]], manifest.get("glbSha256"), manifest.get("glbSizeBytes"))
    unique_paths(known)
    return files, known


def check_fingerprint(path, digest, size):
    if digest is not None or size is not None:
        actual = fingerprint(path)
        require(digest is None or digest == actual["sha256"], f"SHA-256 mismatch: {path}")
        require(size is None or (type(size) is int and size == actual["size"]), f"Size mismatch: {path}")


def read_package(path, root, type_info):
    manifest = read_json(path)
    base = path.parent
    relative = path.relative_to(root).as_posix()
    asset_type, _, kind = type_info
    schema = manifest.get("schemaVersion", 1)
    require(type(schema) is int and schema == 1, "Unsupported asset schemaVersion")
    require(manifest.get("type", asset_type) == asset_type, "Asset type disagrees with storage root")
    require(isinstance(manifest["provenance"], list)
            and all(isinstance(item, dict) and item for item in manifest["provenance"]),
            "Expected provenance records")
    files, known = inventory(manifest, base)
    members = manifest.get("members", [])
    require(isinstance(members, list) and (not members or asset_type in {"icon", "sprite"}),
            "Only icon and sprite packages support members")
    default_runtime = [files["glb"]] if asset_type == "model" else files.get("deliverables", [])
    if asset_type == "model":
        require(len(default_runtime) == 1 and default_runtime[0].endswith(".glb") and files.get("preview"),
                "Models require a GLB and preview")
        require(files.get("source") or manifest.get("sourceException"),
                "Models require editable source or a documented exception")
    elif asset_type in {"material", "environment"}:
        require(files.get("preview"), f"{asset_type} requires a preview")
    for member in members:
        require("id" in member and "name" in member and "file" in member, "Incomplete pack member")
        require(not {"files", "version", "type", "status", "validation", "dependencies"} & member.keys(),
                "Pack members share package version, type, status, review and dependencies")
        require(member["file"] in string_list(default_runtime), "Undeclared pack member file")

    for entry in [manifest, *members]:
        data = manifest | entry
        identifier = asset_id(data["id"])
        require(isinstance(data["name"], str) and data["name"].strip(), "Missing asset name")
        version = data["version"]
        parsed = VERSION.fullmatch(version)
        require(parsed and len(version) <= 128 and all(
            not part.isdigit() or part == "0" or not part.startswith("0")
            for part in (parsed[1] or "").split(".")), f"Invalid SemVer: {version}")
        status = data["status"]
        require(status in {"draft", "released"}, f"Invalid status: {status}")
        category = data.get("category", identifier.split("/")[0] if asset_type == "model" else "other")
        require(category in CATEGORIES[asset_type] | {"other"}, f"Unknown {asset_type} category: {category}")
        fallback = default_runtime if entry is manifest else [entry["file"]]
        runtime = sorted(string_list(entry.get("runtime", fallback)))
        require(runtime and set(runtime) <= known.keys(), f"{identifier}: missing or undeclared runtime files")
        unique_paths(runtime)
        if asset_type in RUNTIME_FORMATS:
            require(any(PurePosixPath(value).suffix in RUNTIME_FORMATS[asset_type] for value in runtime),
                    f"{asset_type}: missing a supported runtime file")
        if asset_type == "model":
            require(files["glb"] in runtime, "Runtime files must include the model GLB")
            validate_glb(known[files["glb"]], runtime)

        record = {"id": identifier, "type": asset_type, "category": category, "manifest": relative}
        if entry is not manifest:
            record["packageId"] = manifest["id"]
        for key in ("name", "version", "status", "description", "assetLicense"):
            if key in data:
                record[key] = data[key]
        if "description" in record:
            require(isinstance(record["description"], str)
                    and 1 <= len(record["description"].encode("utf-8")) <= 1024,
                    "Description must be 1–1024 UTF-8 bytes")
        require(isinstance(data.get("specifications", {}), dict), "Expected a specifications object")
        for key in FACETS:
            terms = sorted(set(string_list(data.get(key, []))))
            require(all(len(term) <= 64 and SLUG.fullmatch(term) for term in terms), f"Invalid {key}")
            if terms:
                record[key] = terms
        if "creationMethods" in data:
            methods = sorted(set(string_list(data["creationMethods"])))
            require(all(method in CREATION_METHODS for method in methods),
                    f"Invalid creationMethods: {methods}")
            if methods:
                record["creationMethods"] = methods
        if "generation" in data and data["generation"] is not None:
            require(isinstance(data["generation"], dict), "Expected a generation object")
        if "creationResources" in data and data["creationResources"] is not None:
            resources = data["creationResources"]
            require(isinstance(resources, dict), "Expected a creationResources object")
            public_files = string_list(resources.get("publicFiles", []))
            require(set(public_files) <= known.keys(), f"{identifier}: undeclared creation resource file")
            unique_paths(public_files)
            for flag in ("publicPrompt", "reviewed"):
                if flag in resources:
                    require(isinstance(resources[flag], bool), f"creationResources.{flag} must be boolean")
            if "instructions" in resources and resources["instructions"] is not None:
                require(isinstance(resources["instructions"], str),
                        "creationResources.instructions must be string or null")
            if status == "draft" or resources.get("reviewed") is True:
                summary = {}
                if public_files:
                    summary["publicFiles"] = sorted(public_files)
                if resources.get("publicPrompt") is True:
                    summary["publicPrompt"] = True
                if summary:
                    record["creationResources"] = summary
        record["aliases"] = sorted(asset_id(alias) for alias in string_list(entry.get("aliases", [])))
        preview = files.get("preview")
        if isinstance(preview, list):
            require(len(preview) <= 1, "Only one catalog preview per package")
            preview = next(iter(preview), None)
        if not preview and asset_type in {"sprite", "icon", "image", "texture"}:
            preview = next(value for value in runtime if PurePosixPath(value).suffix in RUNTIME_FORMATS[asset_type])
        if preview:
            record["preview"] = (base / preview).relative_to(root).as_posix()

        license_scope = string_list(data.get("assetLicenseFiles", []))
        require(set(license_scope) <= known.keys(), f"{identifier}: undeclared license-scope file")
        require(data.get("assetLicense") != "CC0-1.0" or data["validation"].get("rightsReview") is True,
                f"{identifier}: CC0 requires rights review")
        item = None
        if status == "released":
            validation = data["validation"]
            technical = validation.get("technicalReview", validation.get("glbLoad") if asset_type == "model" else False)
            require(all(check is True for check in (validation.get("visualReview"), validation.get("rightsReview"), technical)),
                    f"{identifier}: release requires visual, technical and rights review")
            license_id = data.get("assetLicense")
            require(isinstance(license_id, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.+-]{0,127}", license_id)
                    and set(runtime) <= set(license_scope), f"{identifier}: runtime license scope is incomplete")
            require(isinstance(data["provenance"], list) and data["provenance"]
                    and all(isinstance(source, dict) and source for source in data["provenance"]),
                    f"{identifier}: missing provenance")
            notice = data.get("licenseNotice")
            require(license_id == "CC0-1.0" or notice, f"{identifier}: include the applicable license notice")
            if notice:
                require(notice in runtime, f"{identifier}: license notice must ship with runtime")
            mapped = identifier.replace("/", ".")
            require(IDENTIFIER.fullmatch(mapped), f"{identifier}: FrilAdd item ID is too long")
            require(len(record.get("tags", [])) <= 32 and len(runtime) <= 256, f"{identifier}: FrilAdd limits exceeded")
            item = {
                "id": mapped, "version": version, "kind": kind,
                "license": {"id": license_id}, "files": [],
            }
            for key in ("description", "tags"):
                if key in record:
                    item[key] = record[key]
            if notice:
                item["license"]["notice"] = known[notice].relative_to(root).as_posix()
            for value in runtime:
                file = fingerprint(known[value])
                require(file["size"] <= 100 * MIB, f"{identifier}: FrilAdd file exceeds 100 MiB")
                item["files"].append(file | {
                    "source": known[value].relative_to(root).as_posix(),
                    "target": portable(f"public/frilassets/{identifier}/{value}"),
                })
            require(sum(file["size"] for file in item["files"]) <= 512 * MIB,
                    f"{identifier}: FrilAdd installation exceeds 512 MiB")
            record["friladdId"] = mapped
        yield record, item, manifest.get("dependencies", [])


def build(root):
    records = {}
    identities = set()
    items = {}
    dependencies = {}
    for dirname, type_info in TYPES.items():
        directory = root / dirname
        require(not directory.is_symlink(), f"Symlink asset root: {directory}")
        for path in sorted(directory.rglob("manifest.json")):
            relative = path.relative_to(root).as_posix()
            require(len(path.relative_to(directory).parts) in {2, 3}, f"Invalid package layout: {relative}")
            checked_path(root, relative)
            try:
                for record, item, requires in read_package(path, root, type_info):
                    identifier = record["id"]
                    for name in [identifier, *record["aliases"]]:
                        require(name not in identities, f"Duplicate ID or alias: {name}")
                        identities.add(name)
                    records[identifier] = record
                    dependencies[identifier] = requires
                    if item:
                        require(item["id"] not in items, f"Duplicate FrilAdd item ID: {item['id']}")
                        items[item["id"]] = item
            except (ValueError, KeyError, TypeError, AttributeError, struct.error) as error:
                raise ValueError(f"{relative}: {error}") from error

    # Dependencies here describe versioned source packages. Registry payloads
    # carry their own runtime files and need no separate authoring packages.
    visiting = set()
    visited = set()

    def check_dependencies(identifier):
        require(identifier not in visiting, f"Source dependency cycle at {identifier}")
        if identifier in visited:
            return
        visiting.add(identifier)
        for dependency in dependencies[identifier]:
            source = records.get(dependency["id"])
            require(source and source["version"] == dependency["version"],
                    f"{identifier}: missing exact source dependency {dependency}")
            for value in string_list(dependency.get("files", [])):
                checked_path((root / source["manifest"]).parent, value)
            check_dependencies(source["id"])
        visiting.remove(identifier)
        visited.add(identifier)

    for identifier in records:
        check_dependencies(identifier)

    collections = []
    collection_root = root / "collections"
    require(not collection_root.is_symlink(), "Symlink collections directory")
    for path in sorted(collection_root.glob("*.json")):
        checked_path(root, path.relative_to(root).as_posix())
        collection = read_json(path)
        identifier = asset_id(collection["id"])
        require(identifier == path.stem and {"id", "name"} <= collection.keys()
                and collection.keys() <= {"id", "name", "description", "members", "match"}
                and ("members" in collection) != ("match" in collection),
                f"Invalid collection definition: {path}")
        require(isinstance(collection["name"], str) and collection["name"].strip()
                and isinstance(collection.get("description", ""), str), f"Invalid collection labels: {path}")
        if "match" in collection:
            # Every asset with at least one of these terms belongs to the collection.
            terms = set(string_list(collection.pop("match")))
            require(terms and all(len(term) <= 64 and SLUG.fullmatch(term) for term in terms), f"Invalid match terms: {path}")
            members = [key for key, record in records.items()
                       if terms.intersection(term for facet in FACETS for term in record.get(facet, []))]
            require(members, f"No asset matches this collection: {path}")
        else:
            members = string_list(collection["members"])
        require(len(members) == len(set(members)) and set(members) <= records.keys(),
                f"Unknown or duplicate collection members: {path}")
        collections.append(collection | {"members": sorted(members)})
        for member in members:
            records[member].setdefault("collections", []).append(identifier)

    result = {}
    catalog = [records[key] for key in sorted(records)]
    for prefix, public in (("registry", False), ("registry/public", True)):
        selected = [record for record in catalog if not public or record["status"] == "released"]
        eligible = {record["id"] for record in selected}
        groups = [
            group | {"members": [member for member in group["members"] if member in eligible]}
            for group in collections if not public or eligible.intersection(group["members"])
        ]
        result[f"{prefix}/assets.json"] = {"schemaVersion": 1, "assets": selected, "collections": groups}
        for asset_type, plural, _ in TYPES.values():
            result[f"{prefix}/assets-{plural}.json"] = {
                "schemaVersion": 1,
                "assets": [record for record in selected if record["type"] == asset_type],
            }
    require(len(items) <= 1000, "FrilAdd registry exceeds 1,000 items")
    unique_paths(file["target"] for item in items.values() for file in item["files"])
    result["registry.json"] = {"schemaVersion": 2, "id": "frilassets", "name": "frilassets",
                               "items": [items[key] for key in sorted(items)]}
    outputs = {name: (json.dumps(value, indent=2, ensure_ascii=False, sort_keys=True) + "\n").encode("utf-8")
               for name, value in result.items()}
    require(len(outputs["registry.json"]) <= MIB, "FrilAdd registry exceeds 1 MiB")
    return outputs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail on missing or stale generated indexes")
    args = parser.parse_args()
    try:
        outputs = build(ROOT)
        for name in outputs:
            path = ROOT
            for part in name.split("/"):
                path /= part
                require(not path.is_symlink(), f"Symlink in output path: {path}")
        if args.check:
            stale = [name for name, expected in outputs.items()
                     if not (ROOT / name).is_file() or (ROOT / name).read_bytes() != expected]
            require(not stale, f"Regenerate missing or stale indexes: {', '.join(stale)}")
        else:
            for name, content in outputs.items():
                path = ROOT / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
