import {
  CATEGORIES_BY_TYPE,
  CREATION_METHODS,
  FILE_ROLES,
  isPortablePath,
  isValidAssetId,
  isValidSemVer,
  type AssetType,
  type CreationMethod,
  type FileRole,
} from "../shared/taxonomy";
import type { StorageStats } from "../shared/types";
import { getAssetDetailById, type AssetFileRow, type AssetRow } from "./catalog";
import type { AuthContext, Env } from "./env";
import { inspectUploadedBinary, sha256Hex } from "./validation";

const DEFAULT_MAX_STORAGE_BYTES = 8 * 1024 * 1024 * 1024; // 8 GB conservative initial allocation

function getMaxStorageBytes(env: Env): number {
  const raw = env.MAX_STORAGE_BYTES ? Number.parseInt(env.MAX_STORAGE_BYTES, 10) : NaN;
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_STORAGE_BYTES;
}

export async function getStorageStats(env: Env): Promise<StorageStats> {
  const rows = await env.DB.prepare(
    "SELECT r2_bucket, COALESCE(SUM(size_bytes), 0) AS total_bytes, COUNT(*) AS obj_count FROM asset_files GROUP BY r2_bucket"
  ).all<{ r2_bucket: string; total_bytes: number; obj_count: number }>();

  let privateBytes = 0;
  let publicBytes = 0;
  let objectCount = 0;
  for (const row of rows.results ?? []) {
    objectCount += row.obj_count;
    if (row.r2_bucket === "private") privateBytes += row.total_bytes;
    else if (row.r2_bucket === "public") publicBytes += row.total_bytes;
  }
  const totalBytes = privateBytes + publicBytes;
  const maxStorageBytes = getMaxStorageBytes(env);
  return {
    totalBytes,
    privateBytes,
    publicBytes,
    maxStorageBytes,
    utilizationFraction: totalBytes / maxStorageBytes,
    objectCount,
    uploadsBlocked: totalBytes >= maxStorageBytes,
  };
}

async function writeAuditEvent(
  env: Env,
  actor: string,
  action: string,
  assetId: string | null,
  details: Record<string, unknown>
): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO audit_events (id, actor, action, asset_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  )
    .bind(crypto.randomUUID(), actor, action, assetId, JSON.stringify(details), new Date().toISOString())
    .run();
}

async function syncFacetTags(
  env: Env,
  assetId: string,
  facet: "tag" | "theme" | "use_case" | "capability",
  values: string[]
): Promise<void> {
  const clean = Array.from(new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean)));
  await env.DB.prepare("DELETE FROM asset_tags WHERE asset_id = ? AND facet = ?")
    .bind(assetId, facet)
    .run();
  for (const term of clean) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(term) || term.length > 64) {
      throw new Error(`Invalid ${facet} term: ${term}`);
    }
    await env.DB.prepare("INSERT OR IGNORE INTO tags (tag) VALUES (?)").bind(term).run();
    await env.DB.prepare("INSERT INTO asset_tags (asset_id, tag, facet) VALUES (?, ?, ?)")
      .bind(assetId, term, facet)
      .run();
  }
}

export async function createDraftAsset(
  request: Request,
  env: Env,
  auth: AuthContext
): Promise<Response> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid JSON payload" }, { status: 400 });

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const type = typeof body.type === "string" ? (body.type.trim() as AssetType) : "image";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const version = typeof body.version === "string" ? body.version.trim() : "0.1.0";

  if (!isValidAssetId(id)) {
    return Response.json({ error: "Asset ID must use <type>/<slug> lowercase kebab-case" }, { status: 400 });
  }
  if (!CATEGORIES_BY_TYPE[type]?.includes(category)) {
    return Response.json({ error: `Invalid category ${category} for type ${type}` }, { status: 400 });
  }
  if (!name || name.length > 120) {
    return Response.json({ error: "Valid asset name required" }, { status: 400 });
  }
  if (!isValidSemVer(version)) {
    return Response.json({ error: "Invalid SemVer version" }, { status: 400 });
  }

  const existing = await env.DB.prepare("SELECT id FROM assets WHERE id = ?").bind(id).first();
  if (existing) {
    return Response.json({ error: `Asset ${id} already exists` }, { status: 409 });
  }

  const rawMethods = Array.isArray(body.creationMethods) ? body.creationMethods : [];
  const creationMethods = Array.from(new Set(rawMethods.map(String))).filter((m): m is CreationMethod =>
    (CREATION_METHODS as readonly string[]).includes(m)
  );
  const slug = id.split("/")[1];
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO assets (
      id, slug, type, category, name, description, current_version, status, is_public,
      asset_license, code_license, ai_assisted, creation_methods_json, generation_json,
      creation_resources_json, specifications_json, provenance_json, sourcing_json, validation_json,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', 0, NULL, 'MIT', ?, ?, ?, ?, '{}', ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      slug,
      type,
      category,
      name,
      description,
      version,
      creationMethods.includes("ai-generated") || creationMethods.includes("ai-assisted") ? 1 : 0,
      JSON.stringify(creationMethods),
      body.generation ? JSON.stringify(body.generation) : null,
      body.creationResources ? JSON.stringify(body.creationResources) : JSON.stringify({ publicPrompt: false, publicFiles: [], reviewed: false }),
      JSON.stringify(Array.isArray(body.provenance) ? body.provenance : []),
      body.sourcing ? JSON.stringify(body.sourcing) : null,
      JSON.stringify({ visualReview: false, technicalReview: false, rightsReview: false }),
      now,
      now
    )
    .run();

  if (Array.isArray(body.tags)) await syncFacetTags(env, id, "tag", body.tags.map(String));
  if (Array.isArray(body.themes)) await syncFacetTags(env, id, "theme", body.themes.map(String));
  if (Array.isArray(body.useCases)) await syncFacetTags(env, id, "use_case", body.useCases.map(String));
  if (Array.isArray(body.capabilities)) await syncFacetTags(env, id, "capability", body.capabilities.map(String));

  await writeAuditEvent(env, auth.email, "asset.create_draft", id, { type, category, version });
  const detail = await getAssetDetailById(env, id, "admin");
  return Response.json({ asset: detail }, { status: 201 });
}

async function ensureMutableDraftVersion(env: Env, row: AssetRow): Promise<Response | null> {
  if (row.status !== "draft") {
    return Response.json(
      { error: `Version ${row.current_version} is ${row.status} and immutable; create a new draft version first` },
      { status: 409 }
    );
  }
  const frozen = await env.DB.prepare(
    "SELECT status FROM asset_versions WHERE asset_id = ? AND version = ?"
  )
    .bind(row.id, row.current_version)
    .first<{ status: string }>();
  if (frozen) {
    return Response.json(
      { error: `Version ${row.current_version} already has an immutable version record (${frozen.status}); bump version first` },
      { status: 409 }
    );
  }
  return null;
}

export async function startDraftVersion(
  request: Request,
  env: Env,
  auth: AuthContext,
  assetId: string
): Promise<Response> {
  const row = await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(assetId).first<AssetRow>();
  if (!row) {
    return Response.json({ error: "Asset not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const nextVersion = typeof body?.version === "string" ? body.version.trim() : "";
  if (!isValidSemVer(nextVersion) || nextVersion === row.current_version) {
    return Response.json({ error: "Provide a valid new SemVer version distinct from current version" }, { status: 400 });
  }
  const existingVersion = await env.DB.prepare(
    "SELECT id FROM asset_versions WHERE asset_id = ? AND version = ?"
  )
    .bind(assetId, nextVersion)
    .first();
  if (existingVersion) {
    return Response.json({ error: `Version ${nextVersion} already exists` }, { status: 409 });
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE assets
     SET current_version = ?, status = 'draft', is_public = 0,
         validation_json = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(nextVersion, JSON.stringify({ visualReview: false, technicalReview: false, rightsReview: false }), now, assetId)
    .run();

  await writeAuditEvent(env, auth.email, "asset.start_draft_version", assetId, {
    previousVersion: row.current_version,
    nextVersion,
  });
  const detail = await getAssetDetailById(env, assetId, "admin");
  return Response.json({ asset: detail }, { status: 201 });
}

export async function updateDraftAsset(
  request: Request,
  env: Env,
  auth: AuthContext,
  assetId: string
): Promise<Response> {
  const row = await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(assetId).first<AssetRow>();
  if (!row) {
    return Response.json({ error: "Asset not found" }, { status: 404 });
  }
  const immutableError = await ensureMutableDraftVersion(env, row);
  if (immutableError) return immutableError;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid JSON payload" }, { status: 400 });

  const name = typeof body.name === "string" ? body.name.trim() : row.name;
  const description = typeof body.description === "string" ? body.description.trim() : row.description;
  const category = typeof body.category === "string" ? body.category.trim() : row.category;
  const assetLicense =
    body.assetLicense === null
      ? null
      : typeof body.assetLicense === "string"
        ? body.assetLicense.trim() || null
        : row.asset_license;

  if (!CATEGORIES_BY_TYPE[row.type as AssetType]?.includes(category)) {
    return Response.json({ error: `Invalid category ${category} for type ${row.type}` }, { status: 400 });
  }

  let creationMethodsJson = row.creation_methods_json;
  if (Array.isArray(body.creationMethods)) {
    const valid = Array.from(new Set(body.creationMethods.map(String))).filter((m) =>
      (CREATION_METHODS as readonly string[]).includes(m)
    );
    creationMethodsJson = JSON.stringify(valid);
  }

  const generationJson = body.generation !== undefined ? JSON.stringify(body.generation) : row.generation_json;
  const resourcesJson =
    body.creationResources !== undefined ? JSON.stringify(body.creationResources) : row.creation_resources_json;
  const validationJson = body.validation !== undefined ? JSON.stringify(body.validation) : row.validation_json;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `UPDATE assets
     SET name = ?, description = ?, category = ?, asset_license = ?,
         creation_methods_json = ?, generation_json = ?, creation_resources_json = ?,
         validation_json = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      name,
      description,
      category,
      assetLicense,
      creationMethodsJson,
      generationJson,
      resourcesJson,
      validationJson,
      now,
      assetId
    )
    .run();

  if (Array.isArray(body.tags)) await syncFacetTags(env, assetId, "tag", body.tags.map(String));
  if (Array.isArray(body.themes)) await syncFacetTags(env, assetId, "theme", body.themes.map(String));
  if (Array.isArray(body.useCases)) await syncFacetTags(env, assetId, "use_case", body.useCases.map(String));
  if (Array.isArray(body.capabilities)) await syncFacetTags(env, assetId, "capability", body.capabilities.map(String));

  await writeAuditEvent(env, auth.email, "asset.update_metadata", assetId, { fields: Object.keys(body) });
  const detail = await getAssetDetailById(env, assetId, "admin");
  return Response.json({ asset: detail });
}

export async function uploadAssetFile(
  request: Request,
  env: Env,
  auth: AuthContext,
  assetId: string
): Promise<Response> {
  const row = await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(assetId).first<AssetRow>();
  if (!row) {
    return Response.json({ error: "Asset not found" }, { status: 404 });
  }
  const immutableError = await ensureMutableDraftVersion(env, row);
  if (immutableError) return immutableError;

  const storage = await getStorageStats(env);
  if (storage.uploadsBlocked) {
    return Response.json({ error: "Storage budget reached (8 GB guardrail); uploads blocked" }, { status: 507 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return Response.json({ error: "Expected multipart/form-data upload" }, { status: 400 });
  }

  const file = form.get("file");
  const pathRaw = form.get("path");
  const roleRaw = form.get("role");

  if (!(file instanceof File)) {
    return Response.json({ error: "Missing uploaded file field" }, { status: 400 });
  }
  const filePath = typeof pathRaw === "string" && pathRaw.trim() ? pathRaw.trim() : file.name;
  const role = typeof roleRaw === "string" ? (roleRaw.trim() as FileRole) : "runtime";

  if (!isPortablePath(filePath)) {
    return Response.json({ error: `Nonportable file path: ${filePath}` }, { status: 400 });
  }
  if (!(FILE_ROLES as readonly string[]).includes(role)) {
    return Response.json({ error: `Invalid file role: ${role}` }, { status: 400 });
  }

  const existingPrivate = await env.DB.prepare(
    "SELECT id, size_bytes FROM asset_files WHERE asset_id = ? AND version = ? AND path = ? AND role = ? AND r2_bucket = 'private'"
  )
    .bind(assetId, row.current_version, filePath, role)
    .first<{ id: string; size_bytes: number }>();

  const bytes = new Uint8Array(await file.arrayBuffer());
  const netAdditionalBytes = bytes.byteLength - (existingPrivate?.size_bytes ?? 0);
  if (storage.totalBytes + netAdditionalBytes > storage.maxStorageBytes) {
    return Response.json({ error: "Upload would exceed aggregate storage budget" }, { status: 507 });
  }

  let inspection;
  try {
    inspection = await inspectUploadedBinary(filePath, bytes, role);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Invalid file" }, { status: 400 });
  }

  const r2Key = `staging/${assetId}/${row.current_version}/${role}/${filePath}`;
  await env.PRIVATE_BUCKET.put(r2Key, bytes, {
    httpMetadata: { contentType: inspection.mimeType },
    customMetadata: {
      sha256: inspection.sha256,
      assetId,
      version: row.current_version,
      role,
    },
  });

  const fileId = existingPrivate?.id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO asset_files (
      id, asset_id, version, role, path, r2_bucket, r2_key, mime_type, size_bytes,
      sha256, width, height, has_alpha, is_public_download, created_at
    ) VALUES (?, ?, ?, ?, ?, 'private', ?, ?, ?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(asset_id, version, path, role, r2_bucket) DO UPDATE SET
      r2_key = excluded.r2_key,
      mime_type = excluded.mime_type,
      size_bytes = excluded.size_bytes,
      sha256 = excluded.sha256,
      width = excluded.width,
      height = excluded.height,
      has_alpha = excluded.has_alpha,
      is_public_download = 0`
  )
    .bind(
      fileId,
      assetId,
      row.current_version,
      role,
      filePath,
      r2Key,
      inspection.mimeType,
      inspection.sizeBytes,
      inspection.sha256,
      inspection.width,
      inspection.height,
      inspection.hasAlpha === null ? null : inspection.hasAlpha ? 1 : 0,
      now
    )
    .run();

  await writeAuditEvent(env, auth.email, "asset.upload_file", assetId, {
    path: filePath,
    role,
    sizeBytes: inspection.sizeBytes,
    sha256: inspection.sha256,
  });

  const detail = await getAssetDetailById(env, assetId, "admin");
  return Response.json({ uploaded: inspection, asset: detail }, { status: 201 });
}

export async function publishAsset(
  env: Env,
  auth: AuthContext,
  assetId: string
): Promise<Response> {
  const row = await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(assetId).first<AssetRow>();
  if (!row) {
    return Response.json({ error: "Asset not found" }, { status: 404 });
  }

  const validation = JSON.parse(row.validation_json || "{}") as Record<string, unknown>;
  const technicalOk = validation.technicalReview === true || (row.type === "model" && validation.glbLoad === true);
  if (validation.visualReview !== true || !technicalOk || validation.rightsReview !== true) {
    return Response.json(
      { error: "Release blocked: visualReview, technicalReview (or glbLoad), and rightsReview must all be true" },
      { status: 400 }
    );
  }
  if (!row.asset_license) {
    return Response.json({ error: "Release blocked: explicit assetLicense required" }, { status: 400 });
  }

  const existingPublished = await env.DB.prepare(
    "SELECT * FROM asset_versions WHERE asset_id = ? AND version = ? AND status = 'released'"
  )
    .bind(assetId, row.current_version)
    .first();
  if (existingPublished) {
    return Response.json(
      { error: `Version ${row.current_version} is already released and immutable; bump version to publish changes` },
      { status: 409 }
    );
  }

  const privateFilesRes = await env.DB.prepare(
    "SELECT * FROM asset_files WHERE asset_id = ? AND version = ? AND r2_bucket = 'private'"
  )
    .bind(assetId, row.current_version)
    .all<AssetFileRow>();
  const privateFiles = privateFilesRes.results ?? [];

  const resourcesCfg = JSON.parse(row.creation_resources_json || "{}") as {
    reviewed?: boolean;
    publicFiles?: string[];
  };
  const approvedPublicResourcePaths = new Set(resourcesCfg.reviewed ? resourcesCfg.publicFiles ?? [] : []);

  const eligibleToPublish = privateFiles.filter(
    (f) =>
      f.role === "runtime" ||
      f.role === "preview" ||
      (f.role === "creation_resource" && approvedPublicResourcePaths.has(f.path))
  );

  if (!eligibleToPublish.some((f) => f.role === "runtime")) {
    return Response.json({ error: "Release blocked: at least one runtime file is required" }, { status: 400 });
  }

  // Reserve and enforce aggregate storage budget for the additional public release copies.
  const existingPublicRes = await env.DB.prepare(
    "SELECT path, role, size_bytes FROM asset_files WHERE asset_id = ? AND version = ? AND r2_bucket = 'public'"
  )
    .bind(assetId, row.current_version)
    .all<{ path: string; role: string; size_bytes: number }>();
  const existingPublicSize = new Map(
    (existingPublicRes.results ?? []).map((item) => [`${item.role}:${item.path}`, item.size_bytes])
  );
  let additionalPublicBytes = 0;
  for (const file of eligibleToPublish) {
    additionalPublicBytes += file.size_bytes - (existingPublicSize.get(`${file.role}:${file.path}`) ?? 0);
  }
  const storage = await getStorageStats(env);
  if (storage.totalBytes + additionalPublicBytes > storage.maxStorageBytes) {
    return Response.json(
      { error: "Publish would exceed aggregate storage budget (8 GB guardrail)" },
      { status: 507 }
    );
  }

  const opId = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO publish_operations (id, asset_id, version, state, details_json, created_at, updated_at) VALUES (?, ?, ?, 'pending', '{}', ?, ?)"
  )
    .bind(opId, assetId, row.current_version, now, now)
    .run();

  const stagedKeys: string[] = [];
  const insertedPublicIds: string[] = [];
  let insertedVersion = false;
  const previousStatus = row.status;
  const previousIsPublic = row.is_public;
  try {
    for (const file of eligibleToPublish) {
      const object = await env.PRIVATE_BUCKET.get(file.r2_key);
      if (!object) {
        throw new Error(`Missing private staging object: ${file.r2_key}`);
      }
      const bytes = new Uint8Array(await object.arrayBuffer());
      const actualHash = await sha256Hex(bytes);
      if (actualHash !== file.sha256 || bytes.byteLength !== file.size_bytes) {
        throw new Error(`Integrity check failed before publish for ${file.path}`);
      }

      const publicKey = `releases/${assetId}/${row.current_version}/${file.path}`;
      await env.PUBLIC_BUCKET.put(publicKey, bytes, {
        httpMetadata: { contentType: file.mime_type },
        customMetadata: {
          sha256: actualHash,
          assetId,
          version: row.current_version,
          role: file.role,
        },
      });
      stagedKeys.push(publicKey);

      const pubFileId = `${file.id}-pub`;
      await env.DB.prepare(
        `INSERT INTO asset_files (
          id, asset_id, version, role, path, r2_bucket, r2_key, mime_type, size_bytes,
          sha256, width, height, has_alpha, is_public_download, created_at
        ) VALUES (?, ?, ?, ?, ?, 'public', ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT(asset_id, version, path, role, r2_bucket) DO UPDATE SET
          r2_key = excluded.r2_key,
          size_bytes = excluded.size_bytes,
          sha256 = excluded.sha256,
          width = excluded.width,
          height = excluded.height,
          has_alpha = excluded.has_alpha,
          is_public_download = 1`
      )
        .bind(
          pubFileId,
          assetId,
          row.current_version,
          file.role,
          file.path,
          publicKey,
          file.mime_type,
          file.size_bytes,
          file.sha256,
          file.width,
          file.height,
          file.has_alpha,
          now
        )
        .run();
      insertedPublicIds.push(pubFileId);
    }

    await env.DB.prepare("UPDATE publish_operations SET state = 'staged', updated_at = ? WHERE id = ?")
      .bind(now, opId)
      .run();

    const snapshot = {
      id: row.id,
      version: row.current_version,
      status: "released",
      assetLicense: row.asset_license,
      files: eligibleToPublish.map((f) => ({ path: f.path, role: f.role, sha256: f.sha256, sizeBytes: f.size_bytes })),
    };

    await env.DB.prepare(
      `INSERT INTO asset_versions (id, asset_id, version, status, asset_license, manifest_json, published_at, created_at)
       VALUES (?, ?, ?, 'released', ?, ?, ?, ?)
       ON CONFLICT(asset_id, version) DO UPDATE SET
         status = 'released',
         asset_license = excluded.asset_license,
         manifest_json = excluded.manifest_json,
         published_at = excluded.published_at`
    )
      .bind(crypto.randomUUID(), assetId, row.current_version, row.asset_license, JSON.stringify(snapshot), now, now)
      .run();
    insertedVersion = true;

    await env.DB.prepare("UPDATE assets SET status = 'released', is_public = 1, updated_at = ? WHERE id = ?")
      .bind(now, assetId)
      .run();

    await env.DB.prepare("UPDATE publish_operations SET state = 'completed', updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), opId)
      .run();

    await writeAuditEvent(env, auth.email, "asset.publish", assetId, {
      version: row.current_version,
      stagedCount: stagedKeys.length,
    });
  } catch (err) {
    // Reconcile both R2 public objects and D1 public inventory/version state on failure.
    for (const key of stagedKeys) {
      await env.PUBLIC_BUCKET.delete(key).catch(() => undefined);
    }
    for (const pubFileId of insertedPublicIds) {
      await env.DB.prepare("DELETE FROM asset_files WHERE id = ?").bind(pubFileId).run().catch(() => undefined);
    }
    if (insertedVersion) {
      await env.DB.prepare("DELETE FROM asset_versions WHERE asset_id = ? AND version = ?")
        .bind(assetId, row.current_version)
        .run()
        .catch(() => undefined);
    }
    await env.DB.prepare("UPDATE assets SET status = ?, is_public = ?, updated_at = ? WHERE id = ?")
      .bind(previousStatus, previousIsPublic, new Date().toISOString(), assetId)
      .run()
      .catch(() => undefined);
    await env.DB.prepare("UPDATE publish_operations SET state = 'rolled_back', details_json = ?, updated_at = ? WHERE id = ?")
      .bind(
        JSON.stringify({
          error: err instanceof Error ? err.message : "Publish error",
          rolledBackPublicKeys: stagedKeys.length,
          rolledBackFileRows: insertedPublicIds.length,
        }),
        new Date().toISOString(),
        opId
      )
      .run()
      .catch(() => undefined);
    return Response.json(
      { error: err instanceof Error ? err.message : "Publish operation failed" },
      { status: 500 }
    );
  }

  const detail = await getAssetDetailById(env, assetId, "admin");
  return Response.json({ asset: detail });
}

export async function revokeAsset(
  env: Env,
  auth: AuthContext,
  assetId: string
): Promise<Response> {
  const row = await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(assetId).first<AssetRow>();
  if (!row) {
    return Response.json({ error: "Asset not found" }, { status: 404 });
  }
  const now = new Date().toISOString();
  await env.DB.prepare("UPDATE assets SET status = 'revoked', is_public = 0, updated_at = ? WHERE id = ?")
    .bind(now, assetId)
    .run();
  await env.DB.prepare("UPDATE asset_versions SET status = 'revoked', revoked_at = ? WHERE asset_id = ? AND version = ?")
    .bind(now, assetId, row.current_version)
    .run();
  await env.DB.prepare("UPDATE asset_files SET is_public_download = 0 WHERE asset_id = ? AND version = ?")
    .bind(assetId, row.current_version)
    .run();
  await writeAuditEvent(env, auth.email, "asset.revoke", assetId, { version: row.current_version });
  const detail = await getAssetDetailById(env, assetId, "admin");
  return Response.json({ asset: detail });
}
