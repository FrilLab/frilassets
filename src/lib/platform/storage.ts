import type { StorageStats } from "../../types/assets";
import type { Env } from "./env";
import { HttpError } from "./http";

export type BucketName = "private" | "public";
export const blobKey = (sha256: string) => `blobs/${sha256}`;
export const bucketOf = (env: Env, name: BucketName) => (name === "public" ? env.PUBLIC_BUCKET : env.PRIVATE_BUCKET);

export function maxStorageBytes(env: Env): number {
  const value = Number(env.MAX_STORAGE_BYTES);
  // A missing or invalid budget must stop writes, not remove the limit.
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export async function storageStats(env: Env): Promise<StorageStats> {
  const row = await env.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN bucket = 'private' THEN size END), 0) AS privateBytes,
            COALESCE(SUM(CASE WHEN bucket = 'public' THEN size END), 0) AS publicBytes,
            COUNT(*) AS objects FROM blobs`
  ).first<Omit<StorageStats, "maxBytes">>();
  return { privateBytes: 0, publicBytes: 0, objects: 0, ...row, maxBytes: maxStorageBytes(env) };
}

export interface Blob {
  sha256: string;
  size: number;
}

/**
 * Reserve quota for a set of objects and return the ones that are new. This is a
 * single SQL statement, so concurrent writes cannot pass the limit together.
 */
export async function reserveBlobs(env: Env, bucket: BucketName, blobs: Blob[]): Promise<Set<string>> {
  const unique = [...new Map(blobs.map((blob) => [blob.sha256, blob])).values()];
  const wanted = JSON.stringify(unique);
  const [added, stored] = await env.DB.batch<{ sha256: string; size: number }>([
    env.DB.prepare(
      `WITH wanted AS (
         SELECT value ->> 'sha256' AS sha256, value ->> 'size' AS size FROM json_each(?1)
         WHERE NOT EXISTS (SELECT 1 FROM blobs WHERE bucket = ?2 AND sha256 = value ->> 'sha256')
       )
       INSERT INTO blobs (bucket, sha256, size, created_at)
       SELECT ?2, sha256, size, ?3 FROM wanted
       WHERE (SELECT COALESCE(SUM(size), 0) FROM blobs) + (SELECT SUM(size) FROM wanted) <= ?4
       RETURNING sha256, size`
    ).bind(wanted, bucket, new Date().toISOString(), maxStorageBytes(env)),
    env.DB.prepare(
      "SELECT sha256, size FROM blobs WHERE bucket = ? AND sha256 IN (SELECT value ->> 'sha256' FROM json_each(?))"
    ).bind(bucket, wanted),
  ]);
  const sizes = new Map(stored.results.map((row) => [row.sha256, row.size]));
  if (unique.some((blob) => !sizes.has(blob.sha256))) {
    throw new HttpError(507, "The storage budget is full. Remove unused files or raise the budget.");
  }
  if (unique.some((blob) => sizes.get(blob.sha256) !== blob.size)) {
    throw new HttpError(422, "The file size does not match its checksum");
  }
  return new Set(added.results.map((row) => row.sha256));
}

/** Store a reserved object under its content hash. R2 rejects bytes that do not match. */
export async function putBlob(
  env: Env,
  bucket: BucketName,
  blob: Blob,
  open: () => Promise<ReadableStream | string>
): Promise<void> {
  const target = bucketOf(env, bucket);
  if ((await target.head(blobKey(blob.sha256)))?.size === blob.size) return;
  try {
    await target.put(blobKey(blob.sha256), await open(), { sha256: blob.sha256 });
  } catch (error) {
    if (error instanceof Error && /checksum/i.test(error.message)) {
      throw new HttpError(422, "The file does not match its checksum. Try again.");
    }
    throw error;
  }
}

const UNREFERENCED = `NOT EXISTS (SELECT 1 FROM asset_files f WHERE f.bucket = blobs.bucket AND f.sha256 = blobs.sha256)
  AND NOT (bucket = 'public' AND EXISTS (SELECT 1 FROM registry_snapshots s WHERE s.id = blobs.sha256))`;

/** Remove the objects that nothing refers to any more. */
export async function dropBlobs(env: Env, bucket: BucketName, hashes: string[]): Promise<number> {
  const removed = await env.DB.prepare(
    `DELETE FROM blobs WHERE bucket = ? AND sha256 IN (SELECT value FROM json_each(?)) AND ${UNREFERENCED} RETURNING sha256`
  )
    .bind(bucket, JSON.stringify(hashes))
    .all<{ sha256: string }>();
  if (removed.results.length > 0) await bucketOf(env, bucket).delete(removed.results.map((row) => blobKey(row.sha256)));
  return removed.results.length;
}

const HOUR = 60 * 60 * 1000;

/** Close interrupted releases, and remove leftovers. Safe to run repeatedly. */
export async function reconcile(env: Env, cursor?: string) {
  const now = Date.now();
  const interrupted = await env.DB.prepare(
    "UPDATE publish_operations SET state = 'failed', error = 'Interrupted', updated_at = ? WHERE state = 'pending' AND updated_at < ?"
  )
    .bind(new Date(now).toISOString(), new Date(now - HOUR / 4).toISOString())
    .run();

  const stale = await env.DB.prepare(`SELECT bucket, sha256 FROM blobs WHERE created_at < ? AND ${UNREFERENCED} LIMIT 500`)
    .bind(new Date(now - HOUR).toISOString())
    .all<{ bucket: BucketName; sha256: string }>();
  let removed = 0;
  for (const name of ["private", "public"] as const) {
    removed += await dropBlobs(env, name, stale.results.filter((blob) => blob.bucket === name).map((blob) => blob.sha256));
  }

  // Compare one page of both buckets with the inventory. Pass `cursor` to continue.
  const [bucket, token] = cursor ? (cursor.split(/:(.*)/s) as [BucketName, string]) : (["private", ""] as const);
  const page = await bucketOf(env, bucket).list({ limit: 500, ...(token ? { cursor: token } : {}) });
  const old = page.objects.filter((object) => now - object.uploaded.getTime() > HOUR).map((object) => object.key);
  const unknown = await env.DB.prepare(
    `SELECT value AS key FROM json_each(?1)
     WHERE NOT EXISTS (SELECT 1 FROM blobs WHERE bucket = ?2 AND sha256 = substr(value, 7))`
  )
    .bind(JSON.stringify(old), bucket)
    .all<{ key: string }>();
  if (unknown.results.length > 0) await bucketOf(env, bucket).delete(unknown.results.map((row) => row.key));
  const next = page.truncated ? `${bucket}:${page.cursor}` : bucket === "private" ? "public:" : null;
  return { interrupted: interrupted.meta.changes, removed: removed + unknown.results.length, next };
}
