import { isValidAssetId } from "../shared/taxonomy";
import type {
  AssetDetail,
  AssetFileRecord,
  AssetSummary,
  CatalogResponse,
  CreationResourcesMetadata,
  GenerationMetadata,
  ValidationState,
} from "../shared/types";
import type { Env } from "./env";

export interface AssetRow {
  id: string;
  slug: string;
  type: string;
  category: string;
  name: string;
  description: string;
  current_version: string;
  status: string;
  is_public: number;
  asset_license: string | null;
  code_license: string | null;
  ai_assisted: number;
  creation_methods_json: string;
  generation_json: string | null;
  creation_resources_json: string | null;
  specifications_json: string;
  provenance_json: string;
  sourcing_json: string | null;
  validation_json: string;
  preview_file_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssetFileRow {
  id: string;
  asset_id: string;
  version: string;
  role: string;
  path: string;
  r2_bucket: string;
  r2_key: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  width: number | null;
  height: number | null;
  has_alpha: number | null;
  is_public_download: number;
  created_at: string;
}

interface TagRow {
  asset_id: string;
  tag: string;
  facet: string;
}

interface CollectionRow {
  asset_id: string;
  collection_id: string;
}

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function dedupeLogicalFiles(files: AssetFileRow[]): AssetFileRow[] {
  const byKey = new Map<string, AssetFileRow>();
  for (const file of files) {
    const key = `${file.version}:${file.role}:${file.path}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, file);
      continue;
    }
    // Prefer active public copy for downloads, otherwise prefer private staging copy.
    const preferIncoming =
      (file.r2_bucket === "public" && file.is_public_download === 1) ||
      (file.r2_bucket === "private" && !(existing.r2_bucket === "public" && existing.is_public_download === 1));
    if (preferIncoming) {
      byKey.set(key, file);
    }
  }
  return Array.from(byKey.values());
}

export function buildFileDownloadUrl(
  file: Pick<AssetFileRow, "id" | "r2_bucket" | "asset_id" | "version" | "path">,
  mode: "public" | "dev-preview" | "admin"
): string {
  if (file.r2_bucket === "public" && mode === "public") {
    return `/api/files/public/${encodeURIComponent(file.id)}`;
  }
  if (mode === "dev-preview") {
    return `/api/dev-preview/files/${encodeURIComponent(file.id)}`;
  }
  return `/api/files/private/${encodeURIComponent(file.id)}`;
}

function mapFileRecord(file: AssetFileRow, mode: "public" | "dev-preview" | "admin"): AssetFileRecord {
  return {
    id: file.id,
    assetId: file.asset_id,
    version: file.version,
    role: file.role as AssetFileRecord["role"],
    path: file.path,
    mimeType: file.mime_type,
    sizeBytes: file.size_bytes,
    sha256: file.sha256,
    width: file.width,
    height: file.height,
    hasAlpha: file.has_alpha === null ? null : file.has_alpha === 1,
    isPublicDownload: file.is_public_download === 1,
    downloadUrl: buildFileDownloadUrl(file, mode),
  };
}

function formatDimensionsLabel(
  files: AssetFileRow[],
  specs: Record<string, unknown>
): string | null {
  const withDims = files.find((f) => f.width && f.height);
  if (withDims && withDims.width && withDims.height) {
    return `${withDims.width} × ${withDims.height} px`;
  }
  const w = typeof specs.width === "number" ? specs.width : null;
  const h = typeof specs.height === "number" ? specs.height : null;
  if (w && h) {
    return `${w} × ${h} px`;
  }
  const tris = typeof specs.triangleCount === "number" ? specs.triangleCount : null;
  if (tris) {
    return `${tris.toLocaleString("en-US")} tris`;
  }
  return null;
}

function inferPrimaryFormat(files: AssetFileRow[], specs: Record<string, unknown>): string | null {
  const runtime = files.find((f) => f.role === "runtime");
  if (runtime) {
    const ext = runtime.path.split(".").pop()?.toUpperCase();
    return ext ?? runtime.mime_type;
  }
  return typeof specs.format === "string" ? specs.format : null;
}

export async function queryCatalog(
  env: Env,
  params: URLSearchParams,
  mode: "public-released" | "local-dev-preview" | "admin"
): Promise<CatalogResponse> {
  const includeDrafts = mode !== "public-released";
  const q = (params.get("q") ?? "").trim().toLowerCase();
  const typeFilter = (params.get("type") ?? "").trim().toLowerCase();
  const categoryFilter = (params.get("category") ?? "").trim().toLowerCase();
  const methodFilter = (params.get("creationMethod") ?? "").trim().toLowerCase();
  const hasResourcesFilter = params.get("hasResources");
  const tagFilter = (params.get("tag") ?? "").trim().toLowerCase();
  const collectionFilter = (params.get("collection") ?? "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(48, Math.max(1, Number.parseInt(params.get("pageSize") ?? "24", 10) || 24));

  const whereClause = includeDrafts ? "1=1" : "status = 'released' AND is_public = 1";
  const rowsResult = await env.DB.prepare(
    `SELECT * FROM assets WHERE ${whereClause} ORDER BY id ASC`
  ).all<AssetRow>();
  const rows = rowsResult.results ?? [];

  const fileWhere = includeDrafts ? "1=1" : "r2_bucket = 'public' AND is_public_download = 1";
  const [filesRes, tagsRes, colsRes] = await Promise.all([
    env.DB.prepare(`SELECT * FROM asset_files WHERE ${fileWhere} ORDER BY path ASC`).all<AssetFileRow>(),
    env.DB.prepare("SELECT asset_id, tag, facet FROM asset_tags ORDER BY tag ASC").all<TagRow>(),
    env.DB.prepare("SELECT asset_id, collection_id FROM collection_assets ORDER BY collection_id ASC").all<CollectionRow>(),
  ]);

  const filesByAsset = new Map<string, AssetFileRow[]>();
  for (const file of filesRes.results ?? []) {
    const list = filesByAsset.get(file.asset_id) ?? [];
    list.push(file);
    filesByAsset.set(file.asset_id, list);
  }

  const tagsByAsset = new Map<string, { tags: string[]; themes: string[]; useCases: string[]; capabilities: string[] }>();
  for (const row of tagsRes.results ?? []) {
    const entry = tagsByAsset.get(row.asset_id) ?? { tags: [], themes: [], useCases: [], capabilities: [] };
    if (row.facet === "tag") entry.tags.push(row.tag);
    else if (row.facet === "theme") entry.themes.push(row.tag);
    else if (row.facet === "use_case") entry.useCases.push(row.tag);
    else if (row.facet === "capability") entry.capabilities.push(row.tag);
    tagsByAsset.set(row.asset_id, entry);
  }

  const colsByAsset = new Map<string, string[]>();
  for (const row of colsRes.results ?? []) {
    const list = colsByAsset.get(row.asset_id) ?? [];
    list.push(row.collection_id);
    colsByAsset.set(row.asset_id, list);
  }

  const fileUrlMode = mode === "public-released" ? "public" : mode === "local-dev-preview" ? "dev-preview" : "admin";

  const summaries: AssetSummary[] = rows.map((row) => {
    const versionFiles = (filesByAsset.get(row.id) ?? []).filter((f) => f.version === row.current_version);
    const files = includeDrafts ? dedupeLogicalFiles(versionFiles) : versionFiles;
    const facetTags = tagsByAsset.get(row.id) ?? { tags: [], themes: [], useCases: [], capabilities: [] };
    const creationMethods = safeJsonParse<AssetSummary["creationMethods"]>(row.creation_methods_json, []);
    const generation = safeJsonParse<GenerationMetadata | null>(row.generation_json, null);
    const creationResources = safeJsonParse<CreationResourcesMetadata | null>(row.creation_resources_json, null);
    const specs = safeJsonParse<Record<string, unknown>>(row.specifications_json, {});

    const resourceFiles = files.filter((f) => f.role === "creation_resource" && (includeDrafts || f.is_public_download === 1));
    const publicPromptAllowed = Boolean(
      generation?.prompt &&
        (includeDrafts
          ? creationResources?.publicPrompt !== false
          : creationResources?.reviewed === true && creationResources?.publicPrompt === true)
    );
    const hasCreationResources =
      resourceFiles.length > 0 ||
      publicPromptAllowed ||
      Boolean(creationResources?.instructions && (includeDrafts || creationResources?.reviewed === true));

    const previewFile =
      files.find((f) => f.id === row.preview_file_id) ??
      files.find((f) => f.role === "preview") ??
      files.find((f) => f.role === "runtime" && /\.(png|webp|jpg|jpeg|svg)$/i.test(f.path));

    const runtimePrimary = files.find((f) => f.role === "runtime");

    return {
      id: row.id,
      slug: row.slug,
      type: row.type as AssetSummary["type"],
      category: row.category,
      name: row.name,
      description: row.description,
      version: row.current_version,
      status: row.status as AssetSummary["status"],
      isPublic: row.is_public === 1,
      assetLicense: row.asset_license,
      codeLicense: row.code_license,
      creationMethods,
      hasCreationResources,
      hasPublicPrompt: publicPromptAllowed,
      tags: facetTags.tags,
      themes: facetTags.themes,
      useCases: facetTags.useCases,
      capabilities: facetTags.capabilities,
      collections: colsByAsset.get(row.id) ?? [],
      previewUrl: previewFile ? buildFileDownloadUrl(previewFile, fileUrlMode) : null,
      primaryFormat: inferPrimaryFormat(files, specs),
      primarySizeBytes: runtimePrimary?.size_bytes ?? null,
      dimensionsLabel: formatDimensionsLabel(files, specs),
      updatedAt: row.updated_at,
    };
  });

  const facetTypes = Array.from(new Set(summaries.map((a) => a.type))).sort();
  const facetCategories = Array.from(new Set(summaries.map((a) => a.category))).sort();
  const facetMethods = Array.from(new Set(summaries.flatMap((a) => a.creationMethods))).sort();
  const facetTags = Array.from(new Set(summaries.flatMap((a) => a.tags))).sort();

  const filtered = summaries.filter((asset) => {
    if (typeFilter && asset.type.toLowerCase() !== typeFilter) return false;
    if (categoryFilter && asset.category.toLowerCase() !== categoryFilter) return false;
    if (methodFilter && !asset.creationMethods.some((m) => m.toLowerCase() === methodFilter)) return false;
    if (hasResourcesFilter === "true" && !asset.hasCreationResources) return false;
    if (hasResourcesFilter === "false" && asset.hasCreationResources) return false;
    if (tagFilter && !asset.tags.some((t) => t.toLowerCase() === tagFilter)) return false;
    if (collectionFilter && !asset.collections.some((c) => c.toLowerCase() === collectionFilter)) return false;
    if (q) {
      const haystack = [
        asset.id,
        asset.name,
        asset.description,
        asset.type,
        asset.category,
        ...asset.tags,
        ...asset.themes,
        ...asset.useCases,
        ...asset.creationMethods,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const start = (page - 1) * pageSize;
  return {
    mode,
    assets: filtered.slice(start, start + pageSize),
    total: filtered.length,
    page,
    pageSize,
    facets: {
      types: facetTypes,
      categories: facetCategories,
      creationMethods: facetMethods,
      tags: facetTags,
    },
  };
}

export async function getAssetDetailById(
  env: Env,
  assetId: string,
  mode: "public-released" | "local-dev-preview" | "admin"
): Promise<AssetDetail | null> {
  if (!isValidAssetId(assetId)) {
    return null;
  }
  const includeDrafts = mode !== "public-released";
  const whereClause = includeDrafts ? "id = ?" : "id = ? AND status = 'released' AND is_public = 1";
  const row = await env.DB.prepare(`SELECT * FROM assets WHERE ${whereClause}`).bind(assetId).first<AssetRow>();
  if (!row) {
    return null;
  }

  const fileWhere = includeDrafts
    ? "asset_id = ? AND version = ?"
    : "asset_id = ? AND version = ? AND r2_bucket = 'public' AND is_public_download = 1";
  const [filesRes, tagsRes, colsRes] = await Promise.all([
    env.DB.prepare(`SELECT * FROM asset_files WHERE ${fileWhere} ORDER BY role ASC, path ASC`)
      .bind(row.id, row.current_version)
      .all<AssetFileRow>(),
    env.DB.prepare("SELECT asset_id, tag, facet FROM asset_tags WHERE asset_id = ? ORDER BY tag ASC")
      .bind(row.id)
      .all<TagRow>(),
    env.DB.prepare("SELECT asset_id, collection_id FROM collection_assets WHERE asset_id = ? ORDER BY collection_id ASC")
      .bind(row.id)
      .all<CollectionRow>(),
  ]);

  const rawFiles = filesRes.results ?? [];
  const files = includeDrafts ? dedupeLogicalFiles(rawFiles) : rawFiles;
  const tags: string[] = [];
  const themes: string[] = [];
  const useCases: string[] = [];
  const capabilities: string[] = [];
  for (const tagRow of tagsRes.results ?? []) {
    if (tagRow.facet === "tag") tags.push(tagRow.tag);
    else if (tagRow.facet === "theme") themes.push(tagRow.tag);
    else if (tagRow.facet === "use_case") useCases.push(tagRow.tag);
    else if (tagRow.facet === "capability") capabilities.push(tagRow.tag);
  }

  const creationMethods = safeJsonParse<AssetDetail["creationMethods"]>(row.creation_methods_json, []);
  const rawGeneration = safeJsonParse<GenerationMetadata | null>(row.generation_json, null);
  const rawCreationResources = safeJsonParse<CreationResourcesMetadata | null>(row.creation_resources_json, null);
  const specs = safeJsonParse<Record<string, unknown>>(row.specifications_json, {});
  const provenance = safeJsonParse<Record<string, unknown>[]>(row.provenance_json, []);
  const sourcing = safeJsonParse<Record<string, unknown> | null>(row.sourcing_json, null);
  const validation = safeJsonParse<ValidationState>(row.validation_json, {});

  const fileUrlMode = mode === "public-released" ? "public" : mode === "local-dev-preview" ? "dev-preview" : "admin";

  const runtimeFiles = files.filter((f) => f.role === "runtime").map((f) => mapFileRecord(f, fileUrlMode));
  const creationResourceFiles = files
    .filter((f) => f.role === "creation_resource" && (includeDrafts || f.is_public_download === 1))
    .map((f) => mapFileRecord(f, fileUrlMode));
  const sourceFiles = includeDrafts
    ? files.filter((f) => f.role === "source").map((f) => mapFileRecord(f, fileUrlMode))
    : [];

  // Filter out unreviewed prompts/instructions from strict public routes.
  const canExposePrompt = Boolean(
    rawGeneration?.prompt &&
      (includeDrafts
        ? rawCreationResources?.publicPrompt !== false
        : rawCreationResources?.reviewed === true && rawCreationResources?.publicPrompt === true)
  );
  const canExposeInstructions = Boolean(
    rawCreationResources?.instructions && (includeDrafts || rawCreationResources?.reviewed === true)
  );

  const sanitizedGeneration: GenerationMetadata | null = rawGeneration
    ? {
        tool: rawGeneration.tool ?? null,
        model: rawGeneration.model ?? null,
        prompt: canExposePrompt ? rawGeneration.prompt ?? null : null,
        editingSteps: canExposeInstructions || includeDrafts ? rawGeneration.editingSteps : undefined,
        notes: includeDrafts || rawCreationResources?.reviewed === true ? rawGeneration.notes ?? null : null,
      }
    : null;

  const sanitizedResources: CreationResourcesMetadata | null = rawCreationResources
    ? {
        publicPrompt: canExposePrompt,
        publicFiles: creationResourceFiles.map((f) => f.path),
        instructions: canExposeInstructions ? rawCreationResources.instructions ?? null : null,
        reviewed: rawCreationResources.reviewed ?? false,
      }
    : null;

  const hasCreationResources =
    creationResourceFiles.length > 0 || canExposePrompt || canExposeInstructions;

  const previewFile =
    files.find((f) => f.id === row.preview_file_id) ??
    files.find((f) => f.role === "preview") ??
    files.find((f) => f.role === "runtime" && /\.(png|webp|jpg|jpeg|svg)$/i.test(f.path));

  // Scrub private local paths from provenance on public routes.
  const sanitizedProvenance = includeDrafts
    ? provenance
    : provenance.map((entry) => {
        const clone = { ...entry };
        delete clone.localArchivePath;
        return clone;
      });

  return {
    id: row.id,
    slug: row.slug,
    type: row.type as AssetDetail["type"],
    category: row.category,
    name: row.name,
    description: row.description,
    version: row.current_version,
    status: row.status as AssetDetail["status"],
    isPublic: row.is_public === 1,
    assetLicense: row.asset_license,
    codeLicense: row.code_license,
    creationMethods,
    hasCreationResources,
    hasPublicPrompt: canExposePrompt,
    tags,
    themes,
    useCases,
    capabilities,
    collections: (colsRes.results ?? []).map((c) => c.collection_id),
    previewUrl: previewFile ? buildFileDownloadUrl(previewFile, fileUrlMode) : null,
    primaryFormat: inferPrimaryFormat(files, specs),
    primarySizeBytes: runtimeFiles[0]?.sizeBytes ?? null,
    dimensionsLabel: formatDimensionsLabel(files, specs),
    updatedAt: row.updated_at,
    generation: sanitizedGeneration,
    creationResources: sanitizedResources,
    specifications: specs,
    provenance: sanitizedProvenance,
    sourcing: includeDrafts ? sourcing : null,
    validation,
    runtimeFiles,
    creationResourceFiles,
    sourceFiles,
  };
}

export async function buildLiveRegistryV2(env: Env): Promise<Record<string, unknown>> {
  const releasedAssets = await env.DB.prepare(
    "SELECT * FROM assets WHERE status = 'released' AND is_public = 1 ORDER BY id ASC"
  ).all<AssetRow>();

  const rows = releasedAssets.results ?? [];
  if (rows.length > 1000) {
    throw new Error("FrilAdd v2 registry exceeds 1,000 items limit");
  }

  const filesRes = await env.DB.prepare(
    "SELECT * FROM asset_files WHERE r2_bucket = 'public' AND is_public_download = 1 AND role = 'runtime' ORDER BY path ASC"
  ).all<AssetFileRow>();
  const tagsRes = await env.DB.prepare(
    "SELECT asset_id, tag, facet FROM asset_tags WHERE facet = 'tag' ORDER BY tag ASC"
  ).all<TagRow>();

  const filesByAsset = new Map<string, AssetFileRow[]>();
  for (const f of filesRes.results ?? []) {
    const list = filesByAsset.get(f.asset_id) ?? [];
    list.push(f);
    filesByAsset.set(f.asset_id, list);
  }
  const tagsByAsset = new Map<string, string[]>();
  for (const t of tagsRes.results ?? []) {
    const list = tagsByAsset.get(t.asset_id) ?? [];
    list.push(t.tag);
    tagsByAsset.set(t.asset_id, list);
  }

  const kindMap: Record<string, string> = {
    model: "asset",
    icon: "image",
    sprite: "image",
    material: "material",
    texture: "texture",
    image: "image",
    effect: "other",
    environment: "environment",
    audio: "other",
  };

  const items = rows.map((asset) => {
    const runtimeFiles = (filesByAsset.get(asset.id) ?? []).filter(
      (f) => f.version === asset.current_version
    );
    const frilId = asset.id.replace("/", ".");
    const tags = tagsByAsset.get(asset.id) ?? [];
    return {
      id: frilId,
      version: asset.current_version,
      kind: kindMap[asset.type] ?? "other",
      description: asset.description,
      ...(tags.length > 0 ? { tags } : {}),
      license: {
        id: asset.asset_license ?? "CC0-1.0",
      },
      files: runtimeFiles.map((f) => ({
        sha256: f.sha256,
        size: f.size_bytes,
        source: `api/files/public/${encodeURIComponent(f.id)}`,
        target: `public/frilassets/${asset.id}/${f.path}`,
      })),
    };
  });

  const payload = {
    schemaVersion: 2,
    id: "frilassets",
    name: "frilassets",
    items,
  };

  const encoded = new TextEncoder().encode(JSON.stringify(payload, null, 2));
  if (encoded.byteLength > 1024 * 1024) {
    throw new Error("FrilAdd v2 registry exceeds 1 MiB limit");
  }
  return payload;
}
