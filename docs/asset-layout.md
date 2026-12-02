# Asset layout

Use lowercase kebab-case slugs. Preserve existing package paths and IDs. This document describes the local authoring layout, not the hosted R2 object layout. See [hosted asset platform](hosted-asset-platform.md) for the planned operational storage contract. New local packages use shallow type-root/slug paths; existing category-nested packages remain supported.

| Type | Package path |
| --- | --- |
| 3D model | `assets/<slug>/` |
| Material | `materials/<slug>/` |
| Standalone texture | `textures/<slug>/` |
| Image | `images/<slug>/` |
| Environment | `environments/<slug>/` |

Additional type roots are listed in [catalog design](asset-catalog-design.md). Examples only; these assets are not yet implemented:

```text
assets/wedding-rings/
  generate.py
  model.blend
  model.glb
  preview.webp
  manifest.json
  textures/  # optional model-specific maps

materials/ivory-cotton/
  source/original.png
  maps/basecolor.webp
  maps/normal.png
  maps/roughness.png  # optional
  material.json
  generate.py         # when applicable
  preview.webp
  manifest.json

images/olive-branch/
  source/original.png
  image.webp
  preview.webp
  manifest.json
```

Keep source and deliverables together. Shared material maps belong to the material package; standalone textures belong to the texture package. A self-contained GLB may embed copies of its required maps. Record the source package path and version when reusing a material; do not rely on a network fetch.

Use `templates/manifest.json` for existing model packages and `templates/digital-asset.manifest.json` for other types. The existing model ID convention remains unchanged. New IDs use the singular technical type namespace (`image/olive-branch`, `texture/paper-grain`, `model/example`), independently of the physical root directory. Existing IDs remain unchanged.

Do not commit temporary renders or Blender backups. Use `.work/` for local experiments; ignored files are not a privacy boundary. Review public content before committing. For large binaries, avoid unnecessary Git growth. R2-backed storage is planned but is not yet configured; preserve all irreplaceable inputs until migration and recovery are verified.

For models, use meters and document axes, origin, dimensions and movable parts. Validate GLB loading and inspect visual quality and mobile cost. Record license, source provenance, AI assistance, version and validation status. Only reviewed assets may be released as CC0. See [publication](publication.md).

## Model packaging

One assembled GLB may contain multiple meshes, material slots, nodes and animation clips. Keep parts in that assembly by default. Separate files are optional for independently consumed assets, not required for independent transforms or colors. Keep the canonical generator/source authoritative and document derived exports and versioned dependencies. See [modeling and customization](modeling-and-customization.md).

## Tracked files and local workspace

The examples above describe canonical package files, not a requirement to commit every generated output. Keep one catalog preview by default. Put diagnostic previews and temporary outputs under the ignored root `.work/<asset-id>/` directory. Keep non-reproducible sources and required external dependencies. See [asset file policy](asset-file-policy.md) for the detailed inclusion rules and consumer file boundaries.

## Catalog layout

Use shallow type-root/slug paths for new packages and preserve existing paths and IDs. Manage categories, themes and use cases in [catalog metadata](asset-catalog-design.md). Consult [type-specific package requirements](asset-package-requirements.md) when deciding what to track.
