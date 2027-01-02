# Lantern Vault

Barrel-vaulted interior kit with bronze reveals, benches and fanlights, for an 18 × 20 m room.

Supply the four enclosing walls and floor separately, as in the preview. Place the floor at Y=0. Centre the side walls at X=±9, the end walls at Z=±10. Wall height is 5.16 m. Entrance faces inward from +Z. Use double-sided materials. The nine mesh names are finish groups. Replace Glass with an unlit material for a luminous roof. The feet of the eight piers are at X=±5.97, Z=±6 and ±9.55. Four benches sit at X=±3.52, Z=−2.6 and +3.5. Allow clearance when moving the camera.

## Reproduction and inspection

Run `blender -b --factory-startup --python-exit-code 1 -P generate.py` from this package in a scratch checkout. This writes model.blend and model.glb beside the generator. Blender 5.2.2 LTS. Units are metres, glTF Y up. Metric box UVs suit tiling finishes. Use only model.glb at runtime.

Three.js GLTFLoader loaded 1,242,572 bytes, 9 meshes, 17,624 triangles. Checked bounds and UV and normal attributes. Verified visible pixel changes after recoloring, replacing a material and changing its DataTexture. Inspected arches and sight lines in a mobile viewport. The WebP is a Three.js rendering on a neutral set.

## Discovery and rights · 2026-12-31

Searched for a vaulted museum skylight. FrilAssets architecture/museum-open-hall has a pitched roof and a different footprint. [Rostock Arches](https://polyhaven.com/a/rostock_arches) from Poly Haven ([CC0](https://polyhaven.com/license)) is a lighting environment. We needed physical ribs and exact clearance in an 18 × 20 m space. The geometry here is original.

Original procedural work written with Codex (GPT-6) and Blender Python. Candidates considered from their published descriptions only. No external media or textures included. Generator code under MIT.

### Repository and exhibition approval · 2026-12-31

The project owner approved public inclusion of model.blend, model.glb and preview.webp in FrilLab/frilassets and use of the model, including its compressed runtime copy, in the Musée d’Amour exhibition demo. This limited authorization is recorded in PR #41. The procedural generator retains its MIT license.

The asset remains a draft. No CC0 dedication or general license to redistribute the asset is granted here. Package release and publication to an installable registry remain outside the approval. The release-level rights review flag stays false until a separate release review.
