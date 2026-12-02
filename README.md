# FrilAssets

Free, AI-assisted digital assets optimized for the web, with reviewed assets released under CC0.

An independent asset-production workspace transitioning to a hosted asset library for 3D models, materials, textures, illustrations, backgrounds, and lighting environments. The planned public catalog and private administration service will use Cloudflare Workers, D1 and R2. The existing Git-based workflow remains operational until migration is verified. See the [public catalog](registry/public/assets.json) for released assets.

## Hosted platform roadmap

See the [hosted asset platform architecture](docs/hosted-asset-platform.md) for the accepted direction, data ownership, security, release compatibility, migration and implementation sequence. The hosted service is not implemented or deployed yet.

## Current authoring layout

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

Build the [catalog indexes and FrilAdd registry](docs/asset-catalog-design.md) with `python3 scripts/build_registry.py`. Use `--check` to verify the committed outputs.

## Licensing

The existing MIT LICENSE covers repository software and documentation. Only asset files explicitly designated CC0-1.0 in an asset manifest are offered under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Review rights and provenance before publication; third-party rights are not waived.

## Sourcing policy

Search first, create last. Reuse suitable existing CC0 assets before spending resources on generation. See [asset sourcing](docs/asset-sourcing.md) for the required discovery and provenance gate.

See [asset file policy](docs/asset-file-policy.md) for minimal tracked packages, local validation outputs, and consumer distribution boundaries.

## Catalog and packaging direction

See [type-specific package requirements](docs/asset-package-requirements.md) for authoring and tracked-file rules.
