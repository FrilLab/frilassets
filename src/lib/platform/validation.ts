import { extension, isImagePath } from "../assets/taxonomy";
import type { FileDetails } from "../../types/assets";
import { HttpError } from "./http";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_SVG_BYTES = 1024 * 1024;
const MAX_GLTF_JSON_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS_PER_SIDE = 16384;

/** Reads part of a stored object, so large files never sit in Worker memory. */
export type RangeReader = (offset: number, length: number) => Promise<Uint8Array>;

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function fail(message: string): never {
  throw new HttpError(422, message);
}

function dimensions(width: number, height: number): { width: number; height: number } {
  if (!(width > 0 && height > 0 && width <= MAX_PIXELS_PER_SIDE && height <= MAX_PIXELS_PER_SIDE)) {
    fail(`Unsupported image dimensions: ${width} × ${height}`);
  }
  return { width, height };
}

async function inspectPng(read: RangeReader, size: number): Promise<FileDetails> {
  const head = await read(0, 64 * 1024);
  const tail = await read(Math.max(0, size - 12), 12);
  if (size < 45 || ascii(head, 1, 4) !== "PNG" || head[0] !== 0x89 || ascii(head, 12, 16) !== "IHDR" || ascii(tail, 4, 8) !== "IEND") {
    fail("This is not a complete PNG file");
  }
  const view = viewOf(head);
  let hasAlpha = head[25] === 4 || head[25] === 6;
  for (let offset = 8; !hasAlpha && offset + 8 <= head.length; offset += 12 + view.getUint32(offset)) {
    const chunk = ascii(head, offset + 4, offset + 8);
    if (chunk === "tRNS") hasAlpha = true;
    if (chunk === "IDAT") break;
  }
  return { ...dimensions(view.getUint32(16), view.getUint32(20)), hasAlpha };
}

async function inspectJpeg(read: RangeReader, size: number): Promise<FileDetails> {
  const head = await read(0, 512 * 1024);
  const tail = await read(Math.max(0, size - 2), 2);
  if (head[0] !== 0xff || head[1] !== 0xd8 || tail[0] !== 0xff || tail[1] !== 0xd9) fail("This is not a complete JPEG file");
  const view = viewOf(head);
  for (let offset = 2; offset + 9 < head.length && head[offset] === 0xff; ) {
    const marker = head[offset + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { ...dimensions(view.getUint16(offset + 7), view.getUint16(offset + 5)), hasAlpha: false };
    }
    offset += 2 + view.getUint16(offset + 2);
  }
  return fail("Could not read the JPEG dimensions");
}

async function inspectWebp(read: RangeReader, size: number): Promise<FileDetails> {
  const head = await read(0, 64);
  if (head.length < 30 || ascii(head, 0, 4) !== "RIFF" || ascii(head, 8, 12) !== "WEBP" || viewOf(head).getUint32(4, true) + 8 !== size) {
    fail("This is not a complete WebP file");
  }
  const view = viewOf(head);
  const uint24 = (offset: number) => view.getUint16(offset, true) | (head[offset + 2] << 16);
  switch (ascii(head, 12, 16)) {
    case "VP8X":
      return { ...dimensions(uint24(24) + 1, uint24(27) + 1), hasAlpha: (head[20] & 0x10) !== 0 };
    case "VP8L": {
      const bits = view.getUint32(21, true);
      return { ...dimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1), hasAlpha: ((bits >>> 28) & 1) === 1 };
    }
    case "VP8 ":
      return { ...dimensions(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff), hasAlpha: false };
    default:
      return fail("Unsupported WebP variant");
  }
}

/** Conservative allowlist-style check: static artwork only, nothing active or external. */
export function inspectSvg(text: string): FileDetails {
  const source = text.replace(/<!--[\s\S]*?-->/g, "");
  if (!/^\uFEFF?\s*(?:<\?xml[^>]*\?>\s*)?<svg[\s>]/.test(source) || !/<\/svg>\s*$/.test(source)) fail("This is not an SVG file");
  const banned: [RegExp, string][] = [
    [/<!(?:DOCTYPE|ENTITY)/i, "document type declarations"],
    [/<\?(?!xml\s)/i, "processing instructions"],
    [/<\s*(?:[\w-]+:)?(?:script|foreignObject|iframe|embed|object|audio|video|handler|set|animate\w*)\b/i, "active content"],
    [/[\s"'/]on[a-z]+\s*=/i, "event handlers"],
    [/(?:javascript|vbscript)\s*:/i, "script links"],
    [/@import|url\(\s*["']?\s*(?!#)/i, "external styles"],
    [/\b(?:href|src)\s*=\s*(?!["'])/i, "unquoted references"],
    [/\b(?:href|src)\s*=\s*["']\s*(?!#|data:image\/(?:png|jpeg|webp);)/i, "external references"],
    [/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i, "custom entities"],
    [/\b(?:href|src|style)\s*=\s*["'][^"']*&#/i, "encoded references"],
  ];
  for (const [pattern, label] of banned) if (pattern.test(source)) fail(`SVG files cannot contain ${label}`);
  const root = /<svg[^>]*>/.exec(source)?.[0] ?? "";
  const box = /\bviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(root);
  const attribute = (name: string) => Number(new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)(?:px)?["']`).exec(root)?.[1]);
  const width = attribute("width") || Number(box?.[1]);
  const height = attribute("height") || Number(box?.[2]);
  if (!width || !height) fail("Add a viewBox or a width and height to the SVG");
  return { ...dimensions(width, height), hasAlpha: true };
}

interface Gltf {
  asset?: { version?: string };
  buffers?: { uri?: string }[];
  images?: { uri?: string }[];
  meshes?: { primitives?: { indices?: number; mode?: number; attributes?: Record<string, number> }[] }[];
  accessors?: { count?: number }[];
  materials?: unknown[];
  animations?: unknown[];
}

async function inspectGlb(read: RangeReader, size: number): Promise<FileDetails> {
  const head = await read(0, 20);
  if (head.length < 20 || ascii(head, 0, 4) !== "glTF" || ascii(head, 16, 20) !== "JSON") fail("This is not a GLB file");
  const view = viewOf(head);
  const length = view.getUint32(12, true);
  if (view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== size || length === 0 || length > size - 20) {
    fail("The GLB file is damaged or incomplete");
  }
  if (length > MAX_GLTF_JSON_BYTES) fail("The GLB scene description is too large");
  let gltf: Gltf;
  try {
    gltf = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(await read(20, length))) as Gltf;
  } catch {
    return fail("The GLB scene description is not valid JSON");
  }
  if (gltf.asset?.version !== "2.0") fail("Only glTF 2.0 models are supported");
  const primitives = (gltf.meshes ?? []).flatMap((mesh) => mesh.primitives ?? []);
  if (primitives.length === 0) fail("The GLB file has no meshes");
  let triangles = 0;
  for (const primitive of primitives) {
    const accessor = gltf.accessors?.[primitive.indices ?? primitive.attributes?.POSITION ?? -1];
    if (typeof accessor?.count !== "number") fail("The GLB geometry is damaged");
    if ((primitive.mode ?? 4) === 4) triangles += Math.floor(accessor.count / 3);
  }
  return {
    meshes: gltf.meshes?.length ?? 0,
    triangles,
    materials: gltf.materials?.length ?? 0,
    animations: gltf.animations?.length ?? 0,
    requires: [...(gltf.buffers ?? []), ...(gltf.images ?? [])]
      .map((resource) => resource.uri)
      .filter((uri): uri is string => typeof uri === "string" && !uri.startsWith("data:")),
  };
}

/** Check real bytes against the claimed file type and return measured facts. */
export async function inspectFile(path: string, size: number, read: RangeReader): Promise<FileDetails> {
  switch (extension(path)) {
    case ".png":
      return inspectPng(read, size);
    case ".jpg":
    case ".jpeg":
      return inspectJpeg(read, size);
    case ".webp":
      return inspectWebp(read, size);
    case ".glb":
      return inspectGlb(read, size);
    case ".svg":
      if (size > MAX_SVG_BYTES) fail("SVG files can be up to 1 MB");
      return inspectSvg(new TextDecoder().decode(await read(0, size)));
    default:
      if (isImagePath(path)) fail("Unsupported image format");
      return {};
  }
}
