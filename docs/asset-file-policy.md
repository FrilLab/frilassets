# Asset file policy

Track useful, durable files rather than every output of an asset production session. Minimize storage without sacrificing source fidelity, editability, reproducibility, provenance, creation-resource transparency, or runtime compatibility.

**Quality first, optimize last.** This policy applies to final packaging, not initial production. Allow all necessary working files and geometry, textures, animation and diagnostics until visual and functional acceptance. Compare optimized output with the accepted canonical source before cleanup. See [type-specific package requirements](asset-package-requirements.md).

During the [hosted platform transition](hosted-asset-platform.md), these retention rules apply to both Git authoring packages and private R2 storage. Do not delete canonical Git sources before verified migration, backup and restoration. Hosted drafts are private by design; Git drafts remain publicly visible.

## File roles

| Role | Default policy |
| --- | --- |
| Canonical source | Track original, rights-cleared inputs and editable source needed to preserve the asset (`.blend`, `.svg`, original unedited raster when post-processed). |
| Creation resources | Track legally publishable prompts, generation scripts, shader code, editable sources, and creation/editing notes separately from runtime install payloads. |
| Runtime deliverables | Track optimized exports required by consumers (`model.glb`, `image.png`, `texture.png`, `sprite.png`), including external dependencies if not embedded. |
| Metadata | Track manifest, actual validation results, version, license scope and provenance. |
| Catalog preview | Track one representative preview by default (or reuse the runtime PNG/SVG when appropriate; do not create redundant duplicate previews). |
| Website samples | Track the copies in `public/samples/` that `npm run samples` makes from approved packages. Never edit them by hand. See [asset layout](asset-layout.md#website-samples). |
| Diagnostic outputs | Keep local under root `.work/<asset-id>/`; commit only when justified as durable documentation or release evidence. |

A generated file is not automatically disposable. Preserve non-deterministic AI originals, unique hand edits, essential source references, and any input that cannot reliably be regenerated. Never discard license or sourcing records. When a PNG serves as both canonical source and runtime deliverable without post-processing, keep that single file rather than creating duplicate PNG/WebP/JPG copies. When post-processing changes the generated image, retain the distinct original source separately. Consolidate notes into the manifest only if no information is lost; retain `notes.md` or a separate sourcing record when appropriate.

## Model example

```text
assets/stationery/fril-signature-seal/
  generate.py
  manifest.json
  model.blend
  model.glb
  preview.webp
  material-presets.json  # when used
  source/emblem.svg      # canonical emblem
  textures/              # only required source/runtime maps
```

This is an illustrative layout; the actual package may contain additional required files. Keep the editable Blender source by default. Omit a redundant generated Blender file only when reproducibility and editability are demonstrated and the package explicitly documents that decision. Preserve `source/reference.png` if it is an essential or irreplaceable design source or needed as evidence. Preserve `emblem-mask.png` if required and not reproducibly generated from the SVG. Preserve `wax-micro-normal.png` if the generator or editable source requires it; embedding it in a GLB alone does not prove the authoring dependency is removable.

Use one geometry export for color presets. Keep separate GLBs only for genuinely distinct geometry or independently consumed exports.

## Local work

```text
.work/stationery/fril-signature-seal/
  previews/
  intermediate/
  references/
  validation/
```

The existing `.gitignore` excludes `.work/`. Direct generators to write diagnostic views, comparison renders, tiling checks, alpha edge checks, temporary masks, and experiments there. Do not globally ignore PNG, WebP, textures, source, or previews directories: legitimate runtime assets and provenance can use these names. A gitignore rule does not untrack existing files and is not a privacy boundary. Do not rewrite history or delete user work for routine cleanup.

## Distribution boundary

The authoring repository is not the consumer install payload. A self-contained model GLB normally needs no separate texture files at runtime. Include optional presets only when consumers use them, and include required external files and applicable license notices. Do not install Blender files, generation scripts, shader sources, or diagnostic previews into application runtime bundles unless explicitly declared as runtime deliverables. Catalog metadata, previews, or approved creation resources may be exposed separately on the website without bundling them into consumer FrilAdd installs.

Declare runtime files, creation resources, and source dependencies in the asset manifest using the [catalog contract](asset-catalog-design.md). The generated FrilAdd registry installs only the declared runtime files.

## Before committing

1. Inspect generator inputs, Blender external/packed resources, exported GLB references and consumer requirements.
2. Keep rights-cleared canonical sources, required dependency files, approved creation resources, and provenance. Move redundant diagnostics to `.work/` without deleting irreplaceable inputs.
3. Verify the package from a clean checkout or isolated copy containing only proposed tracked files. Run the documented generator when applicable, open the editable source, and load the runtime export. Verify no dependency on `.work/` or absolute machine-local paths.
4. Review public creation resources for secrets, private paths, unsafe behavior, third-party rights, and license compatibility.
5. Record actual validation results and any blocked checks. If dependency closure cannot be established, retain the questionable files rather than removing them.
6. Report the proposed tracked file list, runtime distribution list, measured byte sizes and any exceptions. Review `git status` and `git diff` before committing.

Large binaries require a deliberate storage decision; this policy does not configure Git LFS, release hosting, automated cleanup or packaging.
