import { type Manifest } from "../shared/manifest";
import { FACETS, extension, isImagePath, type AssetType, type FacetKey } from "../shared/taxonomy";
import type { AssetDetail, AssetFile, AssetSummary, CatalogPage, FileDetails, VersionInfo } from "../shared/types";
import type { Env } from "./env";
import { HttpError } from "./http";
import type { BucketName } from "./storage";

export interface FileRow {
  asset_id: string;
  version: string;
  path: string;
  role: AssetFile["role"];
  is_public: number;
  bucket: BucketName;
  sha256: string;
  size: number;
  mime: string;
  details_json: string;
}

export const PUBLIC_FILES = "/files/";

export const fileRecord = (file: FileRow, urlPrefix: string): AssetFile => ({
  path: file.path,
  role: file.role,
  isPublic: file.is_public === 1,
  size: file.size,
  sha256: file.sha256,
  mime: file.mime,
  details: JSON.parse(file.details_json) as FileDetails,
  url: `${urlPrefix}${file.asset_id}/${encodeURIComponent(file.version)}/${file.path}`,
});

function summarize(manifest: Manifest, files: AssetFile[]): AssetSummary {
  const runtime = files.filter((file) => file.role === "runtime");
  const primary = runtime.find((file) => file.path.endsWith(".glb") || isImagePath(file.path)) ?? runtime[0];
  const preview = files.find((file) => file.role === "preview") ?? runtime.find((file) => isImagePath(file.path));
  return {
    id: manifest.id,
    type: manifest.type,
    category: manifest.category,
    name: manifest.name,
    description: manifest.description,
    version: manifest.version,
    license: manifest.assetLicense ?? "",
    format: primary ? extension(primary.path).slice(1).toUpperCase() : "",
    size: runtime.reduce((total, file) => total + file.size, 0),
    hasAlpha: preview?.details.hasAlpha === true,
    previewUrl: preview?.url ?? "",
  };
}

/** The page a visitor sees. The admin preview uses the same function with private file URLs. */
export function buildDetail(input: {
  manifest: Manifest;
  files: FileRow[];
  status: AssetDetail["status"];
  versions: VersionInfo[];
  collections: AssetDetail["collections"];
  registryId: string | null;
  urlPrefix: string;
}): AssetDetail {
  const { manifest } = input;
  const files = input.files.filter((file) => file.is_public === 1).map((file) => fileRecord(file, input.urlPrefix));
  const facets = Object.fromEntries((Object.keys(FACETS) as FacetKey[]).map((key) => [key, (manifest[key] as string[] | undefined) ?? []]));
  return {
    ...summarize(manifest, files),
    ...(facets as Record<FacetKey, string[]>),
    status: input.status,
    licenseNoticeUrl: files.find((file) => file.path === manifest.licenseNotice)?.url ?? null,
    collections: input.collections,
    manifest,
    files,
    versions: input.versions.map(({ version, status, publishedAt }) => ({ version, status, publishedAt })),
    registryPath: input.registryId ? `/registry/${input.registryId}/registry.json` : null,
  };
}

const words = (text: string) => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Rebuild the search rows of one asset from its published version, or remove them. */
export function catalogStatements(
  env: Env,
  id: string,
  release: { manifest: Manifest; files: FileRow[]; publishedAt: string } | null
): D1PreparedStatement[] {
  const remove = env.DB.prepare("DELETE FROM catalog WHERE asset_id = ?").bind(id);
  if (!release) return [remove];
  const { manifest } = release;
  const summary = summarize(manifest, release.files.filter((file) => file.is_public === 1).map((file) => fileRecord(file, PUBLIC_FILES)));
  const tags = Object.keys(FACETS).flatMap((key) => (manifest[key] as string[] | undefined) ?? []);
  const text = [id, manifest.name, manifest.description, manifest.type, manifest.category, ...tags, ...(manifest.creationMethods ?? [])];
  const rows = [
    ...[...new Set(words(text.join(" ")))].slice(0, 200).map((value) => ({ kind: "word", value: value.slice(0, 64) })),
    ...[...new Set(tags)].map((value) => ({ kind: "tag", value })),
  ];
  return [
    remove,
    env.DB.prepare("INSERT INTO catalog (asset_id, version, type, category, summary_json, published_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
      id, manifest.version, manifest.type, manifest.category, JSON.stringify(summary), release.publishedAt
    ),
    env.DB.prepare(
      "INSERT OR IGNORE INTO catalog_terms (kind, value, asset_id) SELECT value ->> 'kind', value ->> 'value', ? FROM json_each(?)"
    ).bind(id, JSON.stringify(rows)),
  ];
}

const MAX_PAGE_SIZE = 48;

export async function queryCatalog(env: Env, params: URLSearchParams): Promise<CatalogPage> {
  const conditions: string[] = [];
  const values: string[] = [];
  const filter = (name: string, sql: string) => {
    const value = params.get(name)?.trim().toLowerCase().slice(0, 64);
    if (!value) return;
    conditions.push(sql);
    values.push(value);
  };
  filter("type", "c.type = ?");
  filter("category", "c.category = ?");
  filter("tag", "c.asset_id IN (SELECT asset_id FROM catalog_terms WHERE kind = 'tag' AND value = ?)");
  filter("collection", "c.asset_id IN (SELECT asset_id FROM collection_assets WHERE collection_id = ?)");
  // Every search word must match the start of an indexed word.
  for (const word of [...new Set(words((params.get("q") ?? "").slice(0, 100)))].slice(0, 6)) {
    conditions.push("c.asset_id IN (SELECT asset_id FROM catalog_terms WHERE kind = 'word' AND value >= ? AND value < ?)");
    values.push(word, `${word}\u{10FFFF}`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const integer = (name: string, fallback: number, max: number) => {
    const value = Number(params.get(name));
    return Number.isSafeInteger(value) && value > 0 ? Math.min(value, max) : fallback;
  };
  const page = integer("page", 1, 1000);
  const pageSize = integer("pageSize", 24, MAX_PAGE_SIZE);
  const [rows, count, types, collections] = await env.DB.batch([
    env.DB.prepare(`SELECT c.summary_json FROM catalog c ${where} ORDER BY c.published_at DESC, c.asset_id LIMIT ? OFFSET ?`).bind(
      ...values, pageSize, (page - 1) * pageSize
    ),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM catalog c ${where}`).bind(...values),
    env.DB.prepare("SELECT type AS value, COUNT(*) AS count FROM catalog GROUP BY type ORDER BY type"),
    env.DB.prepare(
      `SELECT id, name FROM collections c
       WHERE EXISTS (SELECT 1 FROM collection_assets m JOIN catalog k ON k.asset_id = m.asset_id WHERE m.collection_id = c.id) ORDER BY name`
    ),
  ]);
  return {
    assets: (rows.results as { summary_json: string }[]).map((row) => JSON.parse(row.summary_json) as AssetSummary),
    total: (count.results[0] as { total: number }).total,
    page,
    pageSize,
    types: types.results as { value: AssetType; count: number }[],
    collections: collections.results as AssetDetail["collections"],
  };
}

export async function publicDetail(env: Env, id: string, version?: string | null): Promise<AssetDetail | null> {
  const [versions, collections, release, files] = await env.DB.batch([
    env.DB.prepare(
      "SELECT version, status, published_at AS publishedAt FROM asset_versions WHERE asset_id = ? AND status = 'released' ORDER BY published_at DESC"
    ).bind(id),
    env.DB.prepare(
      "SELECT c.id, c.name FROM collections c JOIN collection_assets m ON m.collection_id = c.id WHERE m.asset_id = ? ORDER BY c.name"
    ).bind(id),
    env.DB.prepare(
      `SELECT v.manifest_json, v.registry_id FROM asset_versions v JOIN catalog c ON c.asset_id = v.asset_id
       WHERE v.asset_id = ?1 AND v.status = 'released' AND v.version = COALESCE(?2, c.version)`
    ).bind(id, version || null),
    env.DB.prepare(
      `SELECT f.* FROM asset_files f JOIN catalog c ON c.asset_id = f.asset_id
       WHERE f.asset_id = ?1 AND f.version = COALESCE(?2, c.version) AND f.is_public = 1 ORDER BY f.path`
    ).bind(id, version || null),
  ]);
  const row = release.results[0] as { manifest_json: string; registry_id: string } | undefined;
  if (!row) return null;
  return buildDetail({
    manifest: JSON.parse(row.manifest_json) as Manifest,
    files: files.results as FileRow[],
    status: "released",
    versions: versions.results as VersionInfo[],
    collections: collections.results as AssetDetail["collections"],
    registryId: row.registry_id,
    urlPrefix: PUBLIC_FILES,
  });
}

/** Split `type/slug/version/path` from a file URL. */
export function parseFilePath(path: string): { id: string; version: string; path: string } | null {
  const [type, slug, version, ...rest] = path.split("/");
  return type && slug && version && rest.length > 0 ? { id: `${type}/${slug}`, version, path: rest.join("/") } : null;
}

/** Published files stay available for exact restores, including retired versions but not revoked ones. */
export async function publicFile(env: Env, target: { id: string; version: string; path: string }): Promise<FileRow> {
  const row = await env.DB.prepare(
    `SELECT f.*, v.status FROM asset_files f JOIN asset_versions v ON v.asset_id = f.asset_id AND v.version = f.version
     WHERE f.asset_id = ? AND f.version = ? AND f.path = ? AND f.is_public = 1 AND f.bucket = 'public'`
  )
    .bind(target.id, target.version, target.path)
    .first<FileRow & { status: VersionInfo["status"] }>();
  if (!row) throw new HttpError(404, "File not found");
  if (row.status === "revoked") throw new HttpError(410, "This version was withdrawn");
  return row;
}
