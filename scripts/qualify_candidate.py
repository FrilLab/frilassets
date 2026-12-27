#!/usr/bin/env python3
"""Exercise a model package through FrilAdd without changing its release state.

Copies one package into a throwaway provider, builds it with build_registry, and
runs the FrilAdd install lifecycle in clean consumer projects. For a draft, only
the copy is marked as released, with test-only metadata. A pass is technical
evidence. It is not a rights review and it does not release anything.

  python3 scripts/qualify_candidate.py assets/wedding/wedding-envelope \\
      --friladd path/to/node_modules/.bin/friladd --keep .work/qualification
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from build_registry import ROOT, build, read_json, require

FIXTURE_SUFFIX = "-unapproved.fixture"


def snapshot(root):
    """Map every path under root to its bytes' digest (directories included)."""
    return {path.relative_to(root).as_posix():
            hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None
            for path in root.rglob("*")}


def make_provider(package, provider):
    """Build a registry from a copy of the package; a draft copy becomes a test release."""
    target = provider / package.relative_to(ROOT)
    shutil.copytree(package, target)
    path = target / "manifest.json"
    manifest = read_json(path)
    require("glb" in manifest["files"], "Only model packages are supported")
    runtime = manifest.get("runtime", [manifest["files"]["glb"]])
    fixture = manifest["status"] != "released"
    if fixture:
        manifest["version"] += FIXTURE_SUFFIX
        manifest.update(status="released", assetLicense="CC0-1.0", assetLicenseFiles=runtime)
        manifest["validation"]["rightsReview"] = True
        path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    outputs = build(provider)
    require(outputs == build(provider), "Registry generation is not deterministic")
    for name, content in outputs.items():
        (provider / name).parent.mkdir(parents=True, exist_ok=True)
        (provider / name).write_bytes(content)
    return json.loads(outputs["registry.json"])["items"][0], runtime, fixture


def qualify(package, friladd, work):
    provider, consumer, conflict, config = (
        work / name for name in ("provider", "consumer", "conflict", "config"))
    for directory in (provider, consumer, conflict, config):
        directory.mkdir()
    env = os.environ | {"FRILADD_CONFIG_DIR": str(config)}
    results = []

    def run(name, *args, code=0):
        done = subprocess.run([friladd, *args], cwd=consumer, env=env, text=True, capture_output=True)
        require(done.returncode == code,
                f"{name}: expected exit {code}, got {done.returncode}\n{done.stdout}{done.stderr}")
        return done

    def passed(name):
        results.append(name)
        print(f"PASS  {name}")

    public = {entry["id"] for entry in json.loads(build(ROOT)["registry.json"])["items"]}
    item, runtime, fixture = make_provider(package, provider)
    identifier = item["id"]
    require((identifier in public) != fixture, "Public registry visibility disagrees with the status")
    passed(f"public registry {'omits this draft' if fixture else 'lists this release'}")

    expected = {f"public/frilassets/{read_json(package / 'manifest.json')['id']}/{name}":
                hashlib.sha256((package / name).read_bytes()).hexdigest() for name in runtime}
    require({file["target"]: file["sha256"] for file in item["files"]} == expected,
            "Registry payload differs from the declared runtime files")
    passed(f"registry payload is exactly the runtime files: {', '.join(runtime)}")

    registry = ("--registry", str(provider / "registry.json"))
    version = run("version", "--version").stdout.strip()
    verified = json.loads(run("verify", "registry", "verify", *registry, "--json").stdout)["data"]
    require((verified["itemCount"], verified["fileCount"]) == (1, len(runtime)), "Unexpected registry counts")
    passed("registry verify")

    listed = json.loads(run("list", "list", *registry, "--json").stdout)["data"]["items"]
    found = json.loads(run("search", "search", identifier, *registry, "--json").stdout)["data"]["items"]
    require(len(listed) == len(found) == 1, "Item is not discoverable")
    info = json.loads(run("info", "info", identifier, *registry, "--json").stdout)["data"]["item"]
    require(info["version"] == item["version"] and info["license"]["id"] == item["license"]["id"],
            f"Unexpected item metadata: {info}")
    passed("list, search and info (JSON)")

    add = ("add", identifier, *registry, "--managed")
    plan = json.loads(run("dry run", *add, "--dry-run", "--json").stdout)["data"]
    require(plan["dryRun"] is True and not snapshot(consumer), "Dry run wrote to the consumer")
    passed("dry run leaves the consumer empty")

    run("add", *add)
    installed = snapshot(consumer)
    files = {name: digest for name, digest in installed.items() if digest}
    extra = {name for name in files if name not in expected}
    require({name: files.get(name) for name in expected} == expected, "Installed bytes differ from the package")
    require(extra <= {"friladd.lock.json", ".friladd/mutation.lock"}, f"Unexpected writes: {extra}")
    run("status", "status", "--check")
    run("repeat add", *add)
    require(snapshot(consumer) == installed, "Repeated add changed the project")
    passed("managed add installs exact bytes, writes nothing else, and is repeatable")

    target = consumer / next(iter(expected))
    original = target.read_bytes()
    target.unlink()
    run("status (missing)", "status", "--check", code=2)
    run("restore", "restore", identifier)
    require(snapshot(consumer) == installed, "Restore did not reproduce the installation")
    passed("missing file is detected and restored exactly")

    target.write_bytes(original + b"local edit")
    edited = snapshot(consumer)
    run("status (modified)", "status", "--check", code=2)
    for command in ("restore", "remove"):
        run(f"{command} (modified)", command, identifier, code=2)
    require(snapshot(consumer) == edited, "A local edit was not preserved")
    target.write_bytes(original)
    passed("local edit is detected and preserved by restore and remove")

    run("remove", "remove", identifier)
    require(not target.exists(), "Remove left the asset behind")
    run("reinstall", *add)
    run("status", "status", "--check")
    passed("remove, then clean reinstall")

    existing = conflict / next(iter(expected))
    existing.parent.mkdir(parents=True)
    existing.write_bytes(b"user file")
    before = snapshot(conflict)
    run("conflict", *add, "--project", str(conflict), code=2)
    require(snapshot(conflict) == before, "An existing file was changed")
    passed("existing unmanaged file is not overwritten")

    # Each hostile registry must fail and leave a fresh project untouched.
    pristine = json.loads((provider / "registry.json").read_text(encoding="utf-8"))
    unsafe = work / "unsafe"
    rejections = {}
    for label, field, value in (("target traversal", "target", "../escape.glb"),
                                ("absolute target", "target", str(work / "escape.glb")),
                                ("source traversal", "source", "../provider/registry.json"),
                                ("wrong SHA-256", "sha256", "0" * 64),
                                ("wrong size", "size", item["files"][0]["size"] + 1)):
        broken = json.loads(json.dumps(pristine))
        broken["items"][0]["files"][0][field] = value
        manifest = provider / "broken.json"
        manifest.write_text(json.dumps(broken), encoding="utf-8")
        shutil.rmtree(unsafe, ignore_errors=True)
        unsafe.mkdir()
        rejections[label] = run(label, "add", identifier, "--registry", str(manifest), "--managed",
                                "--project", str(unsafe), code=2).stderr.strip()
        require(not [name for name, digest in snapshot(unsafe).items()
                     if digest and not name.startswith(".friladd/")], f"{label} wrote files")
        manifest.unlink()
    require(not (work / "escape.glb").exists(), "Path escape")
    passed("unsafe paths and wrong hash or size are rejected without installing")

    return {"fixture": fixture, "friladd": version, "item": item, "registrySha256":
            verified["manifestSha256"], "installed": str(target), "rejections": rejections, "passed": results}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("package", type=Path)
    parser.add_argument("--friladd", required=True, help="FrilAdd executable")
    parser.add_argument("--keep", type=Path, help="New directory for the provider, consumer and report")
    args = parser.parse_args()
    friladd = shutil.which(args.friladd)
    try:
        require(friladd, f"FrilAdd executable not found: {args.friladd}")
        friladd = os.path.abspath(friladd)
        package = args.package.resolve()
        original = snapshot(package)
        with TemporaryDirectory() as temporary:
            work = Path(temporary).resolve()
            if args.keep:
                args.keep.mkdir(parents=True)
                work = args.keep.resolve()
            report = qualify(package, friladd, work)
            if args.keep:
                (work / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        require(snapshot(package) == original, "The tracked package changed")
    except (OSError, ValueError, KeyError) as error:
        sys.exit(f"FAIL  {error}")
    print(f"All {len(report['passed'])} checks passed with {report['friladd']} "
          f"({'test-only fixture' if report['fixture'] else 'released package'}; not a release approval)")


if __name__ == "__main__":
    main()
