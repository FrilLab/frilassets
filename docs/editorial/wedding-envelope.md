# Editorial source: building the Wedding Envelope

Source material for a future FrilLab article. **Do not publish yet.** The asset is unreleased, and its license and images await [maintainer approval](../releases/wedding-envelope-0.1.0.md).

## The story

A paper envelope looks simple, but a useful 3D version has to move. This one is built by a Python script in Blender as three separate parts: a hollow pocket, a hinged flap and a letter that slides out. The result is a 58 KB file with no image textures.

## Verified facts

| Fact | Value |
| --- | --- |
| File | One self-contained GLB, 58,480 bytes |
| Geometry | 2,134 triangles: body 1,424, flap 330, letter 380 |
| Real-world size | Body 220 × 110 × 5.6 mm; letter 205 × 95 × 0.8 mm |
| Materials | Two: one for the envelope, one for the letter |
| Source | A 979-line Blender Python script and an editable `.blend` |
| Reproducibility | Re-running the script in Blender 5.2.2 on macOS arm64 gave a byte-identical GLB |

## Production decisions

- **Three parts in one file.** Each part has a stable name, so an app can move it directly without splitting the model.
- **The pivot is on the fold.** The flap's origin sits on the back upper edge, so changing one rotation value opens it.
- **The pocket is really hollow.** The paper walls are 0.7 mm thick, so the letter can slide in and out without passing through them.
- **Color without textures.** The cream exterior and darker liner are stored as vertex colors. This keeps the file small, but tints any color applied on top.
- **A blank letter.** No names or dates are baked in. The front takes any image the app supplies.

## Using it

Three.js, after placing the GLB in the project's public folder:

```js
const { scene: envelope } = await new GLTFLoader()
  .loadAsync("/frilassets/wedding/wedding-envelope/model.glb");
scene.add(envelope);

const flap = envelope.getObjectByName("Envelope_Flap");
const letter = envelope.getObjectByName("Letter_Card");
flap.rotation.x = THREE.MathUtils.degToRad(-60); // open further
letter.position.y += 0.05;                       // slide out 5 cm
```

For letter artwork, set `texture.flipY = false` and `texture.colorSpace = THREE.SRGBColorSpace`.

Good fits: invitation reveals, product pages and short animations. Do not print a FrilAdd install command until the provider is active and that command has been tested.

## What it cannot do

- It cannot be shown sealed. The rigid flap cuts into the pocket before it lies flat.
- Letter artwork also appears, mirrored, on the back of the card.
- It has no paper texture, wax seal or built-in animation.
- It has been tested in desktop Chrome with software rendering, not on phones or in other browsers.

The flap limit is worth telling. Earlier notes said the flap moved without clipping. Testing every degree of rotation showed that was only true for opening.

## Images

- `assets/wedding/wedding-envelope/preview.webp` (1600 × 1200): the Blender studio render. Not cleared yet; the rights review asks whether CC0 should cover it.
- Browser images at rest, opened, recolored and with test artwork: regenerate them with the [validation commands](../../assets/wedding/wedding-envelope/notes.md#reproducing-the-checks). They are not tracked.

## Credits and links

- AI assistance was used. Name the tool only after the maintainer confirms it.
- License: none granted for the model yet; CC0-1.0 is proposed for `model.glb`. The generator script is MIT.
- [Asset package](../../assets/wedding/wedding-envelope/), [technical notes](../../assets/wedding/wedding-envelope/notes.md), [release record](../releases/wedding-envelope-0.1.0.md) and [issue #16](https://github.com/FrilLab/frilassets/issues/16).
