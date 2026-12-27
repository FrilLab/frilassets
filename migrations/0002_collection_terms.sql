-- A collection can gather assets by their metadata. Published assets with any of these terms belong to it.
ALTER TABLE collections ADD COLUMN match_terms TEXT NOT NULL DEFAULT '[]';

-- Members of every collection: chosen by hand, or matched by a tag, theme, use case or capability.
CREATE VIEW collection_members AS
  SELECT collection_id, asset_id FROM collection_assets
  UNION
  SELECT c.id AS collection_id, t.asset_id
  FROM collections c, json_each(c.match_terms) term
  JOIN catalog_terms t ON t.kind = 'tag' AND t.value = term.value;
