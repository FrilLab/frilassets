export const ASSET_TYPES = [
  "model",
  "image",
  "texture",
  "sprite",
  "icon",
  "material",
  "effect",
  "environment",
  "audio",
] as const;

export type AssetType = (typeof ASSET_TYPES)[number];

export const CATEGORIES_BY_TYPE: Record<AssetType, readonly string[]> = {
  model: ["architecture", "objects", "publications", "stationery", "wedding", "elements", "other"],
  icon: ["elements", "interface", "other"],
  sprite: ["characters", "elements", "props", "tiles", "other"],
  material: ["paper", "wax", "fabric", "metal", "wood", "stone", "concrete", "other"],
  texture: ["surfaces", "patterns", "ornaments", "other"],
  image: ["botanical", "backgrounds", "illustrations", "frames", "other"],
  effect: ["elements", "transitions", "particles", "other"],
  environment: ["studio", "outdoor", "interior", "other"],
  audio: ["ambience", "music", "sound-effects", "other"],
};

export const CREATION_METHODS = [
  "ai-generated",
  "ai-assisted",
  "procedural",
  "handmade",
  "adapted",
  "imported",
] as const;

export type CreationMethod = (typeof CREATION_METHODS)[number];

export const ASSET_STATUSES = ["draft", "released", "revoked"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const FILE_ROLES = ["runtime", "preview", "creation_resource", "source"] as const;
export type FileRole = (typeof FILE_ROLES)[number];

export const SAFE_PORTABLE_SEGMENT = /^[A-Za-z0-9._-]*[A-Za-z0-9_-]$/;
export const WINDOWS_DEVICE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export const RESERVED_SEGMENTS = new Set([
  ".git",
  ".hg",
  ".svn",
  ".jj",
  ".friladd",
  ".friladd.json",
  "friladd.lock.json",
]);

export function isPortablePath(value: string): boolean {
  if (!value || value.startsWith("/") || value.includes("\\") || value.includes("..")) {
    return false;
  }
  const parts = value.split("/");
  return parts.every((part) => {
    const lower = part.toLowerCase();
    const base = part.split(".", 1)[0];
    return (
      SAFE_PORTABLE_SEGMENT.test(part) &&
      !WINDOWS_DEVICE.test(base) &&
      !RESERVED_SEGMENTS.has(lower) &&
      !lower.startsWith(".friladd-")
    );
  });
}

export function isValidSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function isValidAssetId(value: string): boolean {
  const parts = value.split("/");
  return parts.length === 2 && parts.every(isValidSlug);
}

export function isValidSemVer(value: string): boolean {
  return (
    value.length <= 128 &&
    /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(
      value
    )
  );
}

export const ALLOWED_RUNTIME_MIME_BY_EXT: Record<string, string> = {
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".json": "application/json",
  ".py": "text/x-python; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".blend": "application/octet-stream",
};

export function inferMimeType(path: string): string {
  const idx = path.lastIndexOf(".");
  if (idx === -1) return "application/octet-stream";
  const ext = path.slice(idx).toLowerCase();
  return ALLOWED_RUNTIME_MIME_BY_EXT[ext] ?? "application/octet-stream";
}
