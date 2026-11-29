# Asset package requirements by type

Read this alongside [asset file policy](asset-file-policy.md), [asset layout](asset-layout.md), and the [catalog design](asset-catalog-design.md). The new types below define authoring and packaging conventions; they do not imply that their registry schemas or importers have been implemented.

## Quality first, optimize last

File minimization governs the final tracked package, not production. Generate as many source studies, textures, diagnostics and intermediate renders as necessary for quality. Do not omit useful geometry, deformation, maps, audio detail or validation to meet a file count or size target. Approve the canonical source and visual/functional quality first; compare any optimized export against it; package last.

Every package needs one authoritative manifest (or one explicit pack manifest), rights-cleared canonical source, its required inputs, consumer deliverables, provenance and applicable license notices, and recorded validation. A file can serve several roles. Do not duplicate it just to fill a role. Existing type-specific rules and manifests still apply.

## Minimum tracked files

| Type | Required/default tracked files | Conditional files |
| --- | --- | --- |
| 3D model | manifest.json, model.glb, editable model.blend by default, one preview.webp | generator if used; required source/texture inputs; animation/anchor contract; reference controller when needed for validated behavior; reproducible validators |
| SVG icon | manifest.json and icon.svg, or a pack manifest with individual SVGs | editable vector source if different; generation/conversion scripts if used; original license notices |
| 2D sprite | manifest.json and transparent runtime PNG (single sprite or sheet) | atlas/frame metadata for packed animation; editable originals and required generation inputs; collision/pivot metadata when relevant |
| Material | manifest.json, material.json or equivalent definition, required aligned maps, one preview | generator, original source, physical scale and map/channel documentation |
| Texture | manifest.json, canonical texture file | distinct optimized export if needed, source, generator, tile/scale/color-space metadata |
| Image / illustration | manifest.json and canonical SVG/PNG/WebP or other appropriate image | irreplaceable original and edit source if distinct; optimized deliverable if needed |
| Visual effect | manifest.json and actual runtime effect files (e.g. sprite sheet + frame data, GLB or effect definition) | source project/script, timing, blend and coordinate metadata, reproducible preview/test tooling |
| Environment | manifest.json and runtime HDR/EXR or environment image set, one preview | conversion scripts, original source if distinct, projection, orientation and exposure documentation |
| Audio | manifest.json and runtime audio (e.g. OGG/WAV), lossless master if distinct | project/stems needed for editing, loop points, sample rate, channels and loudness metadata |

A preview is required when the runtime file cannot reasonably be displayed in the catalog; SVG icons and ordinary images can serve as their own previews. Sprite sheets may serve as previews if useful, otherwise retain one representative preview. Audio does not require a decorative image. Store at most one dedicated catalog preview per package/member by default; additional evidence requires justification. Do not fabricate generation scripts for hand-authored or non-deterministic outputs. Preserve the original when regeneration is not reliable. Preserve required source dependencies even when a runtime export embeds their content.

## SVG icon packs

Use a shared style grid (e.g. 24 × 24), consistent stroke/filled style, explicit viewBox, and currentColor for recolorable monochrome icons when appropriate. Do not force monochrome on intentionally multicolor artwork. Keep SVG self-contained: no scripts, remote resources, event handlers or unsafe embedded HTML. Validate rendering at small sizes, aspect ratio and color behavior. Keep framework-neutral SVG as the canonical source; React/Vue/Svelte wrappers are derived outputs, not hand-maintained copies.

Example target package (pack registration awaits Registry V1):

```text
icons/five-elements/
  manifest.json
  fire.svg
  water.svg
  wood.svg
  metal.svg
  earth.svg
```

Pack metadata must explicitly identify each member; provenance and license inheritance must be unambiguous.

## Game sprites and effects

Use consistent visual scale, orientation, transparent background and pivot conventions across a pack. For animation, record frame rectangles, timing, loop behavior and anchors. Validate texture filtering and atlas padding where applicable. Tilesets need tile dimensions and seamless boundaries where promised. Store visual data, not project-specific gameplay balance, damage, progression or game logic. A game collection can reference models, icons, sprites, effects and audio without duplication.

## Example: simple vs interactive model

```text
assets/<slug>/
  manifest.json
  model.glb
  model.blend
  preview.webp
  generate.py          # if used
```

The editorial magazine also needs its reference controller and reproducible Blender/Three.js validators to demonstrate configurable page counts and full lifecycle. The museum may need its lighting helper and anchor contract. These are functional dependencies, not disposable diagnostics. Document static-view and interactive consumer payloads separately. Do not require notes.md if the manifest carries the necessary information; retain a concise integration document where structured metadata is insufficient.

## Local-only outputs

Use `.work/<asset-id>/` for diagnostic screenshots, turntable videos, intermediate exports, experimental variants, generated fixtures, temporary masks, raw logs, caches, node_modules and backups. Preserve review evidence until approval; put a concise durable acceptance summary in the manifest or notes and provide accessible review artifacts where available. Never commit secrets, private references or uncleared content. Ignored files are not a security boundary.

## Final pre-PR gate

- [ ] Visual and functional acceptance comes before optimization or cleanup.
- [ ] Every tracked file has an explicit purpose: source, source dependency, runtime, catalog, validation or rights/documentation.
- [ ] Required edit/generation inputs, runtime helpers and reproducible validation tooling are retained.
- [ ] Package can be edited, loaded and regenerated where applicable from a clean checkout with documented dependencies; no hidden .work/ dependency.
- [ ] Record actual validation results, limitations, file sizes, and export hashes where applicable.
- [ ] Report tracked file list and exact consumer payload(s), with reasons for exceptions.
- [ ] Remove only redundant regenerable outputs from the proposed commit; do not delete irreplaceable files or unrelated user work.
- [ ] Keep draft status until visual, technical and rights review; do not change existing licenses or publish externally without approval.

Do not use arbitrary mandatory file counts. A simple icon may only need its SVG and manifest; an interactive model may legitimately need many more files.
