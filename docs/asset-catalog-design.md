# Asset catalog and classification

The catalog uses manifest schema version 1. FrilAdd consumes Registry v2. Existing package paths and asset IDs are preserved.

The [hosted asset platform](hosted-asset-platform.md) is the approved transition direction. This document remains the current Git-backed authoring and distribution contract. The D1 catalog and R2 release exporter preserve these identities and validation requirements; neither becomes a second manually edited source of truth.

## Storage is not classification

Keep physical storage shallow. The asset type determines the storage root; metadata determines discovery. Do not create a directory for every category, theme, style, use case, or consumer. A single asset can serve many projects and collections without duplicate binaries.

Use these shallow paths for new packages (create roots only when actual assets require them):

| Type | Storage root | Example |
| --- | --- | --- |
| model | assets/ | assets/editorial-magazine/ |
| icon | icons/ | icons/five-elements/ |
| sprite | sprites/ | sprites/particle-rose-petal/ |
| material | materials/ | materials/cotton-paper/ |
| texture | textures/ | textures/texture-handmade-paper/ |
| image | images/ | images/background-white-silk/ |
| effect | effects/ | effects/fire-burst/ |
| environment | environments/ | environments/soft-studio/ |
| audio | audio/ | audio/paper-turn/ |

An icon or sprite pack may have one manifest and several files; use explicit member IDs and metadata. A 3D game tower belongs under `assets/`, not a duplicate `games/` tree. Game and wedding are discovery facets, not storage roots. Existing nested packages remain supported.

## Identity, taxonomy, and creation metadata

Use `<type>/<slug>` for new IDs, independent of file paths and categories. ID segments use lowercase kebab-case. Existing IDs remain valid. FrilAdd v2 item IDs use dots in place of slashes, so the catalog ID `wedding/wedding-envelope` maps to `wedding.wedding-envelope`.

Controlled primary categories per type:

- `model`: `architecture`, `objects`, `publications`, `stationery`, `wedding`, `elements`
- `icon`: `elements`, `interface`
- `sprite`: `characters`, `elements`, `props`, `tiles`
- `material`: `paper`, `wax`, `fabric`, `metal`, `wood`, `stone`, `concrete`
- `texture`: `surfaces`, `patterns`, `ornaments`
- `image`: `botanical`, `backgrounds`, `illustrations`, `frames`
- `effect`: `elements`, `transitions`, `particles`
- `environment`: `studio`, `outdoor`, `interior`
- `audio`: `ambience`, `music`, `sound-effects`

(`other` remains valid as a fallback category when explicitly needed.)

Controlled `creationMethods` vocabulary (combinations supported):

- `ai-generated`, `ai-assisted`, `procedural`, `handmade`, `adapted`, `imported`

Each package manifest carries common metadata:

- `schemaVersion`, `id`, `aliases`, `name`, `description`, `type`, `version`, `status`
- `category`: one controlled primary subject within the type; subcategory only if genuinely useful
- `tags`: normalized, deduplicated search keywords (e.g. `paper`, `rose`, `silk`); not an exhaustive ontology
- `themes`: aesthetics or subject contexts (e.g. `wedding`, `fantasy`, `minimalist`)
- `useCases`: intended applications (e.g. `invitation`, `game`, `interface`, `video`)
- `capabilities`: verified features (e.g. `animated`, `recolorable`, `tileable`, `interactive-ready`)
- `creationMethods`: verified production methods (e.g. `["ai-generated"]`, `["procedural", "ai-assisted"]`)
- `generation`: optional authoring metadata (`tool`, `model`, `prompt`, `notes`, `editingSteps`, etc.) recorded without fabrication
- `creationResources`: optional policy/index pointing to legally publishable creation files (declared in `files`), prompt availability (`publicPrompt`), and creation instructions without duplicating `provenance` or `generation`
- `license` and `provenance`: retain current `assetLicense`, `codeLicense`, source evidence, and review semantics through migration
- `files`: explicit package-relative paths grouped by purpose (`glb`/`deliverables` for runtime deliverables; `generator`, `source`, `shader`, `vectorSource`, `notes`, `runtimeController`, validators for authoring/creation resources; `preview` for catalog preview); see [package requirements](asset-package-requirements.md)
- `specifications`: type-specific properties (such as dimensions, detected format, alpha verification, tiling status, color space, pivots); preserve existing technical, validation and publication data

Use English canonical search terms; localized labels and search synonyms may be added without renaming IDs. Keep type, primary category, and `creationMethods` controlled, and tags extensible. Do not assign a capability based solely on intended behavior. Taxonomy changes should be explicit and backward-compatible.

## Collections

Collections group assets across types by stable IDs, with a name and optional description. Examples: `wedding-stationery`, `contemporary-museum`, `five-elements`. They contain references, not copied assets. Future references are planning notes, not registered members. Create definitions in `collections/<id>.json` with `id`, `name`, optional `description`, and one of these:

- `match`: a list of terms. Every asset with at least one of them as a tag, theme, use case or capability belongs to the collection. Prefer this, because new assets join by themselves.
- `members`: a fixed list of existing asset IDs.

The builder checks references and limits public collection membership to eligible assets.

## Registry outputs

Manifest fields `files` and `runtime` declare package-relative paths. Models default to the `files.glb` artifact; other types default to `files.deliverables`. Set `runtime` explicitly for exports that require companion files. Model previews and editable source are required unless the manifest documents a source exception. Material and environment packages require a catalog preview. The builder checks the primary runtime format for known types. Record type-specific fields such as pivots, map color spaces, projection, atlas frames or loop points in `specifications`. Existing model fields remain valid.

A pack can declare `members` with `id`, `name` and `file` from the package deliverables. Members share review, status and version. Member discovery metadata and explicit license or provenance overrides can be recorded alongside the member ID. Versioned authoring dependencies use `dependencies` records with `id`, exact `version`, and optional package-relative `files`. Ship any needed runtime bytes in the same install payload.

A released manifest must record visual, technical and rights review, provenance, and an explicit `assetLicense` with `assetLicenseFiles` covering the runtime payload. For models, the existing `glbLoad` field supplies technical review when `technicalReview` is absent. Non-CC0 payloads must include their applicable `licenseNotice`. Use `integrity` to record expected SHA-256 and size as `{"path.ext":{"sha256":"…","size":123}}`. The builder also checks existing GLB and distribution fingerprints. It recalculates every installable file's size and hash from its bytes.

Run:

```sh
python3 scripts/build_registry.py
python3 scripts/build_registry.py --check
npx --yes friladd@0.2.4 registry verify --registry ./registry.json
```

To test a model package through the FrilAdd install lifecycle before release, run `scripts/qualify_candidate.py`. It works on a temporary copy and never changes the package's status.

Generated outputs include:

- `registry/assets.json` and `registry/assets-<type-plural>.json` for repository catalog and search tooling.
- `registry/public/assets.json` and corresponding per-type projections for released discovery.
- `registry.json` for FrilAdd v2 installation. A file's default destination is `public/frilassets/<asset-id>/<runtime-file>`.

Use the manifest pointer for detailed specifications and provenance. The builder reads only the defined asset roots, produces stable UTF-8 JSON without timestamps, and validates paths, file references, ID collisions, release eligibility, and runtime file integrity. CI rejects stale output. A public Git repository exposes committed files, including drafts in the internal catalog.

## Official provider admission

The following Git-pinned admission path remains unchanged during the transition. Hosted R2 admission requires a separate compatibility and trust review; do not silently replace the existing provider contract.

Use FrilRegistry's [official provider submission form](https://github.com/FrilLab/frilregistry/issues/new?template=registry-submission.yml) and **Prepare official provider PR** workflow. Registration uses provider ID `frilassets`, repository `https://github.com/FrilLab/frilassets`, and manifest path `registry.json`. Submit the first default-branch commit containing a released payload, the SHA-256 of the committed registry bytes, and the repository-relative license evidence. The exact endpoint is `https://raw.githubusercontent.com/FrilLab/frilassets/<commit>/registry.json`.

The proposed first payload is `assets/wedding/wedding-envelope/model.glb`. Its [manifest](../assets/wedding/wedding-envelope/manifest.json) records the artifact digest, size, provenance, and review status. The binary uses self-contained procedural geometry and materials and requires no scripts, packages or external downloads during installation. See the [qualification notes](../assets/wedding/wedding-envelope/notes.md) for the FrilAdd and Craft consumer evidence, and the [release candidate record](releases/wedding-envelope-0.1.0.md) for open approvals and submission values. FrilRegistry verifies the submitted pin and produces the proposal for authorized human review and activation.
