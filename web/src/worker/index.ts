import {
  createDraftAsset,
  getStorageStats,
  publishAsset,
  revokeAsset,
  startDraftVersion,
  updateDraftAsset,
  uploadAssetFile,
} from "./admin";
import { isLocalDraftPreviewAllowed, verifyAdminRequest } from "./auth";
import { buildLiveRegistryV2, getAssetDetailById, queryCatalog, type AssetFileRow } from "./catalog";
import type { Env } from "./env";

function extractAssetIdFromSuffix(suffix: string): string | null {
  const decoded = decodeURIComponent(suffix).replace(/^\/+|\/+$/g, "");
  const parts = decoded.split("/");
  if (parts.length !== 2) return null;
  return `${parts[0]}/${parts[1]}`;
}

async function serveStoredFile(
  request: Request,
  env: Env,
  file: AssetFileRow | null
): Promise<Response> {
  if (!file) {
    return Response.json({ error: "File not found" }, { status: 404 });
  }
  const bucket = file.r2_bucket === "public" ? env.PUBLIC_BUCKET : env.PRIVATE_BUCKET;
  const object = await bucket.get(file.r2_key);
  if (!object) {
    return Response.json({ error: "Stored object missing" }, { status: 404 });
  }

  const url = new URL(request.url);
  const forceDownload = url.searchParams.get("download") === "1";
  const filename = file.path.split("/").pop() ?? "download";
  const headers = new Headers();
  headers.set("Content-Type", file.mime_type);
  headers.set("Content-Length", String(file.size_bytes));
  headers.set("ETag", `"${file.sha256}"`);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-FrilAssets-Sha256", file.sha256);

  const isExecutableOrActive =
    file.path.endsWith(".py") ||
    file.path.endsWith(".mjs") ||
    file.path.endsWith(".svg") ||
    file.path.endsWith(".html");

  if (forceDownload || isExecutableOrActive) {
    headers.set("Content-Disposition", `attachment; filename="${filename}"`);
  } else {
    headers.set("Content-Disposition", `inline; filename="${filename}"`);
  }

  if (file.path.endsWith(".svg") || isExecutableOrActive) {
    headers.set("Content-Security-Policy", "sandbox; default-src 'none'");
  }

  if (file.r2_bucket === "public") {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  } else {
    headers.set("Cache-Control", "private, no-store");
  }

  return new Response(object.body, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Public health check
    if (pathname === "/api/health" && request.method === "GET") {
      return Response.json({
        ok: true,
        environment: env.ENVIRONMENT,
        localDraftPreviewAvailable: isLocalDraftPreviewAllowed(request, env),
      });
    }

    // 2. Public Registry v2 endpoint (released assets only)
    if (pathname === "/registry.json" && request.method === "GET") {
      try {
        const registry = await buildLiveRegistryV2(env);
        return new Response(JSON.stringify(registry, null, 2) + "\n", {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=60",
          },
        });
      } catch (err) {
        return Response.json({ error: err instanceof Error ? err.message : "Registry build failed" }, { status: 500 });
      }
    }

    // 3. Public catalog endpoints (released assets only!)
    if (pathname === "/api/assets" && request.method === "GET") {
      const data = await queryCatalog(env, url.searchParams, "public-released");
      return Response.json(data, {
        headers: { "Cache-Control": "public, max-age=30" },
      });
    }

    if (pathname.startsWith("/api/assets/") && request.method === "GET") {
      const assetId = extractAssetIdFromSuffix(pathname.slice("/api/assets/".length));
      if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
      const detail = await getAssetDetailById(env, assetId, "public-released");
      if (!detail) return Response.json({ error: "Asset not found" }, { status: 404 });
      return Response.json({ asset: detail });
    }

    if (pathname.startsWith("/api/files/public/") && request.method === "GET") {
      const fileId = decodeURIComponent(pathname.slice("/api/files/public/".length));
      const file = await env.DB.prepare(
        `SELECT f.* FROM asset_files f
         JOIN assets a ON a.id = f.asset_id
         WHERE f.id = ? AND f.r2_bucket = 'public' AND f.is_public_download = 1
           AND a.status = 'released' AND a.is_public = 1`
      )
        .bind(fileId)
        .first<AssetFileRow>();
      return serveStoredFile(request, env, file);
    }

    // 4. Strictly isolated Local Dev Draft Preview routes (403 outside localhost + local-dev)
    if (pathname.startsWith("/api/dev-preview/")) {
      if (!isLocalDraftPreviewAllowed(request, env)) {
        return Response.json(
          { error: "Local draft preview is disabled outside localhost local-dev environment" },
          { status: 403 }
        );
      }
      if (pathname === "/api/dev-preview/assets" && request.method === "GET") {
        const data = await queryCatalog(env, url.searchParams, "local-dev-preview");
        return Response.json(data, { headers: { "Cache-Control": "no-store" } });
      }
      if (pathname.startsWith("/api/dev-preview/assets/") && request.method === "GET") {
        const assetId = extractAssetIdFromSuffix(pathname.slice("/api/dev-preview/assets/".length));
        if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
        const detail = await getAssetDetailById(env, assetId, "local-dev-preview");
        if (!detail) return Response.json({ error: "Asset not found" }, { status: 404 });
        return Response.json({ asset: detail }, { headers: { "Cache-Control": "no-store" } });
      }
      if (pathname.startsWith("/api/dev-preview/files/") && request.method === "GET") {
        const fileId = decodeURIComponent(pathname.slice("/api/dev-preview/files/".length));
        const file = await env.DB.prepare("SELECT * FROM asset_files WHERE id = ?")
          .bind(fileId)
          .first<AssetFileRow>();
        return serveStoredFile(request, env, file);
      }
    }

    // 5. Private Admin & Private File endpoints (require cryptographic Access JWT verification)
    if (pathname.startsWith("/api/files/private/")) {
      const auth = await verifyAdminRequest(request, env);
      if (auth instanceof Response) return auth;
      const fileId = decodeURIComponent(pathname.slice("/api/files/private/".length));
      const file = await env.DB.prepare("SELECT * FROM asset_files WHERE id = ?")
        .bind(fileId)
        .first<AssetFileRow>();
      return serveStoredFile(request, env, file);
    }

    if (pathname.startsWith("/api/admin/")) {
      const auth = await verifyAdminRequest(request, env);
      if (auth instanceof Response) return auth;

      if (pathname === "/api/admin/session" && request.method === "GET") {
        const storage = await getStorageStats(env);
        return Response.json({
          authenticated: true,
          email: auth.email,
          environment: env.ENVIRONMENT,
          storage,
        });
      }

      if (pathname === "/api/admin/storage" && request.method === "GET") {
        const storage = await getStorageStats(env);
        return Response.json({ storage });
      }

      if (pathname === "/api/admin/assets" && request.method === "GET") {
        const data = await queryCatalog(env, url.searchParams, "admin");
        return Response.json(data, { headers: { "Cache-Control": "no-store" } });
      }

      if (pathname === "/api/admin/assets" && request.method === "POST") {
        return createDraftAsset(request, env, auth);
      }

      if (pathname.startsWith("/api/admin/assets/")) {
        const rest = pathname.slice("/api/admin/assets/".length);
        if (rest.endsWith("/files") && request.method === "POST") {
          const assetId = extractAssetIdFromSuffix(rest.slice(0, -"/files".length));
          if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
          return uploadAssetFile(request, env, auth, assetId);
        }
        if (rest.endsWith("/versions") && request.method === "POST") {
          const assetId = extractAssetIdFromSuffix(rest.slice(0, -"/versions".length));
          if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
          return startDraftVersion(request, env, auth, assetId);
        }
        if (rest.endsWith("/publish") && request.method === "POST") {
          const assetId = extractAssetIdFromSuffix(rest.slice(0, -"/publish".length));
          if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
          return publishAsset(env, auth, assetId);
        }
        if (rest.endsWith("/revoke") && request.method === "POST") {
          const assetId = extractAssetIdFromSuffix(rest.slice(0, -"/revoke".length));
          if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
          return revokeAsset(env, auth, assetId);
        }
        const assetId = extractAssetIdFromSuffix(rest);
        if (!assetId) return Response.json({ error: "Invalid asset ID" }, { status: 400 });
        if (request.method === "GET") {
          const detail = await getAssetDetailById(env, assetId, "admin");
          if (!detail) return Response.json({ error: "Asset not found" }, { status: 404 });
          return Response.json({ asset: detail });
        }
        if (request.method === "PATCH") {
          return updateDraftAsset(request, env, auth, assetId);
        }
      }
    }

    if (pathname.startsWith("/api/")) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    // 6. Serve Static Assets SPA fallback
    return env.ASSETS.fetch(request);
  },
};
