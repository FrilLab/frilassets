-- FrilAssets D1 Schema (v1)
-- Operational source of truth for hosted catalog metadata, immutable versions,
-- private/public R2 file inventory, tags, collections, and publish/audit logs.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  current_version TEXT NOT NULL DEFAULT '0.1.0',
  status TEXT NOT NULL CHECK (status IN ('draft', 'released', 'revoked')) DEFAULT 'draft',
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1)),
  asset_license TEXT,
  code_license TEXT DEFAULT 'MIT',
  ai_assisted INTEGER NOT NULL DEFAULT 0 CHECK (ai_assisted IN (0, 1)),
  creation_methods_json TEXT NOT NULL DEFAULT '[]',
  generation_json TEXT,
  creation_resources_json TEXT,
  specifications_json TEXT NOT NULL DEFAULT '{}',
  provenance_json TEXT NOT NULL DEFAULT '[]',
  sourcing_json TEXT,
  validation_json TEXT NOT NULL DEFAULT '{}',
  preview_file_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assets_public_status ON assets (is_public, status, type, category);
CREATE INDEX IF NOT EXISTS idx_assets_type_category ON assets (type, category);
CREATE INDEX IF NOT EXISTS idx_assets_updated_at ON assets (updated_at DESC);

CREATE TABLE IF NOT EXISTS asset_versions (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'released', 'revoked')),
  asset_license TEXT,
  manifest_json TEXT NOT NULL,
  registry_snapshot_json TEXT,
  published_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (asset_id, version)
);

CREATE INDEX IF NOT EXISTS idx_asset_versions_asset ON asset_versions (asset_id, version);

CREATE TABLE IF NOT EXISTS asset_files (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('runtime', 'preview', 'creation_resource', 'source')),
  path TEXT NOT NULL,
  r2_bucket TEXT NOT NULL CHECK (r2_bucket IN ('private', 'public')),
  r2_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  sha256 TEXT NOT NULL,
  width INTEGER,
  height INTEGER,
  has_alpha INTEGER CHECK (has_alpha IN (0, 1)),
  is_public_download INTEGER NOT NULL DEFAULT 0 CHECK (is_public_download IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (asset_id, version, path, role, r2_bucket)
);

CREATE INDEX IF NOT EXISTS idx_asset_files_lookup ON asset_files (asset_id, version, role);
CREATE INDEX IF NOT EXISTS idx_asset_files_r2_key ON asset_files (r2_bucket, r2_key);

CREATE TABLE IF NOT EXISTS tags (
  tag TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS asset_tags (
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  tag TEXT NOT NULL REFERENCES tags(tag) ON DELETE CASCADE,
  facet TEXT NOT NULL CHECK (facet IN ('tag', 'theme', 'use_case', 'capability')),
  PRIMARY KEY (asset_id, tag, facet)
);

CREATE INDEX IF NOT EXISTS idx_asset_tags_tag ON asset_tags (tag, facet);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 0 CHECK (is_public IN (0, 1))
);

CREATE TABLE IF NOT EXISTS collection_assets (
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  PRIMARY KEY (collection_id, asset_id)
);

CREATE TABLE IF NOT EXISTS publish_operations (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'staged', 'completed', 'failed', 'rolled_back')),
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  asset_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_events_asset ON audit_events (asset_id, created_at DESC);
