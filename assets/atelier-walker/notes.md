# Atelier Walker

Articulated walking figure with detachable outerwear, shoulder bag and optional fringe, bun and bob.

Height 1.797 m. Faces +Z with shoes at Y=0. Choose Bob, Bun or neither. Hide Duster for a short jacket and all nodes starting with Bag to remove the accessory. Recolor the Cloth, Twill, Hair and Skin slots independently. Scene nodes are siblings at their bind pivots. This is a modular figure with no embedded clips.

For articulation, use Pelvis as root and Face as the head pivot. For each suffix 0 and 1, parent Thigh → Shin → Shoe and Sleeve → Cuff → Hand/Thumb preserving world transforms. Attach the hair and facial features to Face, outerwear to Pelvis. Use a positive X rotation for knee flexion. A consumer can merge the rigid parts into one weighted mesh and animate the joint hierarchy. The preview shows three configurations of one file.

## Skinning suggestions

The long coat has eight rings with shallow pleats widening below the belt. For a walking pose, create two virtual pivots at (±0.09, 0.94, 0). Blend from pelvis at the waist to the corresponding pivot at the hem using the clamped weight (0.94 − y) / 0.29. Crossfade left and right influences over the middle 15 cm. Drive both panels from the legs with delayed follow-through. Leave the top of BagStrap on the chest and weight its lower end to BagBody, pivoted at (0.066, 0.93, −0.17). Attach Ribbon to Cuff. For a blink, group Eye, Iris, Spark and Lid by prefix under a pivot at eye height 1.63 m, scale locally on Y and restore. All coordinates are given in glTF bind space. These are optional runtime bindings.

## Reproduction and inspection

Run `blender -b --factory-startup --python-exit-code 1 -P generate.py` from this package in a scratch checkout. This writes model.blend and model.glb beside the generator. Blender 5.2.2 LTS. Units are metres, glTF Y up. Metric box UVs suit tiling finishes. Use only model.glb at runtime.

Three.js GLTFLoader loaded 276,544 bytes, 54 meshes, 6,428 triangles. Checked bounds and UV and normal attributes. Verified visible pixel changes after recoloring, replacing a material and changing its DataTexture. Verified rotation of Sleeve0 and inspected walking poses in a mobile viewport. The WebP is a Three.js rendering on a neutral set.

## Discovery and rights · 2026-12-31

Searched for modular low-poly adult gallery visitors. The local consumer used basic primitives. [Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter) by Quaternius (CC0 as indicated on the pack page) contains pre-authored characters. The custom garment switches and independent joint origins here let a renderer build its own skin and sample poses by distance. No third-party mesh was imported.

Original procedural work written with Codex (GPT-6) and Blender Python. Candidates considered from their published descriptions only. No external media or textures included. Generator code under MIT.

### Repository and exhibition approval · 2026-12-31

The project owner approved public inclusion of model.blend, model.glb and preview.webp in FrilLab/frilassets and use of the model, including its compressed runtime copy, in the Musée d’Amour exhibition demo. This limited authorization is recorded in PR #41. The procedural generator retains its MIT license.

The asset remains a draft. No CC0 dedication or general license to redistribute the asset is granted here. Package release and publication to an installable registry remain outside the approval. The release-level rights review flag stays false until a separate release review.
