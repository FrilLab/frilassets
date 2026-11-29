# Asset catalog and classification — Registry V1 design

Status: proposed implementation contract. This document does not introduce a working registry, require a manifest schema migration, or change any current ID, package path, license, or release status.

## Storage is not classification

Keep physical storage shallow. The asset type determines the storage root; metadata determines discovery. Do not create a directory for every category, theme, style, use case, or consumer. A single asset can serve many projects and collections without duplicate binaries.

Proposed new package paths after Registry V1 is implemented:

| Type | Storage root | Example |
| --- | --- | --- |
| model | assets/ | assets/editorial-magazine/ |
| icon | icons/ | icons/five-elements/ |
| sprite | sprites/ | sprites/elemental-towers/ |
| material | materials/ | materials/cotton-paper/ |
| texture | textures/ | textures/paper-grain/ |
| image | images/ | images/olive-branch/ |
| effect | effects/ | effects/fire-burst/ |
| environment | environments/ | environments/soft-studio/ |
| audio | audio/ | audio/paper-turn/ |

An icon or sprite pack may have one manifest and several files; use explicit member IDs and metadata. A 3D game tower belongs under assets/, not a duplicate games/ tree. Game and wedding are discovery facets, not storage roots. Existing nested packages remain supported. Until migration tooling is approved, use the existing layout and manifest conventions for currently supported types; use the shallow examples as the target design, not a mandate to move files.

## Identity and search metadata

Proposed stable canonical identity: `<type>/<slug>`, independent of file paths and categories. Slugs use lowercase kebab-case. Existing IDs are preserved until an explicit migration with alias resolution, collision checks and consumer compatibility. Never silently rename an existing public ID.

Common catalog fields:

- schemaVersion, id, aliases, name, description, type, version, status
- category: one controlled primary subject within the type (e.g. publications, stationery, architecture, elements); subcategory only if genuinely useful
- tags: normalized, deduplicated search keywords (e.g. paper, flame, gallery); not an exhaustive ontology
- themes: aesthetics or subject contexts (e.g. wedding, fantasy, minimalist)
- useCases: intended applications (e.g. invitation, game, interface, video)
- capabilities: verified features (e.g. animated, recolorable, tileable, interactive-ready)
- license and provenance: retain current assetLicense, codeLicense, source evidence and review semantics through migration
- files: explicit package-relative paths grouped by purpose; see [package requirements](asset-package-requirements.md)
- specifications: type-specific properties; preserve existing technical, validation and publication data

Use English canonical search terms; localized labels and search synonyms may be added without renaming IDs. Keep type and primary category controlled, and tags extensible. Do not assign a capability based solely on intended behavior. Taxonomy changes should be explicit and backward-compatible.

## Collections

Collections group assets across types by stable IDs, with a name and optional description. Examples: wedding-stationery, contemporary-museum, five-elements. They contain references, not copied assets. Future references are planning notes, not registered members. Validate that every published member resolves and is eligible for release.

## Registry outputs

Each package manifest is authoritative. A pack manifest may explicitly define members, each with its own stable ID, relative file path, searchable metadata and inherited or explicitly overridden license/provenance. Never discover arbitrary files as released assets.

Proposed generated outputs:

- registry/assets.json: complete internal catalog with lightweight records and manifest pointers.
- registry/assets-models.json, assets-icons.json, assets-sprites.json, assets-materials.json, assets-textures.json, assets-images.json, assets-effects.json, assets-environments.json, assets-audio.json: deterministic projections of the complete index.
- registry/public/assets.json and matching per-type projections: only explicitly approved released entries with cleared license and review status. Do not expose draft download links through the public catalog.
- collections/*.json: authored collection definitions; generated catalog may index these.

Generated outputs must never be manually edited. Build from known asset roots and explicit manifests, excluding templates, test fixtures and .work/. Use stable sorting and no wall-clock timestamps in deterministic outputs. Include only search and discovery data in summaries; use manifest pointers for detailed specifications. A public Git repository is not a private draft store: exclusion from a catalog does not hide committed files.

## Implementation acceptance (future PR)

1. Define versioned schemas and taxonomy, with migration support for existing model and digital manifests without data loss.
2. Validate duplicate IDs and aliases, valid type/category, file existence, safe relative paths, pack member references, dependency closure, review/license eligibility, and collection membership.
3. Generate internal and public catalogs deterministically, including empty type indexes; test stale-output detection and CI validation.
4. Preserve existing asset paths and IDs until explicit compatibility migration is tested. No model re-export is needed for metadata changes.
5. Expose a stable read-only catalog contract for website and FrilAdd adapters; do not alter those consumer repositories in the registry PR.

Initially use Git and generated JSON; no database or hosted website is required. Add a search index, CDN or database only when justified by real scale or user features.
