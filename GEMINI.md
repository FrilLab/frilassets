# Gemini workspace

Follow `AGENTS.md`, `docs/asset-layout.md`, `docs/hosted-asset-platform.md`, and the relevant type-specific guidelines.

Create one asset at a time in its own shallow technical type-root slug directory (`assets/<slug>/`, `images/<slug>/`, `textures/<slug>/`, `sprites/<slug>/`, etc.), while preserving all existing legacy package paths and IDs. For models, preserve reproducible Blender Python scripts and export a standalone GLB. For images, textures, and sprites, preserve the cleared original generation output and record the actual prompt, tool, model, and editing steps; use PNG as canonical source and runtime file when one file serves both roles, and keep distinct originals when post-processing changes the output. For materials, derive aligned maps from a coherent surface source and document physical scale and color spaces. If image generation is unavailable, report it rather than substituting unrelated assets.

Never fabricate missing prompts, model names, generation parameters, or source code. Missing creation resources do not invalidate an otherwise valid handmade or AI-generated asset. Distinguish creation resources from runtime deliverables, and never execute uploaded Python or other arbitrary code on the website or during FrilAdd installation.

Inspect actual renders or images, record measured validation results, and leave the asset unreleased (`status: "draft"`) until visual, technical, and rights review are completed. Do not automatically assign CC0 to AI-generated output; keep uncleared assets out of public production releases. Do not change other repositories or install unapproved infrastructure. Keep experiments in local `.work/`; ignored files are not a security boundary.

See `docs/production-workflow.md` for the review gates and `docs/collections/wedding-stationery.md` for the first proposed collection.

For every 3D task, follow `docs/modeling-and-customization.md`. Keep envelope, flap, letter, and optional seal in one assembly GLB; do not duplicate geometry for color variants. Use neutral textures, stable semantic material slots, explicit pivots, and a separate letter-front content surface. Keep standalone seal or letter exports optional rather than mandatory. Test the exported GLB, not just the Blender source.

Before any image or model generation, perform the sourcing gate in `docs/asset-sourcing.md`. Existing discovery prevents unnecessary duplication and verifies provenance without prohibiting original AI-assisted or procedural asset production when justified for creative, educational, reproducibility, or product-quality reasons. Record sources and decisions in the asset notes or manifest; if web access is unavailable, report the limitation explicitly.

Before committing an asset, apply `docs/asset-file-policy.md`. Write additional validation renders and temporary masks to `.work/<asset-id>/`, not the tracked package. Preserve one catalog preview (or use the runtime PNG directly for images/sprites/icons) and all necessary source dependencies. List tracked files, consumer files and measured sizes; do not claim reproducibility without a clean-checkout test. Do not delete existing user work or alter model behavior merely to clean up files.

For each new asset, consult `docs/asset-package-requirements.md` and `docs/asset-catalog-design.md`. Choose files by asset type and actual dependencies, not a fixed checklist of generated outputs. Finish visual and functional acceptance before optimization and packaging. A simple SVG or PNG image can serve as its own preview; an interactive model may require a runtime helper and validators. Preserve current paths and manifest compatibility.
