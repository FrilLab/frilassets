import { inferMimeType, isPortablePath } from "../shared/taxonomy";

export interface BinaryInspection {
  detectedFormat: "png" | "glb" | "webp" | "jpeg" | "text" | "binary";
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  width: number | null;
  height: number | null;
  hasAlpha: boolean | null;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MiB FrilAdd per-file ceiling

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function isPngBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 24) return false;
  return PNG_MAGIC.every((val, idx) => bytes[idx] === val);
}

export function inspectPngIhdr(bytes: Uint8Array): { width: number; height: number; hasAlpha: boolean } {
  if (!isPngBytes(bytes)) {
    throw new Error("Invalid PNG magic header");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ihdrLen = view.getUint32(8, false);
  const chunkType = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (chunkType !== "IHDR" || ihdrLen < 13) {
    throw new Error("Missing PNG IHDR chunk");
  }
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  const colorType = bytes[25];
  if (width === 0 || height === 0 || width > 16384 || height > 16384) {
    throw new Error(`Unsupported PNG dimensions: ${width}x${height}`);
  }
  return {
    width,
    height,
    hasAlpha: colorType === 4 || colorType === 6,
  };
}

export function inspectGlbContainer(bytes: Uint8Array): void {
  if (bytes.length < 20) {
    throw new Error("GLB file too small");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const version = view.getUint32(4, true);
  const totalLength = view.getUint32(8, true);
  const jsonChunkLen = view.getUint32(12, true);
  const jsonChunkType = String.fromCharCode(bytes[16], bytes[17], bytes[18], bytes[19]);
  if (magic !== "glTF" || version !== 2 || totalLength !== bytes.length || jsonChunkType !== "JSON" || jsonChunkLen === 0 || jsonChunkLen > totalLength - 20) {
    throw new Error("Invalid GLB v2 container header");
  }
}

export function isJpegBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export function isWebpBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  return riff === "RIFF" && webp === "WEBP";
}

export async function inspectUploadedBinary(
  path: string,
  bytes: Uint8Array,
  role: "runtime" | "preview" | "creation_resource" | "source"
): Promise<BinaryInspection> {
  if (!isPortablePath(path)) {
    throw new Error(`Nonportable path: ${path}`);
  }
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error(`File size out of bounds (1..${MAX_UPLOAD_BYTES} bytes)`);
  }

  const lower = path.toLowerCase();
  const sha256 = await sha256Hex(bytes);

  if (lower.endsWith(".png")) {
    const ihdr = inspectPngIhdr(bytes);
    return {
      detectedFormat: "png",
      mimeType: "image/png",
      sizeBytes: bytes.length,
      sha256,
      width: ihdr.width,
      height: ihdr.height,
      hasAlpha: ihdr.hasAlpha,
    };
  }

  if (lower.endsWith(".glb")) {
    inspectGlbContainer(bytes);
    return {
      detectedFormat: "glb",
      mimeType: "model/gltf-binary",
      sizeBytes: bytes.length,
      sha256,
      width: null,
      height: null,
      hasAlpha: null,
    };
  }

  if (lower.endsWith(".webp")) {
    if (!isWebpBytes(bytes)) {
      throw new Error("File claims .webp extension without WEBP RIFF header");
    }
    return {
      detectedFormat: "webp",
      mimeType: "image/webp",
      sizeBytes: bytes.length,
      sha256,
      width: null,
      height: null,
      hasAlpha: null,
    };
  }

  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    if (!isJpegBytes(bytes)) {
      throw new Error("File claims JPEG extension without JPEG header");
    }
    if (role === "runtime") {
      throw new Error("Pilot runtime upload enforces verified PNG or GLB deliverables");
    }
    return {
      detectedFormat: "jpeg",
      mimeType: "image/jpeg",
      sizeBytes: bytes.length,
      sha256,
      width: null,
      height: null,
      hasAlpha: null,
    };
  }

  if (role === "runtime" && !lower.endsWith(".json")) {
    throw new Error(`Unsupported runtime file extension: ${path}`);
  }

  // Creation resources and source files (.py, .mjs, .md, .svg, .json, .blend)
  return {
    detectedFormat: lower.endsWith(".py") || lower.endsWith(".mjs") || lower.endsWith(".md") || lower.endsWith(".json") || lower.endsWith(".svg") ? "text" : "binary",
    mimeType: inferMimeType(path),
    sizeBytes: bytes.length,
    sha256,
    width: null,
    height: null,
    hasAlpha: null,
  };
}
