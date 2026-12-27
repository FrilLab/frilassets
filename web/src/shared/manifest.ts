import {
  CATEGORIES_BY_TYPE,
  CREATION_METHODS,
  FACETS,
  RUNTIME_FORMATS,
  SUPPORTED_TYPES,
  isAssetId,
  isPortablePath,
  isSemVer,
  isTerm,
  registryItemId,
  REGISTRY_KINDS,
  type AssetType,
  type FacetKey,
  type FileRole,
} from "./taxonomy.ts";

/** Asset Manifest v1. Legacy packages carry extra technical fields, which are preserved. */
export interface Manifest {
  schemaVersion?: number;
  id: string;
  type: AssetType;
  category: string;
  name: string;
  description: string;
  version: string;
  status: string;
  assetLicense?: string | null;
  licenseNotice?: string;
  files: Record<string, string | string[]>;
  creationMethods?: string[];
  provenance?: Record<string, unknown>[];
  generation?: Record<string, unknown> | null;
  creationResources?: Record<string, unknown> | null;
  specifications?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface ManifestFile {
  path: string;
  role: FileRole;
  isPublic: boolean;
}

export interface StoredFile {
  path: string;
  role: string;
  isPublic: boolean;
  sha256: string;
  size: number;
}

export class ManifestError extends Error {}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ManifestError(message);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function terms(value: unknown, field: string): string[] {
  const list = value ?? [];
  check(Array.isArray(list) && list.length <= 32 && list.every((term) => typeof term === "string" && isTerm(term)),
    `${field}: use up to 32 lowercase-hyphenated terms`);
  return [...new Set(list as string[])].sort();
}

/** Validate untrusted manifest JSON and fill the fields the platform needs. */
export function parseManifest(input: unknown): Manifest {
  check(isObject(input), "Expected a manifest object");
  const manifest = input as Record<string, unknown>;
  check((manifest.schemaVersion ?? 1) === 1, "Unsupported manifest schemaVersion");
  const text = (key: string, max: number) => {
    const value = manifest[key];
    check(typeof value === "string" && value.trim() && new TextEncoder().encode(value).length <= max,
      `${key}: enter 1 to ${max} bytes of text`);
    return value.trim();
  };
  const id = text("id", 128);
  check(isAssetId(id), "id: use two lowercase-hyphenated parts, such as image/white-silk");
  const type = (manifest.type ?? "model") as AssetType;
  check((SUPPORTED_TYPES as string[]).includes(type), `type: ${String(type)} is not supported yet`);
  const category = (manifest.category ?? id.split("/")[0]) as string;
  check((CATEGORIES_BY_TYPE[type] as readonly string[]).includes(category), `category: ${category} is not valid for ${type}`);
  const version = text("version", 128);
  check(isSemVer(version), "version: use a semantic version, such as 1.0.0");
  check(!Array.isArray(manifest.members) || manifest.members.length === 0, "Packs with members are not supported yet");
  const license = manifest.assetLicense ?? null;
  check(license === null || (typeof license === "string" && /^[A-Za-z0-9][A-Za-z0-9.+-]{0,127}$/.test(license)),
    "assetLicense: use an SPDX identifier");
  const methods = manifest.creationMethods ?? [];
  check(Array.isArray(methods) && methods.every((method) => (CREATION_METHODS as readonly unknown[]).includes(method)),
    "creationMethods: unknown method");
  const provenance = manifest.provenance ?? [];
  check(Array.isArray(provenance) && provenance.every(isObject), "provenance: expected a list of records");
  for (const key of ["generation", "creationResources", "specifications"]) {
    check(manifest[key] == null || isObject(manifest[key]), `${key}: expected an object`);
  }
  check(manifest.licenseNotice === undefined || typeof manifest.licenseNotice === "string", "licenseNotice: expected a path");
  check(isObject(manifest.files ?? {}), "files: expected roles mapped to paths");
  for (const key of Object.keys(FACETS)) terms(manifest[key], key);
  return {
    ...manifest,
    id,
    type,
    category,
    version,
    name: text("name", 120),
    description: text("description", 1024),
    status: "draft",
    assetLicense: license as string | null,
    files: (manifest.files ?? {}) as Manifest["files"],
  };
}

const list = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((item): item is string => typeof item === "string");

/**
 * Give every packaged file one platform role. `available` is the real package
 * content, so directory entries expand and undeclared files are never uploaded.
 */
export function manifestFiles(manifest: Manifest, available: string[]): ManifestFile[] {
  const present = new Set(available);
  const runtime = new Set([
    ...list(manifest.runtime),
    ...list(manifest.type === "model" ? manifest.files.glb : manifest.files.deliverables),
  ]);
  const proposed = new Set(list(manifest.creationResources?.publicFiles));
  const result = new Map<string, ManifestFile>();
  for (const [key, value] of Object.entries(manifest.files)) {
    for (const entry of list(value)) {
      const paths = present.has(entry) ? [entry] : available.filter((path) => path.startsWith(`${entry.replace(/\/$/, "")}/`));
      check(paths.length > 0, `Missing package file: ${entry}`);
      for (const path of paths) {
        check(isPortablePath(path), `Unsafe file path: ${path}`);
        const role: FileRole = runtime.has(path)
          ? "runtime"
          : key === "preview"
            ? "preview"
            : key === "source"
              ? "source"
              : "creation_resource";
        const known = result.get(path);
        if (!known || role === "runtime") {
          result.set(path, { path, role, isPublic: role === "runtime" || role === "preview" || proposed.has(path) });
        }
      }
    }
  }
  for (const path of runtime) check(result.has(path), `Missing runtime file: ${path}`);
  return [...result.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
}

const DEFAULT_KEY: Record<string, string> = {
  runtime: "deliverables",
  preview: "preview",
  source: "source",
  creation_resource: "resources",
};

/** Rebuild the manifest file map, keeping the original role names where the files still exist. */
export function fileMap(manifest: Manifest, files: StoredFile[]): Manifest["files"] {
  const remaining = new Set(files.map((file) => file.path));
  const result: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(manifest.files)) {
    const kept = list(value).filter((entry) => {
      // An entry is one file, or a directory that covers every file below it.
      const covered = files.filter((file) => file.path === entry || file.path.startsWith(`${entry.replace(/\/$/, "")}/`));
      covered.forEach((file) => remaining.delete(file.path));
      return covered.length > 0;
    });
    if (kept.length > 0) result[key] = Array.isArray(value) ? kept : kept[0];
  }
  for (const file of files) {
    if (!remaining.has(file.path)) continue;
    const key = manifest.type === "model" && file.path.endsWith(".glb") && !result.glb ? "glb" : DEFAULT_KEY[file.role];
    if (key === "glb" || (key === "preview" && !result.preview)) result[key] = file.path;
    else result[key] = [...list(result[key]), file.path];
  }
  return result;
}

/** Technical fields that may be published. Anything else stays in the private draft. */
const PUBLIC_FIELDS = [
  "aliases", "aiAssisted", "codeLicense", "creationMethods", "specifications", "licenseNotes",
  "tags", "themes", "useCases", "capabilities",
  "dimensionsMeters", "coordinateSystem", "parts", "materials", "animations", "triangleCount", "vertexCount",
  "meshCount", "materialCount", "collisionContract", "exhibitionAnchors", "performance",
];

const pick = (source: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(keys.filter((key) => source[key] != null).map((key) => [key, source[key]]));

/** The immutable manifest visitors can download. Private files and unapproved prompts are left out. */
export function releaseManifest(draft: Manifest, files: StoredFile[], reviewedAt: string): Manifest {
  const shared = files.filter((file) => file.isPublic).sort((a, b) => (a.path < b.path ? -1 : 1));
  const paths = new Set(shared.map((file) => file.path));
  const runtime = shared.filter((file) => file.role === "runtime").map((file) => file.path);
  const resources = shared.filter((file) => file.role === "creation_resource" || file.role === "source").map((file) => file.path);
  const generation = draft.generation ?? {};
  const publicPrompt = draft.creationResources?.publicPrompt === true;
  return {
    schemaVersion: 1,
    id: draft.id,
    type: draft.type,
    category: draft.category,
    name: draft.name,
    description: draft.description,
    version: draft.version,
    status: "released",
    assetLicense: draft.assetLicense,
    assetLicenseFiles: [...paths],
    ...(draft.licenseNotice ? { licenseNotice: draft.licenseNotice } : {}),
    ...pick(draft, PUBLIC_FIELDS),
    provenance: (draft.provenance ?? []).map((entry) => {
      const copy: Record<string, unknown> = { ...entry };
      delete copy.localArchivePath;
      for (const key of ["path", "script"]) {
        if (typeof copy[key] === "string" && !paths.has(copy[key])) {
          delete copy[key];
          if (key === "path") {
            delete copy.sha256;
            delete copy.sizeBytes;
          }
        }
      }
      return copy;
    }),
    generation: pick(generation, ["tool", "model", ...(publicPrompt ? ["prompt", "editingSteps"] : [])]),
    creationResources: { publicFiles: resources, publicPrompt, reviewed: true },
    files: fileMap(draft, shared),
    runtime,
    ...(draft.type === "model" && !shared.some((file) => file.role === "source")
      ? { sourceException: "The editable source is not published with this release." }
      : {}),
    integrity: Object.fromEntries(shared.map((file) => [file.path, { sha256: file.sha256, size: file.size }])),
    validation: { visualReview: true, technicalReview: true, rightsReview: true, reviewedAt },
  };
}

export interface RegistryItem {
  id: string;
  version: string;
  kind: string;
  description: string;
  tags?: string[];
  license: { id: string; notice?: string };
  files: { source: string; target: string; sha256: string; size: number }[];
}

export const fileSource = (id: string, version: string, path: string) => `files/${id}/${version}/${path}`;

export function registryItem(manifest: Manifest): RegistryItem {
  const integrity = manifest.integrity as Record<string, { sha256: string; size: number }>;
  const source = (path: string) => fileSource(manifest.id, manifest.version, path);
  const tags = terms(manifest.tags, "tags");
  return {
    id: registryItemId(manifest.id),
    version: manifest.version,
    kind: REGISTRY_KINDS[manifest.type],
    description: manifest.description,
    ...(tags.length > 0 ? { tags } : {}),
    license: {
      id: manifest.assetLicense as string,
      ...(manifest.licenseNotice ? { notice: source(manifest.licenseNotice) } : {}),
    },
    files: (manifest.runtime as string[]).map((path) => ({
      source: source(path),
      target: `public/frilassets/${manifest.id}/${path}`,
      ...integrity[path],
    })),
  };
}

export const REGISTRY_MAX_ITEMS = 1000;
export const REGISTRY_MAX_BYTES = 1024 * 1024;

export function registryJson(items: RegistryItem[]): string {
  const sorted = [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
  const text = `${JSON.stringify({ schemaVersion: 2, id: "frilassets", name: "frilassets", items: sorted }, null, 2)}\n`;
  check(items.length <= REGISTRY_MAX_ITEMS, `Registry v2 allows ${REGISTRY_MAX_ITEMS} items per snapshot`);
  check(new TextEncoder().encode(text).length <= REGISTRY_MAX_BYTES, "Registry v2 snapshots cannot exceed 1 MiB");
  return text;
}

export const isRuntimeFormat = (type: AssetType, ext: string) =>
  ((RUNTIME_FORMATS as Partial<Record<AssetType, readonly string[]>>)[type] ?? []).includes(ext);

export const facetValues = (manifest: Manifest) =>
  (Object.keys(FACETS) as FacetKey[]).flatMap((key) => terms(manifest[key], key).map((value) => ({ facet: FACETS[key], value })));
