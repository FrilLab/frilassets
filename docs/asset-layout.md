# Asset layout

Use lowercase kebab-case slugs. Preserve existing package paths and IDs. This document describes the local authoring layout, not the hosted R2 object layout. See [hosted asset platform](hosted-asset-platform.md) for the operational storage contract. New local packages use shallow technical type-root/slug paths; existing category-nested packages remain supported.

| Type | Package path |
| --- | --- |
| 3D model | `assets/<slug>/` |
| Image | `images/<slug>/` |
| Standalone texture | `textures/<slug>/` |
| 2D sprite | `sprites/<slug>/` |
| Icon | `icons/<slug>/` |
| Material | `materials/<slug>/` |
| Visual effect | `effects/<slug>/` |
| Environment | `environments/<slug>/` |
| Audio | `audio/<slug>/` |

Create type-root directories only when actual content requires them; do not keep empty placeholder directories or `.gitkeep` files. Do not organize physical directories by use case (`wedding/`, `floral/`, `game/`, etc.); use manifest metadata (`category`, `tags`, `themes`, `useCases`, `creationMethods`) and `collections/` for discovery.

Examples:

```text
assets/wedding-rings/
  generate.py
  model.blend
  model.glb
  preview.webp
  manifest.json
  textures/  # optional model-specific maps

images/background-white-silk/
  image.png
  manifest.json

textures/texture-handmade-paper/
  texture.png
  manifest.json

sprites/particle-rose-petal/
  sprite.png
  manifest.json
```

Keep source, creation resources (when applicable), deliverables, and metadata together. When a PNG serves as both canonical source and runtime deliverable, keep that single PNG rather than duplicating it. When post-processing modifies the generated image, retain the distinct original separately from the runtime deliverable. Shared material maps belong to the material package; standalone textures belong to the texture package. A self-contained GLB may embed copies of its required maps. Record the source package path and version when reusing a material; do not rely on a network fetch.

Use `templates/manifest.json` for model packages and `templates/digital-asset.manifest.json` for other types. Existing model ID conventions remain unchanged. New IDs use the singular technical type namespace (`image/olive-branch`, `texture/texture-handmade-paper`, `sprite/particle-rose-petal`, `model/example`), independently of physical directories. Existing IDs remain unchanged.

Do not commit temporary renders or Blender backups. Use `.work/` for local experiments; ignored files are not a privacy boundary. Review public content and creation resources before committing. Keep uncleared assets in private local staging or private R2 storage, not a public Git branch.

For models, use meters and document axes, origin, dimensions and movable parts. Validate GLB loading and inspect visual quality and mobile cost. Record license, source provenance, AI assistance, creation methods, version and validation status. Only reviewed assets may be released as CC0. See [publication](publication.md).

## Model packaging

One assembled GLB may contain multiple meshes, material slots, nodes and animation clips. Keep parts in that assembly by default. Separate files are optional for independently consumed assets, not required for independent transforms or colors. Keep the canonical generator/source authoritative and document derived exports and versioned dependencies. See [modeling and customization](modeling-and-customization.md).

## Tracked files and local workspace

The examples above describe canonical package files, not a requirement to commit every generated output. Keep one catalog preview by default (or use the runtime image/sprite/icon directly when appropriate). Put diagnostic previews and temporary outputs under the ignored root `.work/<asset-id>/` directory. Keep non-reproducible sources and required external dependencies. See [asset file policy](asset-file-policy.md) for the detailed inclusion rules and consumer file boundaries.

## Website samples

`public/samples/{models,images,textures,sprites,icons}/<slug>/` holds copies that the website serves directly. The package stays the original. `npm run samples` creates the copies, and a test fails if one differs from its package.

A package qualifies when its manifest has `validation.rightsReview: true` and an `assetLicense`, `assetLicenseFiles` names every copied file, runtime files are at most 1 MiB each, and previews at most 500 KB. `public/samples/index.json` records the source package, version, license and SHA-256 of each file. Run it again after changing a package. Larger packages are left out: the museum, the magazine, the silk background and the paper texture.

## Catalog layout

Use shallow type-root/slug paths for new packages and preserve existing paths and IDs. Manage categories, themes, creation methods, and use cases in [catalog metadata](asset-catalog-design.md). Consult [type-specific package requirements](asset-package-requirements.md) when deciding what to track.
