import { registryItem, registryJson, releaseManifest, type Manifest, type RegistryItem } from "../assets/manifest";
import type { AdminAsset } from "../../types/assets";
import { catalogStatements, type FileRow } from "./catalog";
import { adminAsset, audit, draftManifest, listFiles, publishBlockers, requireAsset, toStored } from "./drafts";
import type { Env } from "./env";
import { HttpError, MAX_JSON_BYTES, isConstraintError, readJson } from "./http";
import { blobKey, dropBlobs, putBlob, reserveBlobs } from "./storage";

const STALE_OPERATION_MS = 15 * 60 * 1000;

async function textBlob(text: string) {
  const bytes = new TextEncoder().encode(text);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return { text, size: bytes.length, sha256: [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("") };
}

/**
 * Commit a change to what is public together with the registry snapshot that
 * describes it. The snapshot takes the next sequence number, so if another
 * release commits first this batch rolls back and the snapshot is rebuilt.
 */
async function commitWithRegistry(
  env: Env,
  id: string,
  item: RegistryItem | null,
  statements: (registryId: string) => D1PreparedStatement[]
): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    const [last, others] = await env.DB.batch([
      env.DB.prepare("SELECT COALESCE(MAX(seq), 0) AS seq FROM registry_snapshots"),
      env.DB.prepare(
        `SELECT v.item_json FROM catalog c JOIN asset_versions v ON v.asset_id = c.asset_id AND v.version = c.version WHERE c.asset_id <> ?`
      ).bind(id),
    ]);
    const items = (others.results as { item_json: string }[]).map((row) => JSON.parse(row.item_json) as RegistryItem);
    const snapshot = await textBlob(registryJson(item ? [...items, item] : items));
    await reserveBlobs(env, "public", [snapshot]);
    await putBlob(env, "public", snapshot, async () => snapshot.text);
    try {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO registry_snapshots (seq, id, item_count, size, created_at) VALUES (?, ?, ?, ?, ?)").bind(
          (last.results[0] as { seq: number }).seq + 1, snapshot.sha256, items.length + (item ? 1 : 0), snapshot.size, new Date().toISOString()
        ),
        ...statements(snapshot.sha256),
      ]);
      return;
    } catch (error) {
      if (attempt < 4 && error instanceof Error && error.message.includes("registry_snapshots.seq")) continue;
      throw error;
    }
  }
}

/**
 * Release the reviewed draft. Nothing is public until the final batch: files copied
 * earlier are only reachable through a released version row. A failed or interrupted
 * run can simply be repeated, because objects are stored by content hash.
 */
export async function publish(env: Env, actor: string, id: string, request: Request): Promise<AdminAsset> {
  const body = await readJson(request);
  if (body.visual !== true || body.technical !== true || body.rights !== true) {
    throw new HttpError(400, "Confirm the visual, technical and rights reviews first");
  }
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!note || note.length > 2000) throw new HttpError(400, "Describe the evidence for the rights review");
  const row = await requireAsset(env, id);
  const files = await listFiles(env, id, row.version);
  const draft = await draftManifest(env, row, files);

  const operation = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE publish_operations SET state = 'failed', error = 'Interrupted', updated_at = ?1 WHERE asset_id = ?2 AND state = 'pending' AND updated_at < ?3"
      ).bind(startedAt, id, new Date(Date.now() - STALE_OPERATION_MS).toISOString()),
      // Aborts unless this is still the exact draft the maintainer reviewed.
      env.DB.prepare(
        `UPDATE assets SET revision = CASE WHEN revision = ?2
           AND NOT EXISTS (SELECT 1 FROM asset_versions v WHERE v.asset_id = assets.id AND v.version = assets.version)
         THEN revision ELSE 0 END WHERE id = ?1`
      ).bind(id, Number(body.revision)),
      env.DB.prepare(
        "INSERT INTO publish_operations (id, asset_id, version, state, actor, created_at, updated_at) VALUES (?1, ?2, ?3, 'pending', ?4, ?5, ?5)"
      ).bind(operation, id, row.version, actor, startedAt),
    ]);
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    throw new HttpError(409, "This draft changed, was released or is being published. Reload and review it again.");
  }

  try {
    const blockers = publishBlockers(draft, files);
    if (blockers.length > 0) throw new HttpError(422, blockers.join(" "));
    const shared = files.filter((file) => file.is_public === 1);
    const manifest = releaseManifest(draft, files.map(toStored), startedAt);
    const manifestBlob = await textBlob(`${JSON.stringify(manifest, null, 2)}\n`);
    if (manifestBlob.size > MAX_JSON_BYTES) throw new HttpError(422, "The published details are too long. Shorten them or publish fewer files.");
    await reserveBlobs(env, "public", [...shared, manifestBlob].map(({ sha256, size }) => ({ sha256, size })));
    await putBlob(env, "public", manifestBlob, async () => manifestBlob.text);
    for (const file of shared) {
      await putBlob(env, "public", file, async () => {
        const object = await env.PRIVATE_BUCKET.get(blobKey(file.sha256));
        if (!object) throw new HttpError(500, `The stored file ${file.path} is missing. Upload it again.`);
        return object.body;
      });
    }
    const manifestRow: FileRow = {
      asset_id: id, version: row.version, path: "manifest.json", role: "manifest", is_public: 1, bucket: "public",
      sha256: manifestBlob.sha256, size: manifestBlob.size, mime: "application/json", details_json: "{}",
    };
    const item = registryItem(manifest);
    await commitWithRegistry(env, id, item, (registryId) => [
      env.DB.prepare(
        `INSERT INTO asset_versions (asset_id, version, status, manifest_json, item_json, registry_id, reviewer, review_json, published_at, status_changed_at)
         SELECT asset_id, version, 'released', ?2, ?3, ?4, ?5, ?6, ?7, ?7 FROM publish_operations WHERE id = ?1 AND state = 'pending'`
      ).bind(
        operation, JSON.stringify(manifest), JSON.stringify(item), registryId, actor,
        JSON.stringify({ visual: true, technical: true, rights: true, note, revision: row.revision }), startedAt
      ),
      env.DB.prepare("UPDATE asset_files SET bucket = 'public' WHERE asset_id = ? AND version = ? AND is_public = 1").bind(id, row.version),
      env.DB.prepare(
        `INSERT INTO asset_files (asset_id, version, path, role, is_public, bucket, sha256, size, mime, created_at)
         VALUES (?, ?, ?, 'manifest', 1, 'public', ?, ?, ?, ?)`
      ).bind(id, row.version, manifestRow.path, manifestRow.sha256, manifestRow.size, manifestRow.mime, startedAt),
      env.DB.prepare("UPDATE assets SET revision = revision + 1, updated_at = ? WHERE id = ?").bind(startedAt, id),
      // The foreign key rejects this, and the whole batch, if the version row above was not created.
      ...catalogStatements(env, id, { manifest, files, publishedAt: startedAt }),
      env.DB.prepare("UPDATE publish_operations SET state = 'completed', updated_at = ? WHERE id = ?").bind(new Date().toISOString(), operation),
      audit(env, actor, "publish", id, { version: row.version, registry: registryId }),
    ]);
    // Cleanup only. A failure here leaves private copies for the next reconcile.
    await dropBlobs(env, "private", shared.map((file) => file.sha256)).catch((error: unknown) => console.error(error));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await env.DB.prepare("UPDATE publish_operations SET state = 'failed', error = ?, updated_at = ? WHERE id = ? AND state = 'pending'")
      .bind(message.slice(0, 500), new Date().toISOString(), operation)
      .run();
    throw error;
  }
  return adminAsset(env, id);
}

/**
 * Retire: hide a version but keep its files for exact restores. Revoke: also stop
 * serving its files, permanently. The newest remaining release becomes the public one.
 */
export async function setVersionStatus(env: Env, actor: string, id: string, request: Request): Promise<AdminAsset> {
  const { version, status, reason } = await readJson(request);
  if (status !== "retired" && status !== "revoked" && status !== "released") throw new HttpError(400, "Unknown status");
  if (typeof reason !== "string" || !reason.trim() || reason.length > 500) throw new HttpError(400, "Enter a reason");
  const { revision } = await requireAsset(env, id);
  const rows = await env.DB.prepare(
    "SELECT version, status, manifest_json, item_json, published_at FROM asset_versions WHERE asset_id = ? ORDER BY published_at DESC"
  )
    .bind(id)
    .all<{ version: string; status: string; manifest_json: string; item_json: string; published_at: string }>();
  const target = rows.results.find((entry) => entry.version === version);
  if (!target) throw new HttpError(404, "Version not found");
  if (target.status === "revoked") throw new HttpError(409, "A revoked version cannot be restored. Publish a new version instead.");
  if (target.status === status) throw new HttpError(409, `This version is already ${status}`);
  const next = rows.results.find((entry) => (entry === target ? status : entry.status) === "released");
  const release = next && {
    manifest: JSON.parse(next.manifest_json) as Manifest,
    files: await listFiles(env, id, next.version),
    publishedAt: next.published_at,
  };
  const now = new Date().toISOString();
  await commitWithRegistry(env, id, next ? (JSON.parse(next.item_json) as RegistryItem) : null, () => [
    env.DB.prepare("UPDATE asset_versions SET status = ?, status_reason = ?, status_changed_at = ? WHERE asset_id = ? AND version = ?").bind(
      status, reason.trim(), now, id, target.version
    ),
    // Aborts if a release or another change finished meanwhile, because `next` could then be wrong.
    env.DB.prepare("UPDATE assets SET revision = CASE WHEN revision = ? THEN revision + 1 ELSE 0 END, updated_at = ? WHERE id = ?").bind(revision, now, id),
    ...catalogStatements(env, id, release ?? null),
    audit(env, actor, status === "released" ? "relist" : status === "retired" ? "retire" : "revoke", id, { version: target.version, reason: reason.trim() }),
  ]).catch((error: unknown) => {
    throw isConstraintError(error) ? new HttpError(409, "This asset changed meanwhile. Reload and try again.") : error;
  });
  return adminAsset(env, id);
}
