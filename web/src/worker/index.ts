import { registryJson } from "../shared/manifest";
import { isAssetId } from "../shared/taxonomy";
import { verifyAdminRequest } from "./auth";
import { parseFilePath, publicDetail, publicFile, queryCatalog, type FileRow } from "./catalog";
import {
  adminAsset, createDraft, deleteDraft, listAdminAssets, removeFile, saveCollection, setCollections, startVersion,
  updateDraft, updateFile, uploadFile,
} from "./drafts";
import type { Env } from "./env";
import { HttpError, errorResponse, json } from "./http";
import { renderPage, robots, sitemap } from "./pages";
import { publish, setVersionStatus } from "./publish";
import { blobKey, bucketOf, reconcile, storageStats } from "./storage";

const DAY = 24 * 60 * 60;

/** Stream one stored file. Active formats are sandboxed, and source code is always a download. */
async function serveFile(request: Request, env: Env, file: FileRow, cache: string): Promise<Response> {
  const etag = `"${file.sha256}"`;
  const headers = new Headers({
    "Content-Type": file.mime,
    ETag: etag,
    "Accept-Ranges": "bytes",
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
    "Cross-Origin-Resource-Policy": "cross-origin",
  });
  const name = file.path.slice(file.path.lastIndexOf("/") + 1);
  const isDownload = new URL(request.url).searchParams.has("download") || !/^(?:image|model)\//.test(file.mime);
  headers.set("Content-Disposition", `${isDownload ? "attachment" : "inline"}; filename="${name}"`);
  if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
  headers.set("Content-Length", String(file.size));
  if (request.method === "HEAD") return new Response(null, { headers });

  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("Range") ?? "");
  const start = Number(match?.[1]);
  const end = match?.[2] ? Math.min(Number(match[2]), file.size - 1) : file.size - 1;
  const range = match && start <= end ? { offset: start, length: end - start + 1 } : undefined;
  const object = await bucketOf(env, file.bucket).get(blobKey(file.sha256), range ? { range } : {});
  if (!object) throw new HttpError(500, "The stored file is missing");
  if (range) {
    headers.set("Content-Length", String(range.length));
    headers.set("Content-Range", `bytes ${start}-${end}/${file.size}`);
  }
  return new Response(object.body, { status: range ? 206 : 200, headers });
}

async function serveRegistry(env: Env, id: string): Promise<Response> {
  const known = await env.DB.prepare("SELECT 1 FROM registry_snapshots WHERE id = ? LIMIT 1").bind(id).first();
  const object = known ? await env.PUBLIC_BUCKET.get(blobKey(id)) : null;
  if (!object) throw new HttpError(404, "Registry snapshot not found");
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: `"${id}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function handleAdmin(request: Request, env: Env, path: string): Promise<Response> {
  const auth = await verifyAdminRequest(request, env);
  if (auth instanceof Response) return auth;
  const { method } = request;
  const actor = auth.email;
  const url = new URL(request.url);

  if (path === "session" && method === "GET") {
    return json({ email: actor, environment: env.ENVIRONMENT, storage: await storageStats(env) });
  }
  if (path === "assets" && method === "GET") return json(await listAdminAssets(env, url.searchParams));
  if (path === "assets" && method === "POST") return json(await createDraft(env, actor, request), { status: 201 });
  if (path === "collections" && method === "GET") {
    return json((await env.DB.prepare("SELECT id, name, description FROM collections ORDER BY name").all()).results);
  }
  if (path === "collections" && method === "POST") return json(await saveCollection(env, actor, request));
  if (path === "blobs" && method === "GET") {
    // Inventory for backups, ordered so a cursor can resume it.
    const rows = await env.DB.prepare("SELECT bucket, sha256, size FROM blobs WHERE bucket || '/' || sha256 > ? ORDER BY bucket, sha256 LIMIT 500")
      .bind(url.searchParams.get("after") ?? "")
      .all();
    return json(rows.results);
  }
  const blob = /^blobs\/(private|public)\/([0-9a-f]{64})$/.exec(path);
  if (blob && method === "GET") {
    const object = await bucketOf(env, blob[1] as "private" | "public").get(blobKey(blob[2]));
    if (!object) throw new HttpError(404, "Object not found");
    return new Response(object.body, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  }
  if (path === "reconcile" && method === "POST") return json(await reconcile(env, url.searchParams.get("cursor") ?? undefined));
  if (path.startsWith("files/") && (method === "GET" || method === "HEAD")) {
    const target = parseFilePath(path.slice("files/".length));
    const file = target
      ? await env.DB.prepare("SELECT * FROM asset_files WHERE asset_id = ? AND version = ? AND path = ?")
          .bind(target.id, target.version, target.path)
          .first<FileRow>()
      : null;
    if (!file) throw new HttpError(404, "File not found");
    return serveFile(request, env, file, "private, no-store");
  }

  const [root, type, slug, action, ...rest] = path.split("/");
  const id = `${type}/${slug}`;
  if (root !== "assets" || !isAssetId(id)) throw new HttpError(404, "Not found");
  const filePath = rest.join("/");
  switch (`${method} ${action ?? ""}`) {
    case "GET ":
      return json(await adminAsset(env, id));
    case "PATCH ":
      return json(await updateDraft(env, actor, id, request));
    case "DELETE ":
      await deleteDraft(env, actor, id);
      return json({ deleted: id });
    case "PUT files":
      return json(await uploadFile(env, actor, id, filePath, request));
    case "PATCH files":
      return json(await updateFile(env, actor, id, filePath, request));
    case "DELETE files":
      return json(await removeFile(env, actor, id, filePath));
    case "PUT collections":
      return json(await setCollections(env, actor, id, request));
    case "POST versions":
      return json(await startVersion(env, actor, id, request), { status: 201 });
    case "POST publish":
      return json(await publish(env, actor, id, request));
    case "POST status":
      return json(await setVersionStatus(env, actor, id, request));
    default:
      throw new HttpError(404, "Not found");
  }
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw new HttpError(400, "Invalid URL");
  }
  if (pathname.startsWith("/api/admin/")) return handleAdmin(request, env, pathname.slice("/api/admin/".length));
  if (request.method !== "GET" && request.method !== "HEAD") throw new HttpError(405, "Method not allowed");

  if (pathname === "/api/health") return json({ ok: true });
  if (pathname === "/api/assets") return json(await queryCatalog(env, url.searchParams), { cache: "public, max-age=60" });
  if (pathname.startsWith("/api/assets/")) {
    const id = pathname.slice("/api/assets/".length);
    const asset = isAssetId(id) ? await publicDetail(env, id, url.searchParams.get("version")) : null;
    if (!asset) throw new HttpError(404, "Asset not found");
    return json(asset, { cache: "public, max-age=60" });
  }
  // Registry files resolve next to their manifest, so both URL forms reach the same object.
  const file = /^(?:\/registry\/[0-9a-f]{64})?\/files\/(.+)$/.exec(pathname);
  if (file) {
    const target = parseFilePath(file[1]);
    if (!target) throw new HttpError(404, "File not found");
    // One day, not immutable: revoked files must leave caches.
    return serveFile(request, env, await publicFile(env, target), `public, max-age=${DAY}`);
  }
  const registry = /^\/registry\/([0-9a-f]{64})\/registry\.json$/.exec(pathname);
  if (registry) return serveRegistry(env, registry[1]);
  if (pathname === "/registry.json") {
    const latest = await env.DB.prepare("SELECT id FROM registry_snapshots ORDER BY seq DESC LIMIT 1").first<{ id: string }>();
    if (!latest) return new Response(registryJson([]), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
    return new Response(null, {
      status: 302,
      headers: { Location: `/registry/${latest.id}/registry.json`, "Cache-Control": "public, max-age=60" },
    });
  }
  if (pathname === "/sitemap.xml") return sitemap(env, url.origin);
  if (pathname === "/robots.txt") return robots(env, url.origin);
  if (pathname.startsWith("/api/")) throw new HttpError(404, "Not found");
  return renderPage(request, env);
}

/** Pages and searches that are the same for every visitor. */
const isCacheable = (request: Request) =>
  request.method === "GET" && /^\/(?:$|assets\/|api\/assets(?:\/|$)|sitemap\.xml$)/.test(new URL(request.url).pathname);

/** Reuse public responses for their short lifetime, so traffic does not turn into database reads. */
async function handleCached(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
  const cache = caches.default;
  const cached = await cache.match(request.url);
  if (cached) return cached;
  const response = await handle(request, env);
  if (response.ok && response.headers.get("Cache-Control")?.startsWith("public")) {
    context.waitUntil(cache.put(request.url, response.clone()));
  }
  return response;
}

export default {
  async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
    try {
      return await (isCacheable(request) ? handleCached(request, env, context) : handle(request, env));
    } catch (error) {
      return errorResponse(error);
    }
  },
} satisfies ExportedHandler<Env>;
