# Asset layout

Use lowercase kebab-case slugs. Preserve existing model paths.

| Type | Package path |
| --- | --- |
| 3D model | `assets/<category>/<slug>/` |
| Material | `materials/<category>/<slug>/` |
| Standalone texture | `textures/<category>/<slug>/` |
| Image | `images/<category>/<slug>/` |
| Environment | `environments/<category>/<slug>/` |

Examples only; these assets are not yet implemented:

```text
assets/wedding/wedding-rings/
  generate.py
  model.blend
  model.glb
  preview.webp
  manifest.json
  textures/  # optional model-specific maps

materials/paper/ivory-cotton/
  source/original.png
  maps/basecolor.webp
  maps/normal.png
  maps/roughness.png  # optional
  material.json
  generate.py         # when applicable
  preview.webp
  manifest.json

images/botanical/olive-branch/
  source/original.png
  image.webp
  preview.webp
  manifest.json
```

Keep source and deliverables together. Shared material maps belong to the material package; standalone textures belong to the texture package. A self-contained GLB may embed copies of its required maps. Record the source package path and version when reusing a material; do not rely on a network fetch.

Use `templates/manifest.json` for existing model packages and `templates/digital-asset.manifest.json` for other types. The existing model ID convention remains unchanged. New non-model IDs are namespaced by their root directory.

Do not commit temporary renders or Blender backups. Use `.work/` for local experiments; ignored files are not a privacy boundary. Review public content before committing. For large binaries, decide on Git LFS or release storage before committing; neither is configured yet.

For models, use meters and document axes, origin, dimensions and movable parts. Validate GLB loading and inspect visual quality and mobile cost. Record license, source provenance, AI assistance, version and validation status. Only reviewed assets may be released as CC0. See [publication](publication.md).

## Model packaging

One assembled GLB may contain multiple meshes, material slots, nodes and animation clips. Keep parts in that assembly by default. Separate files are optional for independently consumed assets, not required for independent transforms or colors. Keep the canonical generator/source authoritative and document derived exports and versioned dependencies. See [modeling and customization](modeling-and-customization.md).

## Tracked files and local workspace

The examples above describe canonical package files, not a requirement to commit every generated output. Keep one catalog preview by default. Put diagnostic previews and temporary outputs under the ignored root `.work/<asset-id>/` directory. Keep non-reproducible sources and required external dependencies. See [asset file policy](asset-file-policy.md) for the detailed inclusion rules and consumer file boundaries.

## Future catalog layout

The existing paths and IDs remain supported. The [Registry V1 design](asset-catalog-design.md) proposes shallow type-root/slug packages with categories, themes and use cases managed as metadata, not folders. Do not move existing packages before a compatible migration. Consult [type-specific package requirements](asset-package-requirements.md) when deciding what to track.
