-- FrilAssets D1 schema. No hosted database existed before this version.
-- Tables only refer to earlier tables, because a D1 export cannot be restored otherwise.
-- D1 owns metadata and state. R2 owns bytes, stored once per bucket as blobs/<sha256>.

-- Editable working copy of each asset. Public pages never read this table's metadata.
CREATE TABLE assets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  version TEXT NOT NULL,
  asset_license TEXT,
  license_notice TEXT,
  -- Asset Manifest v1 fields without a column of their own.
  metadata_json TEXT NOT NULL,
  -- Guarded writes set 0 to abort their batch when the draft changed or is locked.
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_assets_updated ON assets (updated_at DESC);

CREATE TABLE asset_facets (
  asset_id TEXT NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  facet TEXT NOT NULL CHECK (facet IN ('tag', 'theme', 'use_case', 'capability')),
  value TEXT NOT NULL,
  PRIMARY KEY (asset_id, facet, value)
) WITHOUT ROWID;

-- A version is a draft until it has a row here. Released content never changes.
CREATE TABLE asset_versions (
  asset_id TEXT NOT NULL REFERENCES assets (id),
  version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('released', 'retired', 'revoked')),
  manifest_json TEXT NOT NULL,
  item_json TEXT NOT NULL,
  registry_id TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  review_json TEXT NOT NULL,
  published_at TEXT NOT NULL,
  status_reason TEXT,
  status_changed_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, version)
);

-- Stored objects. Inserting here reserves quota before any upload starts.
CREATE TABLE blobs (
  bucket TEXT NOT NULL CHECK (bucket IN ('private', 'public')),
  sha256 TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size >= 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (bucket, sha256)
);

CREATE TABLE asset_files (
  asset_id TEXT NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  path TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('runtime', 'preview', 'creation_resource', 'source', 'manifest')),
  -- Draft: the maintainer's choice to publish this file. Released: it is public.
  is_public INTEGER NOT NULL CHECK (is_public IN (0, 1)),
  bucket TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  size INTEGER NOT NULL,
  mime TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  PRIMARY KEY (asset_id, version, path),
  FOREIGN KEY (bucket, sha256) REFERENCES blobs (bucket, sha256)
);
CREATE INDEX idx_asset_files_blob ON asset_files (bucket, sha256);

CREATE TABLE collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE collection_assets (
  collection_id TEXT NOT NULL REFERENCES collections (id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  PRIMARY KEY (collection_id, asset_id)
) WITHOUT ROWID;
CREATE INDEX idx_collection_assets_asset ON collection_assets (asset_id);

-- What is public: one row per listed asset, with the version visitors see and its search summary.
CREATE TABLE catalog (
  asset_id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  summary_json TEXT NOT NULL,
  published_at TEXT NOT NULL,
  FOREIGN KEY (asset_id, version) REFERENCES asset_versions (asset_id, version)
);
CREATE INDEX idx_catalog_recent ON catalog (published_at DESC, asset_id);
CREATE INDEX idx_catalog_type ON catalog (type, published_at DESC, asset_id);
CREATE TABLE catalog_terms (
  kind TEXT NOT NULL CHECK (kind IN ('word', 'tag')),
  value TEXT NOT NULL,
  asset_id TEXT NOT NULL REFERENCES catalog (asset_id) ON DELETE CASCADE,
  PRIMARY KEY (kind, value, asset_id)
) WITHOUT ROWID;
CREATE INDEX idx_catalog_terms_asset ON catalog_terms (asset_id);

-- One row per immutable registry.json. Two concurrent releases cannot claim the same seq.
CREATE TABLE registry_snapshots (
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL,
  item_count INTEGER NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_registry_snapshots_id ON registry_snapshots (id);

CREATE TABLE publish_operations (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets (id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'completed', 'failed')),
  error TEXT,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_publish_pending ON publish_operations (asset_id) WHERE state = 'pending';
CREATE INDEX idx_publish_asset ON publish_operations (asset_id, created_at DESC);

CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  asset_id TEXT,
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_asset ON audit_events (asset_id, id DESC);
