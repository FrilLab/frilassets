# Wedding Envelope (`wedding/wedding-envelope`)

## Mesh Names & Structure

The asset exports strictly three standalone, single-primitive meshes (compatible with `THREE.GLTFLoader` so each node resolves directly to a `THREE.Mesh`):

1. `Envelope_Body` — 1,424 triangles (714 vertices)
2. `Envelope_Flap` — 330 triangles (167 vertices)
3. `Letter_Card` — 380 triangles (192 vertices)

- **Total geometry**: 2,134 triangles (1,073 vertices in Blender; 1,200 in the GLB, where normals and UV seams split vertices)
- **Standalone GLB size**: ~58.5 KB (`58,480` bytes), zero external files or image textures

## Dimensions (Meters)

Coordinate conventions:
- **Blender**: `+X` right, `-Y` front, `+Z` up
- **glTF / Three.js (`+Y` up)**: `+X` right, `+Y` up, `+Z` front

| Part | Width (`X`) | Height | Thickness / Depth | Notes |
| :--- | :---: | :---: | :---: | :--- |
| `Envelope_Body` | `0.2200 m` | `0.1100 m` | `0.0056 m` | Hollow manifold pocket (`0.7 mm` cotton stock walls, `3.7 mm` internal slot clearance) |
| `Envelope_Flap` | `0.2184 m` | `0.0700 m` (length) | `0.0007 m` (sheet) | Editorial rounded Euro-flap (`16.8 mm` apex radius) with gentle natural paper bow |
| `Letter_Card` | `0.2050 m` | `0.0950 m` | `0.0008 m` | Flat heavy cotton card with `3.0 mm` rounded corners and normalized `[0, 1]` planar UVs |
| **Assembled Bounds** | `0.2200 m` | `0.1790 m` | `0.0178 m` | Includes opened tilted flap height (`Z_max = 0.1790 m`) and rear tilt |

## Letter Card Visibility & Clearance

- The top edge of `Letter_Card` sits at `0.1380 m` above the ground plane (`Z = 0` in Blender / `Y = 0` in Three.js), with its bottom edge at `0.0430 m` inside the pocket.
- **Extension above the `0.1100 m` upper envelope edge**: **`0.0280 m` (`28.0 mm`)**, or **`29.5%`** of the `0.0950 m` card height.
- **Extension above the `0.1048 m` tailored front pocket lip**: **`0.0332 m` (`33.2 mm`)**, or **`34.9%`** of the card height.
- Both measurements sit cleanly within the `25%–35%` target visibility window.
- Horizontal clearance inside the pocket is `5.0 mm` per side (`7.5 mm` inset from the outer `0.2200 m` envelope edges), and front/back slot clearance exceeds `1.1 mm` on both sides with zero BVH triangle intersections.

## Flap & Card Origins / Animation Pivots

- **`Envelope_Flap` pivot**:
  - Placed directly on the horizontal fold line along the back upper edge: `(0.0, +0.00245, 0.11039)` in Blender (`[0.0, 0.11039, -0.00245]` in glTF/Three.js).
  - Local mesh geometry is authored in its neutral vertical hinge frame with a rounded semi-cylindrical hinge edge, and rotated `-11.5°` around the horizontal `X` axis (`flap.rotation.x` in Three.js) for a natural just-opened presentation pose.
  - Animating `Envelope_Flap.rotation.x` in Three.js pivots around the back upper crease. Positive rotation moves the flap forward, toward closed. It stays clear of the body from `-130°` to `+90°`.
  - **The flap cannot close flat.** The hinge is on the back wall, so a rigid flap cuts into the pocket from about `+95°`. Above `+2°` it also meets the card unless the card is first lowered by at least `30 mm`. Use the model for opening and reveal motion, not a sealed envelope.
- **`Letter_Card` origin**:
  - Placed at the exact geometric center of the card: `(0.0, +0.0001, 0.0905)` in Blender (`[0.0, 0.0905, -0.0001]` in glTF/Three.js).
  - Animating `Letter_Card.position.y` in Three.js slides the card through the envelope mouth. With the flap at rest it is clear of the body and flap from `38 mm` below to `100 mm` above its default position.

## Material Summary

No image textures are used in v1:
- **`Mat_Envelope`** (`Principled BSDF`, `Roughness = 0.84`, `Metallic = 0.0`, `IOR = 1.48`):
  - Driven by face-corner vertex color attribute `Color` (`COLOR_0` in glTF) so exterior and interior tones export inside a single glTF primitive per mesh:
    - **Envelope exterior**: Warm ivory / soft cream (`#F1E7D6` sRGB)
    - **Envelope interior & bespoke flap liner**: Slightly darker warm champagne ivory (`#DBC9B0` sRGB), inset `4.8 mm` from the flap edge like a traditional lined wedding envelope
- **`Mat_Letter_Card`** (`Principled BSDF`, `Roughness = 0.76`, `Metallic = 0.0`, `IOR = 1.48`):
  - Uniform clean pearl off-white (`#FCFBF7` sRGB), subtly brighter than the envelope exterior to ensure clear visual separation at the pocket opening.

Customization limits:

- Body and flap share `Mat_Envelope`. Its `color` multiplies the ivory vertex colors, so results are warmer and darker than the chosen color. Set `vertexColors = false` on a cloned material for an exact color; this also removes the liner tone.
- Both faces of `Letter_Card` share one material and UV layout. Artwork is upright on the front (`flipY = false`) and appears mirrored on the back.

## Key Modeling Decisions

- **Pocket-side front presentation**: Oriented with the tailored pocket facing forward (`+Z` in glTF / `-Y` in Blender) and the continuous rear sheet + flap hinge along the back upper edge, allowing `Envelope_Flap` to frame the emerging `Letter_Card` with its warmer interior liner while keeping the front of `Letter_Card` completely unobstructed for future typography or texture overlays.
- **Seam-aligned manifold topology**: Dedicated edge loops track the diagonal front pocket overlap seams (`0.28 mm` paper step with tight normal-support loops) and true parallel Minkowski contour offsets form the Euro-flap, ensuring crisp editorial shading with zero non-manifold edges, zero degenerate faces, and zero self-intersections.
- **Studio preview separation**: Camera, backdrop, and studio area lights live in a dedicated `Studio_Preview` collection in `model.blend` for reproducible `preview.webp` rendering, and are excluded from `model.glb`.

## FrilAdd and FrilCraft qualification

Tested the existing GLB from a clean Git archive in an isolated, unpublished Registry v2 candidate. The candidate exercised the release path with test-only review and license fields. The tracked manifest is the release and licensing record.

- FrilAdd 0.2.3 verified one item and one file. `friladd add wedding.wedding-envelope --registry ../provider/registry.json --managed` installed the GLB at `public/frilassets/wedding/wedding-envelope/model.glb`, and `friladd status --check` reported it unchanged. The installed file and HTTP response were both 58,480 bytes and matched the SHA-256 in the asset manifest.
- In the same clean consumer, `friladd add frilcraft/envelope-reveal` resolved Craft's active official provider at revision `a5e57a4cda0a12c4dcce906ea98d20a94f1346a5`. A production Vite 8.3.0 build rendered that installed component alongside the installed GLB using React 19.2.0, Tailwind CSS 4.3.0 and Three.js 0.186.1.
- Chrome 159.0.8154.34 rendered all 2,134 triangles with no uncaught page errors. The run verified all three named meshes, the flap pivot and card UVs. The component's `onOpenChange` callback drove flap rotation, card translation and a replacement material with a canvas texture. Closing restored the baseline. Browser readback measured 44,704 visible pixels initially and 48,414 after opening. Screenshots were inspected locally.
- The consumer owns the Three.js view and callback. This run covered the self-contained GLB and desktop software WebGL. It did not exercise a native Craft GLB renderer, external textures, mobile, or official FrilAssets discovery.

## Issue #16 qualification verification (2026-12-21)

Re-verified the tracked package bytes and metadata against the Issue #16 acceptance checklist without modifying `model.glb`, `manifest.json` (`status: "draft"`, `assetLicense: null`, `rightsReview: false`), or existing asset ID (`wedding/wedding-envelope`):

- **Binary integrity**: `model.glb` is `58,480` bytes with SHA-256 `bab195344f4124c46e969f9f50463c222290364f9da556bb3f3a363f898e2496` (exact match to `manifest.json`).
- **glTF 2.0 container check**: Valid `glTF` v2 binary header and length; zero external buffer or image URIs (`external_uris: []`).
- **Named nodes & pivots**: Verified `Envelope_Body` (origin `[0, 0, 0]`), `Envelope_Flap` (pivot `[0, 0.11039, -0.00245]`, X-axis rotation `-11.5°`), and `Letter_Card` (origin `[0, 0.0905, -0.0001]`, `TEXCOORD_0` planar UVs).
- **Materials & attributes**: Verified single-primitive meshes with `Mat_Envelope` (`COLOR_0` vertex colors) and `Mat_Letter_Card`.
- **Provenance audit**: Confirmed `generate.py` constructs all geometry and materials procedurally via Blender Python (`bpy`/`bmesh`) with no third-party meshes, textures, or fonts.
- **Remaining release gate**: Requires explicit authorized maintainer rights sign-off to record reviewer/date, set `validation.rightsReview = true`, `assetLicense = "CC0-1.0"`, `assetLicenseFiles = ["model.glb"]`, and promote `status = "released"` before official FrilRegistry admission.

## Reproducing the checks

Results, environment and open approvals are in the [0.1.0 release candidate record](../../../docs/releases/wedding-envelope-0.1.0.md). Validators are repository-only and are not installed by FrilAdd.

```sh
# Geometry, pivots, motion clearance, source dependencies
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \
  --python assets/wedding/wedding-envelope/validate_blender.py

# FrilAdd lifecycle against a test-only fixture
npm install --prefix .work/tools friladd@0.2.3 three@0.186.1
python3 scripts/qualify_candidate.py assets/wedding/wedding-envelope \
  --friladd .work/tools/node_modules/.bin/friladd --keep .work/qualification

# Browser rendering of the installed copy
THREE_ROOT=.work/tools/node_modules/three node assets/wedding/wedding-envelope/validate_threejs.mjs \
  .work/qualification/consumer/public/frilassets/wedding/wedding-envelope/model.glb .work/qualification/render
```
