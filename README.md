# FrilAssets

An AI-focused, open digital asset library showcasing reusable 3D models, images, textures, sprites, materials, and creation resources, with reviewed assets released under CC0.

FrilAssets primarily highlights **AI-generated**, **AI-assisted**, and **procedural** assets alongside **handmade**, **adapted**, and **imported** works. AI usage is not mandatory; what differentiates FrilAssets is sharing both clean runtime deliverables and transparent, legally publishable creation resources (prompts, model/tool records, Blender/Python generators, editable vectors, shaders, and creation notes) whenever available.

## Hosted platform and web application

See [hosted asset platform architecture](docs/hosted-asset-platform.md) for the accepted direction, data ownership, security, release compatibility, migration, and implementation sequence.

The web application (`web/`) implements the public asset catalog and private admin foundation using **React, Vite, TypeScript, shadcn/ui, Tailwind CSS, Cloudflare Workers Static Assets, D1, and R2**. Git-based packages remain authoritative for legacy authoring assets until migration is verified. See the [public catalog](registry/public/assets.json) for currently released Git catalog entries.

## Authoring layout

New packages use shallow technical type roots (`<type-root>/<slug>/`); existing legacy nested model paths and IDs are preserved unchanged:

- `assets/`: 3D model packages (existing legacy nested paths plus `assets/<slug>/` for new packages).
- `images/`: standalone raster/vector images (`images/<slug>/`).
- `textures/`: tileable and surface textures (`textures/<slug>/`).
- `sprites/`: 2D game/animation sprites (`sprites/<slug>/`).
- `scripts/`: registry builder, tests, and shared tooling.
- `templates/`: asset metadata, material, and sourcing templates.
- `docs/`: production, creation-resource, catalog, and platform documentation.
- `web/`: React/Vite/Workers catalog and admin application.

Additional type roots (`icons/`, `materials/`, `effects/`, `environments/`, `audio/`) appear only when actual content requires them. Do not organize physical directories by use case (such as wedding or game); use manifest metadata (`category`, `tags`, `themes`, `useCases`, `creationMethods`) and `collections/` for discovery.

See [asset layout](docs/asset-layout.md), [reusable model and customization guidelines](docs/modeling-and-customization.md), [material and texture guidelines](docs/materials-and-textures.md), [image and environment guidelines](docs/images-and-environments.md), [production workflow](docs/production-workflow.md), [publication guidelines](docs/publication.md), and [Collection 001](docs/collections/wedding-stationery.md).

Build the [catalog indexes and FrilAdd registry](docs/asset-catalog-design.md) with `python3 scripts/build_registry.py`. Use `--check` to verify the committed outputs.

## Creation-resource policy

When available and legally publishable, assets may include creation resources alongside runtime deliverables:

- Original generation prompts and actual AI tool/model information
- Python generation scripts and Blender `.blend` editable sources
- SVG source artwork and procedural shader code
- Creation instructions and editing/post-processing notes

Missing creation resources never invalidate an otherwise valid handmade or AI-generated asset, and missing prompts/models/scripts must never be fabricated. Public creation resources are reviewed for secrets, unsafe behavior, private paths, third-party rights, and license compatibility. The website and FrilAdd never automatically execute downloaded or uploaded scripts.

## Licensing

The existing MIT LICENSE covers repository software and documentation. Only asset files explicitly designated CC0-1.0 in an asset manifest are offered under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Review rights and provenance before publication; third-party rights are not waived, and AI-generated outputs are not automatically assigned CC0 without review.

## Sourcing policy

Discovery before creation: search existing local packages and external CC0 sources to avoid unnecessary duplication and verify provenance. Original AI-assisted and procedural production is supported whenever there is a legitimate creative, educational, reproducibility, or product-quality reason. See [asset sourcing](docs/asset-sourcing.md).

See [asset file policy](docs/asset-file-policy.md) and [type-specific package requirements](docs/asset-package-requirements.md) for minimal tracked packages, local `.work/` validation outputs, and consumer distribution boundaries.
