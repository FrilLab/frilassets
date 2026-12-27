<p>
  <img src="public/frilassets.svg" alt="FrilAssets by FrilLab" width="280">
</p>

# FrilAssets

The website for finding, previewing and downloading reusable 3D models, images, textures, sprites and icons, together with the asset packages it publishes.

**Status:** the website runs locally and is not deployed yet. The assets have licenses, but none is released yet.

## Run the website

Requires Node.js 22.18 or newer.

```bash
npm ci
npm run dev      # http://localhost:3000
```

The first start creates a local database and a test sign-in for the maintainer area. To fill the site with the packages in this repository, run this in a second terminal:

```bash
npm run seed     # local test data only, approves nothing
```

To open `/admin`, paste the token from `.wrangler/admin-token`.

| Command | Purpose |
| --- | --- |
| `npm run check` | Lint, types, unit tests and production build |
| `npm run test:e2e` | Test the built site in Chrome, with FrilAdd, and with a backup and restore. Run `npm run build` first |
| `npm run test:registry` | Test and verify the Git registry |
| `npm run preview` | Build and run the site in the Cloudflare runtime |
| `npm run samples` | Copy approved files to `public/samples/` |
| `npm run import` | Import packages as private drafts |

## What is where

| Path | Content |
| --- | --- |
| `src/app/` | Pages |
| `src/components/`, `src/features/` | Interface: shared components, the catalog and the maintainer area |
| `src/lib/` | Server code (`platform/`), asset rules (`assets/`) and translations (`i18n/`) |
| `worker.ts`, `wrangler.jsonc`, `migrations/` | Cloudflare entry point, configuration and database |
| `public/` | Files served as they are |
| `tests/` | Unit and end-to-end tests |
| `assets/`, `images/`, `icons/`, `sprites/`, `textures/` | Asset packages: sources, exports, previews and metadata |
| `collections/`, `registry/`, `registry.json` | Collections and the generated Git registry |
| `scripts/`, `templates/` | Tools and metadata templates |

## Documentation

- **Website:** [architecture](docs/hosted-asset-platform.md), [design](docs/design.md), [operations](docs/platform-operations.md), [verification record](docs/platform-verification.md)
- **Assets:** [layout](docs/asset-layout.md), [files to track](docs/asset-file-policy.md), [package requirements](docs/asset-package-requirements.md), [sourcing](docs/asset-sourcing.md), [production](docs/production-workflow.md), [publication](docs/publication.md)
- **By type:** [models](docs/modeling-and-customization.md), [materials and textures](docs/materials-and-textures.md), [images and environments](docs/images-and-environments.md)
- **Registry:** [catalog and FrilAdd contract](docs/asset-catalog-design.md)

## Assets

FrilAssets mainly shows AI-generated, AI-assisted and procedural work, next to handmade, adapted and imported assets. Using AI is not required. Git packages stay authoritative until a documented cutover to the hosted platform.

New packages go in `<type>/<slug>/`. Existing paths and IDs never change. Describe the use of an asset in its metadata, not in its folder name. After a change, run `python3 scripts/build_registry.py`.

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
