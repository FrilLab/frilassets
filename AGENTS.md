# Agent instructions

- The FrilAssets website is the centre of this repository. The app is at the root (`src/`, `worker.ts`), next to the asset packages it publishes. Read `docs/hosted-asset-platform.md` before changing it. The approved baseline is Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide, Oxlint and npm, running on Cloudflare Workers through OpenNext with D1 and R2. Additional frameworks and paid services require approval.
- Read `docs/asset-layout.md` and the relevant type-specific guidelines before creating an asset. Use shallow technical type roots for new authoring packages (`assets/<slug>/`, `images/<slug>/`, `textures/<slug>/`, `sprites/<slug>/`, creating other roots only when needed). Keep source, generation code when applicable, exports, previews and metadata together in a single asset directory.
- Do not provision production cloud resources, change DNS, activate an official provider, or delete legacy packages without explicit approval. Preserve stable asset IDs, reviewed release bytes and existing FrilAdd compatibility.
- Work on a dedicated branch and do not modify FrilStudio, FrilCraft, FrilRemotion, or FrilAdd. Consult their contracts read-only when relevant.
- Prefer Blender Python and standard glTF/GLB for 3D. Use the appropriate image-generation or procedural workflow for raster assets. Do not introduce application frameworks or dependencies without approval.
- Validate actual output, not only code: geometry and pivots for models, map alignment and color spaces for materials, repeat boundaries for tileable textures, alpha and composition for images, and lighting range for HDR environments. Record file sizes and provenance.
- Do not generate unrelated PBR maps independently; derive or author coherent maps and inspect the results. Never claim measured physical accuracy without evidence.
- Never include secrets, private client media, unlicensed references or third-party content without compatible rights. Only mark reviewed assets CC0. A public branch is already public; keep uncleared source material local or in private staging. Do not publish to Sketchfab or other external platforms without approval.
- Keep public documentation in English. Do not claim unimplemented tools or unverified results.
- Preserve existing model paths and public mesh names. Do not change shared material files when a model-specific adjustment is sufficient. Document versioned dependencies and do not reference mutable remote URLs at runtime.

## Website

- Develop from the repository root: `npm ci`, `npm run dev`, and `npm run check` before finishing. Run `npm run build && npm run test:e2e` after changing pages, routes, storage or publishing. Never delete or weaken a test to make it pass.
- Follow `docs/design.md` for the interface. Look at real screens, on mobile and in dark mode too.
- Next.js changes between versions. Read the guides in `node_modules/next/dist/docs/` instead of relying on memory.
- Keep server code in `src/lib/platform/` and `src/lib/data.ts`. Components and features never import it; lint enforces this. Use `"use client"` only for small interactive parts.
- Interface text belongs in `src/lib/i18n/`, in English, Korean and Japanese. The maintainer area stays in English.
- `public/` is served as it is. Never put uploads, drafts, sources or unreviewed files there. Only `npm run samples` writes to `public/samples/`.

## Creation-resource policy

- FrilAssets primarily showcases AI-generated, AI-assisted, and procedural assets while also supporting handmade, adapted, and imported assets. AI usage is not a mandatory registration requirement.
- Support combinations of `ai-generated`, `ai-assisted`, `procedural`, `handmade`, `adapted`, and `imported` via `creationMethods`. Prefer original AI-assisted and procedural production for the distinctive FrilAssets collection.
- Share transparent creation resources alongside reusable runtime assets whenever available and legally publishable: original generation prompts, actual AI tool and model info, Python generation scripts, Blender editable sources, SVG source artwork, procedural shader code, creation instructions, and editing/post-processing notes.
- Never fabricate missing prompts, model names, generation parameters, or source code. Missing creation resources do not invalidate an otherwise valid handmade or AI-generated asset.
- Distinguish creation resources from runtime deliverables (`runtime` / `deliverables` / `glb`). Review public creation resources for secrets, unsafe behavior, private paths, third-party rights, and license compatibility.
- Never execute uploaded Python or other arbitrary code on the website or automatically during FrilAdd installation.

## Reusable model contract

- Read `docs/modeling-and-customization.md` before authoring or modifying 3D models.
- Separate geometry, materials, textures, and animation. Do not create duplicate GLBs for color or material variants.
- Keep assembled assets in one self-contained GLB by default, with independently addressable movable parts, stable node names, pivots, and material slots. Export separate parts only when independent reuse or distribution requires it.
- Use neutral base-color maps or no color map for recolorable surfaces. Keep decorative artwork and surface detail independent. Preserve UVs and independently customizable material groups.
- Verify actual exported runtime recoloring, material replacement, texture application, and motion when applicable. Record results without claiming unperformed checks.

## Search first, create last

- Before generating any asset, follow `docs/asset-sourcing.md`: search existing local packages and suitable external CC0 sources. Record candidates, license evidence, suitability and the reuse/adapt/create decision.
- Existing asset discovery prevents unnecessary duplication and establishes provenance, while allowing original AI or procedural asset production when there is a legitimate creative, educational, reproducibility, or product-quality reason.
- If search access is unavailable, report the blocker; do not claim that no suitable asset exists. Never download or republish uncleared assets or describe third-party work as original FrilAssets work.

## Repository hygiene

- Follow `docs/asset-file-policy.md`. Track canonical source, required regeneration/editing dependencies, runtime deliverables, metadata, license evidence, and one catalog preview by default.
- Put intermediate renders, diagnostic previews and regenerable temporary files in the ignored root `.work/` directory. Never delete irreplaceable sources or required dependencies to reduce file count.
- Do not create empty placeholder directories or `.gitkeep` files for hypothetical future asset types. Create directories only when actual content requires them.
- Verify dependency closure before removing tracked files; report unperformed clean-checkout tests. Keep runtime distribution separate from authoring and validation files.

## Catalog and type-specific packaging

- Read `docs/asset-package-requirements.md` before starting any asset. Quality first, optimize last: repository minimization applies only after visual and functional acceptance. Preserve runtime controllers, editable inputs and reproducible validators when necessary.
- Read `docs/asset-catalog-design.md` for the catalog and FrilAdd registry contract. Classify by metadata and preserve existing paths and IDs. Regenerate indexes with `python3 scripts/build_registry.py`.
