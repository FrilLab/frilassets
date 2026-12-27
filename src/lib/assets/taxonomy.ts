export const CATEGORIES_BY_TYPE = {
  model: ["architecture", "objects", "publications", "stationery", "wedding", "elements", "other"],
  image: ["botanical", "backgrounds", "illustrations", "frames", "other"],
  texture: ["surfaces", "patterns", "ornaments", "other"],
  sprite: ["characters", "elements", "props", "tiles", "other"],
  icon: ["elements", "interface", "other"],
  material: ["paper", "wax", "fabric", "metal", "wood", "stone", "concrete", "other"],
  effect: ["elements", "transitions", "particles", "other"],
  environment: ["studio", "outdoor", "interior", "other"],
  audio: ["ambience", "music", "sound-effects", "other"],
} as const satisfies Record<string, readonly string[]>;

export type AssetType = keyof typeof CATEGORIES_BY_TYPE;

/** Runtime formats with server validation and a preview. Other catalog types cannot be registered yet. */
export const RUNTIME_FORMATS = {
  model: [".glb"],
  image: [".png", ".jpg", ".jpeg", ".webp", ".svg"],
  texture: [".png", ".jpg", ".jpeg", ".webp"],
  sprite: [".png"],
  icon: [".svg"],
} as const satisfies Partial<Record<AssetType, readonly string[]>>;

export type SupportedType = keyof typeof RUNTIME_FORMATS;
export const SUPPORTED_TYPES = Object.keys(RUNTIME_FORMATS) as SupportedType[];

/** FrilAdd Registry v2 kinds. Matches scripts/build_registry.py. */
export const REGISTRY_KINDS: Record<AssetType, string> = {
  model: "asset",
  icon: "image",
  sprite: "image",
  image: "image",
  material: "material",
  texture: "texture",
  environment: "environment",
  effect: "other",
  audio: "other",
};

export const CREATION_METHODS = [
  "ai-generated",
  "ai-assisted",
  "procedural",
  "handmade",
  "adapted",
  "imported",
] as const;

export const FILE_ROLES = ["runtime", "preview", "creation_resource", "source"] as const;
export type FileRole = (typeof FILE_ROLES)[number];

/** Larger images need a separate preview, so catalog pages stay light. */
export const MAX_PREVIEW_BYTES = 500 * 1024;
/** Images above this size get a small preview automatically, so catalog pages stay light. */
export const AUTO_PREVIEW_BYTES = 100 * 1024;

export const FACETS = { tags: "tag", themes: "theme", useCases: "use_case", capabilities: "capability" } as const;
export type FacetKey = keyof typeof FACETS;

const SEGMENT = /^[A-Za-z0-9._-]*[A-Za-z0-9_-]$/;
const DEVICE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const RESERVED = new Set([".git", ".hg", ".svn", ".jj", ".friladd", ".friladd.json", "friladd.lock.json"]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** Same rules as portable() in scripts/build_registry.py. */
export function isPortablePath(value: string): boolean {
  return (
    value.length <= 512 &&
    value.split("/").every((part) => {
      const lower = part.toLowerCase();
      return (
        SEGMENT.test(part) &&
        !DEVICE.test(part.split(".", 1)[0]) &&
        !RESERVED.has(lower) &&
        !lower.startsWith(".friladd-")
      );
    })
  );
}

export const isTerm = (value: string) => value.length <= 64 && SLUG.test(value);
export const isSemVer = (value: string) => value.length <= 128 && SEMVER.test(value);
export const registryItemId = (assetId: string) => assetId.replaceAll("/", ".");

export function isAssetId(value: string): boolean {
  const parts = value.split("/");
  return value.length <= 128 && parts.length === 2 && parts.every((part) => SLUG.test(part));
}

const MIME_TYPES: Record<string, string> = {
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  // Source code is only ever offered as a plain-text download.
  ".py": "text/plain; charset=utf-8",
  ".mjs": "text/plain; charset=utf-8",
  ".blend": "application/octet-stream",
};

export function extension(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

export const mimeType = (path: string) => MIME_TYPES[extension(path)] ?? "application/octet-stream";
export const isImagePath = (path: string) => mimeType(path).startsWith("image/");
