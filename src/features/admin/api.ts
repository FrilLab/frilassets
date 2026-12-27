import { isRuntimeFormat, manifestFiles, type Manifest } from "@/lib/assets/manifest";
import { extension, type AssetType, type FileRole } from "@/lib/assets/taxonomy";
import type { AdminAsset } from "@/types/assets";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error("Could not connect. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (response.ok && body) return body;
  throw new Error(body?.error ?? "Something went wrong. Try again.");
}

export const send = <T = AdminAsset>(method: string, path: string, body?: unknown) =>
  api<T>(`/api/admin/${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

async function hash(file: Blob): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function uploadFile(id: string, path: string, file: Blob, role: FileRole, isPublic = false): Promise<AdminAsset> {
  return api<AdminAsset>(`/api/admin/assets/${id}/files/${path}?role=${role}&public=${isPublic ? 1 : 0}`, {
    method: "PUT",
    headers: { "X-Content-SHA256": await hash(file) },
    body: file,
  });
}

/** Best first guess for a dropped file. Everything unknown stays a private source file. */
export function guessRole(type: AssetType, path: string): FileRole {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  if (/^preview\.(?:png|jpe?g|webp)$/.test(name)) return "preview";
  if (/^licen[sc]e(?:[.-].*)?$/.test(name) || isRuntimeFormat(type, extension(path))) return "runtime";
  return "source";
}

const PREVIEW_SIZE = 960;

/** Small WebP preview, so catalog pages never load full-size images. */
export async function makePreview(file: Blob): Promise<Blob | null> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, PREVIEW_SIZE / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const preview = await canvas.convertToBlob({ type: "image/webp", quality: 0.85 });
  // Browsers without WebP encoding return PNG instead.
  return preview.type === "image/webp" ? preview : null;
}

/** Create a draft from a repository package folder that contains manifest.json. */
export async function importFolder(files: File[], onProgress: (message: string) => void): Promise<string> {
  const paths = new Map(files.map((file) => [file.webkitRelativePath.split("/").slice(1).join("/"), file]));
  const source = paths.get("manifest.json");
  if (!source) throw new Error("Choose a folder that contains manifest.json");
  const manifest = JSON.parse(await source.text()) as Manifest;
  const planned = manifestFiles({ ...manifest, type: manifest.type ?? "model" }, [...paths.keys()]);
  const { preview } = await send("POST", "assets", manifest);
  for (const [index, file] of planned.entries()) {
    onProgress(`Uploading ${index + 1} of ${planned.length}: ${file.path}`);
    await uploadFile(preview.id, file.path, paths.get(file.path) as File, file.role, file.isPublic);
  }
  return preview.id;
}
