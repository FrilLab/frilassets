import type { Manifest } from "../lib/assets/manifest";
import type { AssetType, FacetKey, FileRole } from "../lib/assets/taxonomy";

/** Facts read from the stored bytes, never from the client. */
export interface FileDetails {
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  meshes?: number;
  triangles?: number;
  materials?: number;
  animations?: number;
  /** External files a GLB needs at runtime. */
  requires?: string[];
}

export interface AssetFile {
  path: string;
  role: FileRole | "manifest";
  isPublic: boolean;
  size: number;
  sha256: string;
  mime: string;
  details: FileDetails;
  url: string;
}

export interface AssetSummary {
  id: string;
  type: AssetType;
  category: string;
  name: string;
  description: string;
  version: string;
  license: string;
  format: string;
  size: number;
  hasAlpha: boolean;
  previewUrl: string;
}

export interface VersionInfo {
  version: string;
  status: "released" | "retired" | "revoked";
  publishedAt: string;
}

export interface AssetDetail extends AssetSummary, Record<FacetKey, string[]> {
  status: "draft" | VersionInfo["status"];
  licenseNoticeUrl: string | null;
  collections: { id: string; name: string }[];
  manifest: Manifest;
  files: AssetFile[];
  versions: VersionInfo[];
  /** Relative URL of the immutable registry snapshot that contains this version. */
  registryPath: string | null;
}

export interface CatalogPage {
  assets: AssetSummary[];
  total: number;
  page: number;
  pageSize: number;
  types: { value: AssetType; count: number }[];
  /** Categories of the selected type, or of every type. */
  categories: { value: string; count: number }[];
  collections: { id: string; name: string }[];
}

/** A collection as maintainers see it. */
export interface AdminCollection {
  id: string;
  name: string;
  description: string;
  match: string[];
}

/** A collection with at least one published asset. */
export interface CollectionSummary {
  id: string;
  name: string;
  description: string;
  count: number;
  assets: AssetSummary[];
}

export interface StorageStats {
  privateBytes: number;
  publicBytes: number;
  maxBytes: number;
  objects: number;
}

export interface AdminAssetSummary {
  id: string;
  name: string;
  type: AssetType;
  version: string;
  status: AssetDetail["status"];
  publishedVersion: string | null;
  updatedAt: string;
}

export interface AdminVersion extends VersionInfo {
  reviewer: string;
  note: string;
  reason: string | null;
}

export interface AdminAsset {
  revision: number;
  /** Reasons the current draft cannot be published yet. */
  blockers: string[];
  /** Private preview of the page visitors would see. */
  preview: AssetDetail;
  /** The full working manifest, including fields that are never published. */
  manifest: Manifest;
  /** Every file of the working version, private ones included. */
  files: AssetFile[];
  versions: AdminVersion[];
  events: { actor: string; action: string; details: Record<string, unknown>; at: string }[];
}

export interface Session {
  email: string;
  environment: string;
  storage: StorageStats;
}
