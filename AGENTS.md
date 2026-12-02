# Agent instructions

- This repository creates reusable digital assets and is transitioning to a hosted asset catalog and administration application. Read `docs/hosted-asset-platform.md` before implementing the service. The approved baseline is React, Vite, TypeScript, shadcn/ui, Tailwind CSS, Cloudflare Workers Static Assets, D1 and R2; additional frameworks and paid services require approval.
- Read `docs/asset-layout.md` and the relevant type-specific guidelines before creating an asset. Keep source, generation code when applicable, exports, previews and metadata together in a single asset directory.
- Do not provision production cloud resources, change DNS, activate an official provider, or delete legacy packages without explicit approval. Preserve stable asset IDs, reviewed release bytes and existing FrilAdd compatibility.
- Work on a dedicated branch and do not modify FrilStudio, FrilCraft, FrilRemotion, or FrilAdd. Consult their contracts read-only when relevant.
- Prefer Blender Python and standard glTF/GLB for 3D. Use the appropriate image-generation or procedural workflow for raster assets. Do not introduce application frameworks or dependencies without approval.
- Validate actual output, not only code: geometry and pivots for models, map alignment and color spaces for materials, repeat boundaries for tileable textures, alpha and composition for images, and lighting range for HDR environments. Record file sizes and provenance.
- Do not generate unrelated PBR maps independently; derive or author coherent maps and inspect the results. Never claim measured physical accuracy without evidence.
- Never include secrets, private client media, unlicensed references or third-party content without compatible rights. Only mark reviewed assets CC0. A public branch is already public; keep uncleared source material local. Do not publish to Sketchfab or other external platforms without approval.
- Keep public documentation in English. Do not claim unimplemented tools or unverified results.
- Preserve existing model paths and public mesh names. Do not change shared material files when a model-specific adjustment is sufficient. Document versioned dependencies and do not reference mutable remote URLs at runtime.

## Reusable model contract

- Read `docs/modeling-and-customization.md` before authoring or modifying 3D models.
- Separate geometry, materials, textures, and animation. Do not create duplicate GLBs for color or material variants.
- Keep assembled assets in one self-contained GLB by default, with independently addressable movable parts, stable node names, pivots, and material slots. Export separate parts only when independent reuse or distribution requires it.
- Use neutral base-color maps or no color map for recolorable surfaces. Keep decorative artwork and surface detail independent. Preserve UVs and independently customizable material groups.
- Verify actual exported runtime recoloring, material replacement, texture application, and motion when applicable. Record results without claiming unperformed checks.

## Search first, create last

- Before generating any asset, follow `docs/asset-sourcing.md`: search existing local packages, then suitable external CC0 sources. Record candidates, license evidence, suitability and the reuse/adapt/create decision. Do not commission generation merely to duplicate a suitable existing asset.
- If search access is unavailable, report the blocker; do not claim that no suitable asset exists. Never download or republish uncleared assets or describe third-party work as original FrilAssets work.

## Repository hygiene

- Follow `docs/asset-file-policy.md`. Track canonical source, required regeneration/editing dependencies, runtime deliverables, metadata, license evidence, and one catalog preview by default.
- Put intermediate renders, diagnostic previews and regenerable temporary files in the ignored root `.work/` directory. Never delete irreplaceable sources or required dependencies to reduce file count.
- Verify dependency closure before removing tracked files; report unperformed clean-checkout tests. Keep runtime distribution separate from authoring and validation files.

## Catalog and type-specific packaging

- Read `docs/asset-package-requirements.md` before starting any asset. Quality first, optimize last: repository minimization applies only after visual and functional acceptance. Preserve runtime controllers, editable inputs and reproducible validators when necessary.
- Read `docs/asset-catalog-design.md` for the catalog and FrilAdd registry contract. Classify by metadata and preserve existing paths and IDs. Regenerate indexes with `python3 scripts/build_registry.py`.
