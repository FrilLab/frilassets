# FrilAssets

Free, AI-assisted digital assets optimized for the web, with reviewed assets released under CC0.

An independent asset-production workspace for 3D models, materials, textures, illustrations, backgrounds, and lighting environments. No assets are currently released in this repository.

## Layout

- `assets/`: categorized 3D models; existing paths remain unchanged.
- `materials/`: reusable material definitions and their aligned texture maps.
- `textures/`: standalone surface textures, patterns, and ornaments.
- `images/`: illustrations, backgrounds, botanical and decorative images.
- `environments/`: studio and outdoor environment assets.
- `scripts/`: shared Blender and validation utilities.
- `viewer/`: reserved for a standalone preview tool.
- `templates/`: asset metadata and publication templates.
- `docs/`: production and publication conventions.

See [asset layout](docs/asset-layout.md), [reusable model and customization guidelines](docs/modeling-and-customization.md), [material and texture guidelines](docs/materials-and-textures.md), [image and environment guidelines](docs/images-and-environments.md), [production workflow](docs/production-workflow.md), [publication guidelines](docs/publication.md), and [Collection 001](docs/collections/wedding-stationery.md).

FrilStudio, FrilCraft, and FrilRemotion are intended consumers, not runtime dependencies. No installation registry or viewer is implemented yet.

## Licensing

The existing MIT LICENSE covers repository software and documentation. Only asset files explicitly designated CC0-1.0 in an asset manifest are offered under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Review rights and provenance before publication; third-party rights are not waived.

## Sourcing policy

Search first, create last. Reuse suitable existing CC0 assets before spending resources on generation. See [asset sourcing](docs/asset-sourcing.md) for the required discovery and provenance gate.

See [asset file policy](docs/asset-file-policy.md) for minimal tracked packages, local validation outputs, and consumer distribution boundaries.

## Catalog and packaging direction

See [asset catalog design](docs/asset-catalog-design.md) for the proposed shallow, type-based layout, search metadata, collections and generated registry, and [type-specific package requirements](docs/asset-package-requirements.md) for production and final tracked-file rules. Registry generation, additional type schemas and consumer integration are planned, not implemented by these documents.
