# Hosted asset platform — architecture and transition

Status: accepted direction; local application and Wrangler/D1/R2 development implementation in progress, with production provisioning and deployment pending maintainer approval. Existing Git authoring and release workflows remain valid until an explicitly reviewed cutover.

## Goals and scope

Build FrilAssets as a public searchable asset library and private maintainer console, supporting images, textures, models, sprites, icons, materials, effects, environments and audio through the existing type contracts. FrilAssets primarily showcases AI-generated, AI-assisted, and procedural assets while also supporting handmade, adapted, and imported assets, alongside transparent creation resources (prompts, tool/model records, generation scripts, editable Blender/SVG sources, shaders, and creation notes) whenever available and legally publishable.

Begin with the existing GLB models and a five-asset raster pilot batch. The 78 planned raster assets remain a production backlog, not registered assets. Avoid unnecessary infrastructure; no public contributions, accounts, payments, external search service or paid compute in the first milestone.

## Platform and ownership

- Public catalog and admin UI: React, Vite, TypeScript, shadcn/ui and Tailwind CSS; Cloudflare Workers Static Assets for deployment, Workers API for reads and authorized writes. Use one app initially, with protected admin routes; custom domains are proposals, not configured endpoints.
- D1 (SQLite): operational source of truth after cutover. Tables for `assets`, `asset_versions`, `asset_files`, `tags`, `asset_tags`, `collections`, `collection_assets`, plus creation-method/resource metadata and audit/publish events; versioned migrations, foreign keys, unique IDs and version constraints, indexed filters, stable pagination. FTS5 is optional after measuring search behavior. Store mutable metadata once and generate manifest snapshots; do not maintain two editable copies.
- R2: separate private staging/source bucket and public release bucket. Keep all required editable and irreplaceable originals, private creation sources, metadata evidence and runtime artifacts. Use environment-specific bindings; no shared production/staging credentials. Public reads only for rights-cleared files. Do not expose storage credentials or private object URLs to the public API.
- Git: app, schema, migrations, validation/production tooling, legacy authoring packages and reviewed release evidence. Keep legacy manifests authoritative for those packages until imported and verified. No automatic deletion or Git history rewrite.
- Local tools: retain Blender and Python production/validation workflow; preprocess large files locally when Workers CPU or memory limits make processing unsuitable. Browser validation is convenience only, not trusted verification.

## Identity, classification and persistence

New asset IDs use singular `type/slug` and are immutable; preserve legacy IDs and public mesh names. Category, tags, themes, useCases, creationMethods, and verified capabilities are metadata independent of physical path; taxonomy is centralized and versioned. Collections reference registered asset IDs, not copies. Technical file roles determine type (PNG can be image, texture or sprite); don't duplicate an image for every consumer.

Proposed object keys: private uploads use an unguessable upload ID with safe server-generated paths; accepted sources use `type/slug/version/file`. Public release snapshots use `releases/<release-id>/registry.json` and relative versioned payload keys within the same release namespace, so all FrilAdd sources resolve from the manifest directory and stay on one HTTPS origin. Creation resources approved for public sharing are stored and served explicitly as creation-resource files, separate from consumer runtime install payloads (`runtimeFiles`). Shared bytes may be copied into snapshot namespaces initially; measure storage overhead before deciding deduplication. Keep public paths immutable and verify exact byte sizes and SHA-256 hashes. Preserve legacy IDs in consumer target paths.

Asset metadata includes `id`, `name`, `description`, `type`, `category`, `aliases`, `version`, `status`, `tags`, `themes`, `useCases`, `capabilities`, `creationMethods`, `files`, `generation`, `creationResources`, actual dimensions/format/alpha where relevant, `provenance`, license scope and explicit review evidence. The current manifest schema v1 remains the interchange contract; preserve existing model fields and dependency closure. A published version stores an immutable manifest snapshot. Enforce safe portable paths, actual file formats and checksums; never trust a filename, MIME claim or client hash alone.

## Registration and release lifecycle

1. Search existing packages and relevant external CC0 sources; record the sourcing decision before generating new assets. Discovery helps avoid duplication and verify provenance without prohibiting original AI or procedural asset creation when justified.
2. Admin creates/imports a draft, uploads validated files into private storage, records actual creation methods, generation tool/model/prompt (when known), source/creation resources, and rights evidence. Batch plan import is optional; pending plans are not installable entries. Never fabricate missing prompts or source files.
3. Validate byte hashes, dimensions, alpha, runtime format, limits, required source files and dependencies. Use bounded trusted processing; no automatic visual or rights approval.
4. Maintainer explicitly approves visual, technical and rights review; determine license, runtime file scope, and which creation resources are safe and cleared for public display/download. Draft is not release, and a public Git draft is not private.
5. Publish through an idempotent operation: stage immutable release bytes, verify hashes, generate manifest and registry, then switch public catalog visibility only when complete. D1 and R2 do not share a transaction; record operation state and reconcile retries/orphans. Only rights-cleared bytes may enter any public bucket, even before catalog visibility. Never overwrite a released version; retain prior version paths for exact restores. Document emergency revocation and recovery.
6. Verify download, public catalog exclusion of drafts, FrilAdd dry run/actual install and managed restore. Record test evidence rather than claiming unrun checks.

## Security and operations

Cloudflare Access is the proposed single-maintainer authentication mechanism. Validate JWT signature, issuer, audience, expiry and admin identity in every protected API; prevent direct Worker endpoint bypass. Never ship a production authentication bypass. Protect mutation requests against CSRF and enforce origin checks, upload bounds, quotas, safe content types and rate limits. No unrestricted public writes. Treat SVG and other active content as untrusted; defer unsupported types until validators and safe serving policy exist. Review public creation resources for secrets, unsafe behavior, private paths, third-party rights, and license compatibility. Never execute uploaded Python or other arbitrary scripts on the website or automatically during FrilAdd installation. No secrets or uncleared sources in Git.

Use a conservative initial aggregate storage allocation of 8 GB subject to actual account-wide usage; guard concurrent uploads, account for both buckets and release copies, and stop new writes before the configured budget. Monitor storage, R2 operations, Workers requests/CPU and D1 reads/writes, enable available cost alerts, and document that free allowances are not a hard spending cap. Verify current pricing and limits before provisioning: [R2](https://developers.cloudflare.com/r2/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [Workers](https://developers.cloudflare.com/workers/platform/pricing/). Maintain independent source backups, D1 exports, and a tested restore procedure. Disable public access or uploads in an emergency without deleting irreplaceable sources.

## FrilAdd and FrilRegistry compatibility

Keep Registry v2, exact SHA-256 and sizes, relative safe file paths, same HTTPS origin, existing target paths (`public/frilassets/<asset-id>/<runtime-file>`), and explicit license evidence. Generate deterministic immutable snapshot registries; validate actual served bytes using the existing CLI. First test a custom HTTPS registry with an explicit registry URL, without official provider activation. The current single-registry limits are 1,000 items and 1 MiB; check bytes as well as count and plan partitioning before either limit. No silent truncation or weakened validation.

The existing official FrilRegistry admission procedure pins a Git commit and registry digest. R2-hosted releases are not automatically eligible; a separate reviewed provider contract is needed. Do not modify FrilAdd/FrilRegistry or activate a provider as part of this migration without approval. Existing issue #16 remains the Git-backed first asset qualification, independent of hosted distribution.

## Migration and acceptance

- Inventory all existing packages, exact IDs, source/dependency files, version and review status; dry-run import into isolated environment with manifest round-trip and byte/hash comparison.
- Keep Git originals, existing builder and indexes until migration and restore drills succeed. D1 becomes operational authority per migrated asset at a documented cutover; reject conflicting edits. Retain draft/released status and license evidence without promotion.
- Pilot a small PNG batch; only expand to the remaining 78 planned items after upload, catalog and release tests. Use PNG when useful for compositing; avoid redundant derivatives unless needed. Preserve actual generated source if different.
- Validate local build, tests, authorization/negative cases, public browsing, version immutability, failure recovery, storage accounting and exact FrilAdd installs before any production deployment. Provisioning and DNS changes require maintainer approval.

## Implementation sequence

1. [#17](https://github.com/FrilLab/frilassets/issues/17): application and environment baseline.
2. [#18](https://github.com/FrilLab/frilassets/issues/18): schema, taxonomy and metadata ownership.
3. [#24](https://github.com/FrilLab/frilassets/issues/24): quotas, monitoring and recovery baseline before real uploads.
4. [#19](https://github.com/FrilLab/frilassets/issues/19): private admin and import.
5. [#20](https://github.com/FrilLab/frilassets/issues/20): public catalog and search.
6. [#21](https://github.com/FrilLab/frilassets/issues/21): review, publication and recovery.
7. [#22](https://github.com/FrilLab/frilassets/issues/22): hosted Registry v2 verification and admission design.
8. [#23](https://github.com/FrilLab/frilassets/issues/23): migration and 78-asset onboarding.

[#16](https://github.com/FrilLab/frilassets/issues/16) may proceed independently. No production Cloudflare resources or domain changes are authorized by this document.
