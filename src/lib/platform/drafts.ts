import {
  facetValues,
  fileMap,
  isRuntimeFormat,
  parseManifest,
  releaseManifest,
  type Manifest,
} from "../assets/manifest";
import { FACETS, FILE_ROLES, MAX_PREVIEW_BYTES, extension, isImagePath, isPortablePath, isSemVer, mimeType, type FileRole } from "../assets/taxonomy";
import type { AdminAsset, AdminAssetSummary, AdminCollection, AdminVersion, FileDetails } from "../../types/assets";
import { buildDetail, fileRecord, type FileRow } from "./catalog";
import type { Env } from "./env";
import { HttpError, isConstraintError, readJson } from "./http";
import { bucketOf, blobKey, dropBlobs, putBlob, reserveBlobs, type BucketName } from "./storage";
import { MAX_UPLOAD_BYTES, inspectFile } from "./validation";

export interface AssetRow {
  id: string;
  type: Manifest["type"];
  category: string;
  name: string;
  description: string;
  version: string;
  asset_license: string | null;
  license_notice: string | null;
  metadata_json: string;
  revision: number;
  updated_at: string;
}

const MAX_FILES = 64;
const ADMIN_FILES = "/api/admin/files/";

export async function requireAsset(env: Env, id: string): Promise<AssetRow> {
  const row = await env.DB.prepare("SELECT * FROM assets WHERE id = ?").bind(id).first<AssetRow>();
  if (!row) throw new HttpError(404, "Asset not found");
  return row;
}

export async function listFiles(env: Env, id: string, version: string): Promise<FileRow[]> {
  const rows = await env.DB.prepare("SELECT * FROM asset_files WHERE asset_id = ? AND version = ? ORDER BY path")
    .bind(id, version)
    .all<FileRow>();
  return rows.results;
}

export const audit = (env: Env, actor: string, action: string, assetId: string | null, details: object = {}) =>
  env.DB.prepare("INSERT INTO audit_events (actor, action, asset_id, details_json, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(actor, action, assetId, JSON.stringify(details), new Date().toISOString());

/**
 * First statement of every draft write. It aborts the whole batch if the draft
 * changed since `revision`, was released, or is being published right now.
 */
export const guardDraft = (env: Env, id: string, revision: number) =>
  env.DB.prepare(
    `UPDATE assets SET updated_at = ?3, revision = CASE
       WHEN revision = ?2
        AND NOT EXISTS (SELECT 1 FROM asset_versions v WHERE v.asset_id = assets.id AND v.version = assets.version)
        AND NOT EXISTS (SELECT 1 FROM publish_operations p WHERE p.asset_id = assets.id AND p.state = 'pending')
       THEN revision + 1 ELSE 0 END
     WHERE id = ?1`
  ).bind(id, revision, new Date().toISOString());

async function writeDraft(env: Env, id: string, revision: number, statements: D1PreparedStatement[]): Promise<void> {
  try {
    await env.DB.batch([guardDraft(env, id, revision), ...statements]);
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    const released = await env.DB.prepare(
      "SELECT 1 FROM asset_versions v JOIN assets a ON a.id = v.asset_id AND a.version = v.version WHERE a.id = ?"
    )
      .bind(id)
      .first();
    throw new HttpError(
      409,
      released ? "Released versions cannot change. Start a new version first." : "This draft changed or is being published. Reload and try again."
    );
  }
}

const COLUMNS = new Set([
  "schemaVersion", "id", "type", "category", "name", "description", "version", "status", "assetLicense", "licenseNotice",
  ...Object.keys(FACETS),
]);

const metadataOf = (manifest: Manifest) =>
  JSON.stringify(Object.fromEntries(Object.entries(manifest).filter(([key]) => !COLUMNS.has(key))));

const facetStatements = (env: Env, manifest: Manifest) => [
  env.DB.prepare("DELETE FROM asset_facets WHERE asset_id = ?").bind(manifest.id),
  env.DB.prepare(
    "INSERT INTO asset_facets (asset_id, facet, value) SELECT ?, value ->> 'facet', value ->> 'value' FROM json_each(?)"
  ).bind(manifest.id, JSON.stringify(facetValues(manifest))),
];

/** Rebuild the working manifest from D1, the only editable copy. */
export async function draftManifest(env: Env, row: AssetRow, files: FileRow[]): Promise<Manifest> {
  const facets = await env.DB.prepare("SELECT facet, value FROM asset_facets WHERE asset_id = ? ORDER BY value")
    .bind(row.id)
    .all<{ facet: string; value: string }>();
  const metadata = JSON.parse(row.metadata_json) as Record<string, unknown>;
  const manifest: Manifest = {
    ...metadata,
    schemaVersion: 1,
    id: row.id,
    type: row.type,
    category: row.category,
    name: row.name,
    description: row.description,
    version: row.version,
    status: "draft",
    assetLicense: row.asset_license,
    ...(row.license_notice ? { licenseNotice: row.license_notice } : {}),
    files: (metadata.files ?? {}) as Manifest["files"],
  };
  for (const [key, facet] of Object.entries(FACETS)) {
    const values = facets.results.filter((entry) => entry.facet === facet).map((entry) => entry.value);
    if (values.length > 0) manifest[key] = values;
  }
  return { ...manifest, files: fileMap(manifest, files.map(toStored)) };
}

export const toStored = (file: FileRow) => ({
  path: file.path,
  role: file.role,
  isPublic: file.is_public === 1,
  sha256: file.sha256,
  size: file.size,
});

/** Create a draft from an Asset Manifest v1. Release claims in the manifest are never trusted. */
export async function createDraft(env: Env, actor: string, request: Request): Promise<AdminAsset> {
  const manifest = parseManifest(await readJson(request));
  const now = new Date().toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO assets (id, type, category, name, description, version, asset_license, license_notice, metadata_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        manifest.id, manifest.type, manifest.category, manifest.name, manifest.description, manifest.version,
        manifest.assetLicense ?? null, manifest.licenseNotice ?? null, metadataOf(manifest), now, now
      ),
      ...facetStatements(env, manifest),
      audit(env, actor, "create", manifest.id, { version: manifest.version }),
    ]);
  } catch (error) {
    if (isConstraintError(error)) throw new HttpError(409, `${manifest.id} already exists`);
    throw error;
  }
  return adminAsset(env, manifest.id);
}

const EDITABLE = [
  "name", "description", "category", "assetLicense", "licenseNotice", "creationMethods", "provenance", "generation",
  "creationResources", "specifications", "sourcing", "codeLicense", ...Object.keys(FACETS),
];

export async function updateDraft(env: Env, actor: string, id: string, request: Request): Promise<AdminAsset> {
  const body = await readJson(request);
  const row = await requireAsset(env, id);
  const fields = Object.keys(body).filter((key) => key !== "revision" && key !== "collections");
  const unknown = fields.find((key) => !EDITABLE.includes(key));
  if (unknown) throw new HttpError(400, `${unknown} cannot be edited`);
  const current = await draftManifest(env, row, await listFiles(env, id, row.version));
  const changes = Object.fromEntries(fields.map((key) => [key, body[key] ?? undefined]));
  // Keep the original file roles, including those of files that are not uploaded yet.
  const { files } = JSON.parse(row.metadata_json) as Manifest;
  const manifest = parseManifest({ ...current, ...changes, files });
  const statements = [
    env.DB.prepare(
      "UPDATE assets SET category = ?, name = ?, description = ?, asset_license = ?, license_notice = ?, metadata_json = ? WHERE id = ?"
    ).bind(
      manifest.category, manifest.name, manifest.description, manifest.assetLicense ?? null,
      manifest.licenseNotice ?? null, metadataOf(manifest), id
    ),
    ...facetStatements(env, manifest),
    audit(env, actor, "edit", id, { fields }),
  ];
  await writeDraft(env, id, Number(body.revision ?? row.revision), statements);
  return adminAsset(env, id);
}

/** Collections group assets and are not part of a version, so released assets can move between them. */
export async function setCollections(env: Env, actor: string, id: string, request: Request): Promise<AdminAsset> {
  const { collections } = await readJson(request);
  await requireAsset(env, id);
  const names = Array.isArray(collections) ? [...new Set(collections)] : null;
  const known = await env.DB.prepare("SELECT id FROM collections WHERE id IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(names ?? []))
    .all();
  if (!names || known.results.length !== names.length) throw new HttpError(400, "Unknown collection");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM collection_assets WHERE asset_id = ?").bind(id),
    env.DB.prepare("INSERT INTO collection_assets (collection_id, asset_id) SELECT value, ? FROM json_each(?)").bind(id, JSON.stringify(names)),
    audit(env, actor, "collections", id, { collections: names }),
  ]);
  return adminAsset(env, id);
}

export async function listCollections(env: Env): Promise<AdminCollection[]> {
  const { results } = await env.DB.prepare("SELECT id, name, description, match_terms FROM collections ORDER BY name").all<Record<string, string>>();
  return results.map(({ match_terms, ...collection }) => ({ ...collection, match: JSON.parse(match_terms) }) as AdminCollection);
}

/** `match` holds tags, themes, use cases or capabilities. Published assets with any of them join by themselves. */
export async function saveCollection(env: Env, actor: string, request: Request): Promise<{ id: string }> {
  const body = await readJson(request);
  const { id, name, description = "" } = body as Record<string, string>;
  const match = body.match ?? [];
  if (typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 64) throw new HttpError(400, "Use a lowercase-hyphenated collection ID");
  if (typeof name !== "string" || !name.trim() || name.length > 120) throw new HttpError(400, "Enter a collection name");
  if (typeof description !== "string" || description.length > 1024) throw new HttpError(400, "The description is too long");
  const isTerm = (term: unknown) => typeof term === "string" && term.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(term);
  if (!Array.isArray(match) || match.length > 32 || !match.every(isTerm)) throw new HttpError(400, "Use lowercase-hyphenated tags for the collection");
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO collections (id, name, description, match_terms) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, description = excluded.description, match_terms = excluded.match_terms`
    ).bind(id, name.trim(), description.trim(), JSON.stringify([...new Set(match)])),
    audit(env, actor, "collection", null, { id }),
  ]);
  return { id };
}

function checkRole(type: Manifest["type"], role: FileRole, path: string): void {
  const ext = extension(path);
  if (!FILE_ROLES.includes(role)) throw new HttpError(400, "Unknown file role");
  // Text files ship as license notices.
  if (role === "runtime" && !isRuntimeFormat(type, ext) && ![".md", ".txt"].includes(ext)) {
    throw new HttpError(415, `${ext || "This file type"} is not supported for ${type} assets`);
  }
  if (role === "preview" && ![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) throw new HttpError(415, "Previews must be PNG, JPEG or WebP");
}

const alwaysPublic = (role: FileRole) => role === "runtime" || role === "preview";

/** Stream one file to private storage, then check the stored bytes before it joins the draft. */
export async function uploadFile(env: Env, actor: string, id: string, path: string, request: Request): Promise<AdminAsset> {
  const params = new URL(request.url).searchParams;
  const role = (params.get("role") ?? "runtime") as FileRole;
  const sha256 = request.headers.get("X-Content-SHA256") ?? "";
  const size = Number(request.headers.get("Content-Length"));
  if (!isPortablePath(path) || path === "manifest.json") throw new HttpError(400, `This file name cannot be used: ${path}`);
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new HttpError(400, "Send the file's SHA-256 in X-Content-SHA256");
  if (!Number.isSafeInteger(size) || size <= 0 || !request.body) throw new HttpError(411, "Send a file with a Content-Length");
  if (size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Files can be up to 50 MB");
  const row = await requireAsset(env, id);
  checkRole(row.type, role, path);

  const files = await listFiles(env, id, row.version);
  const conflict = files.find((file) => file.path !== path && `${file.path.toLowerCase()}/`.startsWith(`${path.toLowerCase()}/`))
    ?? files.find((file) => file.path !== path && `${path.toLowerCase()}/`.startsWith(`${file.path.toLowerCase()}/`));
  if (conflict) throw new HttpError(409, `${path} conflicts with ${conflict.path}`);
  if (files.length >= MAX_FILES) throw new HttpError(409, `An asset can have up to ${MAX_FILES} files`);
  const previous = files.find((file) => file.path === path);

  // Bytes that are already public need no second, private copy.
  const isStored = await env.DB.prepare("SELECT 1 FROM blobs WHERE bucket = 'public' AND sha256 = ? AND size = ?").bind(sha256, size).first();
  const bucket: BucketName = isStored ? "public" : "private";
  const created = await reserveBlobs(env, bucket, [{ sha256, size }]);
  try {
    await putBlob(env, bucket, { sha256, size }, async () => request.body as ReadableStream);
    const details = await inspectFile(path, size, async (offset, length) => {
      const object = await bucketOf(env, bucket).get(blobKey(sha256), { range: { offset, length: Math.min(length, size - offset) } });
      if (!object) throw new HttpError(500, "The stored file is missing");
      return new Uint8Array(await object.arrayBuffer());
    });
    const isPublic = params.get("public") === "1" || alwaysPublic(role);
    await writeDraft(env, id, row.revision, [
      env.DB.prepare(
        `INSERT INTO asset_files (asset_id, version, path, role, is_public, bucket, sha256, size, mime, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (asset_id, version, path) DO UPDATE SET role = excluded.role, is_public = excluded.is_public,
           bucket = excluded.bucket, sha256 = excluded.sha256, size = excluded.size, mime = excluded.mime, details_json = excluded.details_json`
      ).bind(id, row.version, path, role, isPublic ? 1 : 0, bucket, sha256, size, mimeType(path), JSON.stringify(details), new Date().toISOString()),
      audit(env, actor, "upload", id, { path, role, size, sha256 }),
    ]);
  } catch (error) {
    if (created.has(sha256)) await dropBlobs(env, bucket, [sha256]);
    throw error;
  }
  if (previous && previous.sha256 !== sha256) await dropBlobs(env, previous.bucket, [previous.sha256]);
  return adminAsset(env, id);
}

export async function updateFile(env: Env, actor: string, id: string, path: string, request: Request): Promise<AdminAsset> {
  const body = await readJson(request);
  const row = await requireAsset(env, id);
  const file = (await listFiles(env, id, row.version)).find((entry) => entry.path === path);
  if (!file) throw new HttpError(404, "File not found");
  const role = (body.role ?? file.role) as FileRole;
  checkRole(row.type, role, path);
  if (body.isPublic !== undefined && typeof body.isPublic !== "boolean") throw new HttpError(400, "isPublic: expected true or false");
  // A file that changes role starts private unless the new role is always published.
  const isPublic = alwaysPublic(role) || (body.isPublic ?? (role === file.role && file.is_public === 1));
  await writeDraft(env, id, row.revision, [
    env.DB.prepare("UPDATE asset_files SET role = ?, is_public = ? WHERE asset_id = ? AND version = ? AND path = ?").bind(role, isPublic ? 1 : 0, id, row.version, path),
    audit(env, actor, "edit file", id, { path, role, isPublic }),
  ]);
  return adminAsset(env, id);
}

export async function removeFile(env: Env, actor: string, id: string, path: string): Promise<AdminAsset> {
  const row = await requireAsset(env, id);
  const file = (await listFiles(env, id, row.version)).find((entry) => entry.path === path);
  if (!file) throw new HttpError(404, "File not found");
  await writeDraft(env, id, row.revision, [
    env.DB.prepare("DELETE FROM asset_files WHERE asset_id = ? AND version = ? AND path = ?").bind(id, row.version, path),
    audit(env, actor, "remove file", id, { path }),
  ]);
  await dropBlobs(env, file.bucket, [file.sha256]);
  return adminAsset(env, id);
}

/** Delete an asset that was never released. */
export async function deleteDraft(env: Env, actor: string, id: string): Promise<void> {
  const row = await requireAsset(env, id);
  const released = await env.DB.prepare("SELECT 1 FROM asset_versions WHERE asset_id = ?").bind(id).first();
  if (released) throw new HttpError(409, "Released assets cannot be deleted. Retire or revoke the version instead.");
  await writeDraft(env, id, row.revision, [
    env.DB.prepare("DELETE FROM assets WHERE id = ?").bind(id),
    audit(env, actor, "delete draft", id, { version: row.version }),
  ]);
  // Unreferenced objects are removed by the next cleanup.
}

/** Open a new draft version that starts with the previous files. The public release stays online. */
export async function startVersion(env: Env, actor: string, id: string, request: Request): Promise<AdminAsset> {
  const { version } = await readJson(request);
  const row = await requireAsset(env, id);
  if (typeof version !== "string" || !isSemVer(version)) throw new HttpError(400, "Use a semantic version, such as 1.1.0");
  const versions = await env.DB.prepare("SELECT version FROM asset_versions WHERE asset_id = ?").bind(id).all<{ version: string }>();
  if (!versions.results.some((entry) => entry.version === row.version)) throw new HttpError(409, `Version ${row.version} is still a draft`);
  if (versions.results.some((entry) => entry.version === version)) throw new HttpError(409, `Version ${version} already exists`);
  const now = new Date().toISOString();
  await env.DB.batch([
    // Aborts everything below if another version was started meanwhile.
    env.DB.prepare("UPDATE assets SET revision = CASE WHEN version = ?1 THEN revision + 1 ELSE 0 END, version = ?2, updated_at = ?3 WHERE id = ?4").bind(
      row.version, version, now, id
    ),
    env.DB.prepare(
      `INSERT INTO asset_files (asset_id, version, path, role, is_public, bucket, sha256, size, mime, details_json, created_at)
       SELECT asset_id, ?1, path, role, is_public, bucket, sha256, size, mime, details_json, ?2
       FROM asset_files WHERE asset_id = ?3 AND version = ?4 AND role <> 'manifest'`
    ).bind(version, now, id, row.version),
    audit(env, actor, "start version", id, { version, from: row.version }),
  ]).catch((error: unknown) => {
    throw isConstraintError(error) ? new HttpError(409, "Another version was started meanwhile. Reload and try again.") : error;
  });
  return adminAsset(env, id);
}

/** Plain-language reasons a draft is not ready. Human approval is checked separately at publication. */
export function publishBlockers(manifest: Manifest, files: FileRow[]): string[] {
  const blockers: string[] = [];
  const runtime = files.filter((file) => file.role === "runtime");
  const paths = new Set(runtime.map((file) => file.path));
  if (!runtime.some((file) => isRuntimeFormat(manifest.type, extension(file.path)))) blockers.push("Add a runtime file.");
  if (manifest.type === "model" && runtime.filter((file) => file.path.endsWith(".glb")).length > 1) blockers.push("Keep one GLB per model.");
  for (const file of runtime) {
    const details = JSON.parse(file.details_json) as FileDetails;
    const base = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/") + 1) : "";
    for (const uri of details.requires ?? []) if (!paths.has(base + uri)) blockers.push(`${file.path} needs the missing file ${uri}.`);
  }
  const previews = files.filter((file) => file.role === "preview");
  const image = previews[0] ?? runtime.find((file) => isImagePath(file.path));
  if (previews.length > 1) blockers.push("Keep one preview image.");
  if (!image) blockers.push("Add a preview image.");
  else if (image.size > MAX_PREVIEW_BYTES) blockers.push("Add a preview image under 500 KB.");
  if (!manifest.assetLicense) blockers.push("Choose a license.");
  else if (manifest.assetLicense !== "CC0-1.0" && !manifest.licenseNotice) blockers.push("Add the license notice file.");
  if (manifest.licenseNotice && !paths.has(manifest.licenseNotice)) blockers.push("The license notice must be a runtime file.");
  if (!manifest.creationMethods?.length) blockers.push("Choose how the asset was made.");
  if (!manifest.provenance?.length) blockers.push("Describe where the asset came from.");
  return blockers;
}

export async function adminAsset(env: Env, id: string): Promise<AdminAsset> {
  const row = await requireAsset(env, id);
  const [files, versionRows, eventRows, collections] = await Promise.all([
    listFiles(env, id, row.version),
    env.DB.prepare("SELECT * FROM asset_versions WHERE asset_id = ? ORDER BY published_at DESC").bind(id).all<{
      version: string; status: AdminVersion["status"]; published_at: string; reviewer: string; review_json: string;
      status_reason: string | null; manifest_json: string; registry_id: string;
    }>(),
    env.DB.prepare("SELECT actor, action, details_json, created_at FROM audit_events WHERE asset_id = ? ORDER BY id DESC LIMIT 20")
      .bind(id)
      .all<{ actor: string; action: string; details_json: string; created_at: string }>(),
    env.DB.prepare("SELECT c.id, c.name FROM collections c JOIN collection_assets m ON m.collection_id = c.id WHERE m.asset_id = ? ORDER BY c.name")
      .bind(id)
      .all<{ id: string; name: string }>(),
  ]);
  const manifest = await draftManifest(env, row, files);
  const versions = versionRows.results.map((entry): AdminVersion => ({
    version: entry.version,
    status: entry.status,
    publishedAt: entry.published_at,
    reviewer: entry.reviewer,
    note: (JSON.parse(entry.review_json) as { note?: string }).note ?? "",
    reason: entry.status_reason,
  }));
  const current = versionRows.results.find((entry) => entry.version === row.version);
  return {
    revision: row.revision,
    blockers: current ? [] : publishBlockers(manifest, files),
    preview: buildDetail({
      manifest: current ? (JSON.parse(current.manifest_json) as Manifest) : releaseManifest(manifest, files.map(toStored), ""),
      files,
      status: current?.status ?? "draft",
      versions,
      collections: collections.results,
      registryId: current?.registry_id ?? null,
      urlPrefix: ADMIN_FILES,
    }),
    manifest,
    files: files.map((file) => fileRecord(file, ADMIN_FILES)),
    versions,
    events: eventRows.results.map((entry) => ({
      actor: entry.actor,
      action: entry.action,
      details: JSON.parse(entry.details_json) as Record<string, unknown>,
      at: entry.created_at,
    })),
  };
}

export async function listAdminAssets(env: Env, params: URLSearchParams): Promise<{ assets: AdminAssetSummary[]; total: number }> {
  const query = (params.get("q") ?? "").trim().toLowerCase().slice(0, 100);
  const page = Math.min(1000, Math.max(1, Number(params.get("page")) || 1));
  // instr, because D1 limits LIKE patterns to 50 bytes.
  const where = "WHERE instr(a.id, ?1) > 0 OR instr(lower(a.name), ?1) > 0";
  const [rows, count] = await env.DB.batch<AdminAssetSummary & { total: number }>([
    env.DB.prepare(
      `SELECT a.id, a.name, a.type, a.version, COALESCE(v.status, 'draft') AS status,
              c.version AS publishedVersion, a.updated_at AS updatedAt
       FROM assets a LEFT JOIN asset_versions v ON v.asset_id = a.id AND v.version = a.version
       LEFT JOIN catalog c ON c.asset_id = a.id
       ${where} ORDER BY a.updated_at DESC, a.id LIMIT 50 OFFSET ?2`
    ).bind(query, (page - 1) * 50),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM assets a ${where}`).bind(query),
  ]);
  return { assets: rows.results, total: count.results[0].total };
}

