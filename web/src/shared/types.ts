import type { AssetStatus, AssetType, CreationMethod, FileRole } from "./taxonomy";

export interface AssetFileRecord {
  id: string;
  assetId: string;
  version: string;
  role: FileRole;
  path: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  width: number | null;
  height: number | null;
  hasAlpha: boolean | null;
  isPublicDownload: boolean;
  downloadUrl: string;
}

export interface GenerationMetadata {
  tool?: string | null;
  model?: string | null;
  prompt?: string | null;
  editingSteps?: string[];
  notes?: string | null;
}

export interface CreationResourcesMetadata {
  publicPrompt?: boolean;
  publicFiles?: string[];
  instructions?: string | null;
  reviewed?: boolean;
}

export interface ValidationState {
  visualReview?: boolean;
  technicalReview?: boolean;
  glbLoad?: boolean;
  rightsReview?: boolean;
  notes?: string[];
  [key: string]: unknown;
}

export interface AssetSummary {
  id: string;
  slug: string;
  type: AssetType;
  category: string;
  name: string;
  description: string;
  version: string;
  status: AssetStatus;
  isPublic: boolean;
  assetLicense: string | null;
  codeLicense: string | null;
  creationMethods: CreationMethod[];
  hasCreationResources: boolean;
  hasPublicPrompt: boolean;
  tags: string[];
  themes: string[];
  useCases: string[];
  capabilities: string[];
  collections: string[];
  previewUrl: string | null;
  primaryFormat: string | null;
  primarySizeBytes: number | null;
  dimensionsLabel: string | null;
  updatedAt: string;
}

export interface AssetDetail extends AssetSummary {
  generation: GenerationMetadata | null;
  creationResources: CreationResourcesMetadata | null;
  specifications: Record<string, unknown>;
  provenance: Record<string, unknown>[];
  sourcing: Record<string, unknown> | null;
  validation: ValidationState;
  runtimeFiles: AssetFileRecord[];
  creationResourceFiles: AssetFileRecord[];
  sourceFiles: AssetFileRecord[];
}

export interface CatalogResponse {
  mode: "public-released" | "local-dev-preview" | "admin";
  assets: AssetSummary[];
  total: number;
  page: number;
  pageSize: number;
  facets: {
    types: string[];
    categories: string[];
    creationMethods: string[];
    tags: string[];
  };
}

export interface StorageStats {
  totalBytes: number;
  privateBytes: number;
  publicBytes: number;
  maxStorageBytes: number;
  utilizationFraction: number;
  objectCount: number;
  uploadsBlocked: boolean;
}
