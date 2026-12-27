# Wedding Envelope 0.1.0 — release candidate

Issue: [#16](https://github.com/FrilLab/frilassets/issues/16). Checked 2026-12-28.

**Status: technically qualified, not released.** The [manifest](../../assets/wedding/wedding-envelope/manifest.json) is still `draft`, and the public registry is empty. On 2026-12-28 the maintainer chose CC0-1.0 for `model.glb` and `preview.webp`. Release still needs the open decisions below.

## Candidate

| Field | Value |
| --- | --- |
| Asset ID / FrilAdd ID | `wedding/wedding-envelope` / `wedding.wedding-envelope` |
| Version | `0.1.0` |
| Runtime payload | `model.glb` only |
| Install path | `public/frilassets/wedding/wedding-envelope/model.glb` |
| Size | 58,480 bytes |
| SHA-256 | `bab195344f4124c46e969f9f50463c222290364f9da556bb3f3a363f898e2496` |
| Format | glTF 2.0 binary, self-contained; no images or external URIs |
| Extensions | `KHR_materials_specular`, `KHR_materials_ior` (used, not required) |
| Geometry | 3 meshes, 2,134 triangles, 2 materials |
| Bounds | 0.2200 × 0.1790 × 0.0178 m |

Not installed: `generate.py`, `model.blend`, `preview.webp`, `notes.md`, `manifest.json` and both validators.

## Maintainer decisions

### Rights review

| Topic | Finding |
| --- | --- |
| Ownership | All package commits are by the maintainer account `mors119`. No other contributor is recorded. |
| Creation method | `generate.py` builds all geometry and materials in Blender 5.2.2. The manifest records AI assistance. |
| Third-party content | None found. The script imports only Blender and the Python standard library and loads no files. The GLB has no images. The `.blend` has no linked files, images or custom fonts. |
| Proposed license | CC0-1.0 for `model.glb` only. `generate.py` stays MIT. |

Questions only the maintainer can answer:

1. **Which AI tool helped write the generator, and do its terms allow a CC0 dedication of the output?** The package does not name the tool.
2. **Was the design based on any reference image, product or existing model?** None is recorded, but an absence of records is not proof.
3. **Is the missing sourcing record acceptable?** The search-first rule was already in place when this asset was added, and no search was recorded.
4. **Should CC0 also cover `model.blend` and `preview.webp`?** The proposed scope leaves them without an explicit asset license.
5. **Do you confirm the visual review?** The manifest says `visualReview: true` but names no reviewer or date.

### Known limitations to accept or fix first

- **The flap cannot close flat.** It is clear of the pocket from −130° to +90° and cuts into it from about +95°. Earlier notes said it did not clip; that was wrong and is corrected. The model suits opening and reveal scenes, not a sealed envelope. Fixing it needs new geometry and a new version.
- Card artwork appears mirrored on the back, because both faces share one material and UV layout.
- Envelope colors are tinted by the ivory vertex colors unless the consumer disables them.
- All four tracked `.blend` files, including this one, contain the author's home directory name. It is already in public history and is not in the GLB or install payload.

## Approval checklist

- [ ] Answer the five questions above and accept the limitations.
- [ ] Add the CC0 1.0 text and exact file scope as `assets/wedding/wedding-envelope/LICENSE`, and declare it as `files.license`. FrilRegistry requires a license file separate from the manifest, and the root `LICENSE` is MIT.
- [ ] In the manifest, set `status: "released"`, `assetLicense: "CC0-1.0"`, `assetLicenseFiles: ["model.glb"]` and `validation.rightsReview: true`. Record the reviewer, date, scope and evidence link in `provenance`.
- [ ] Run `python3 scripts/build_registry.py`, then the [validation commands](../../assets/wedding/wedding-envelope/notes.md#reproducing-the-checks). The qualification script then tests the package as released.
- [ ] Merge the reviewed PR to `main`.

These manifest edits were rehearsed in a disposable copy with a placeholder license file. Registry generation produced one item, only the envelope became public, and all 11 lifecycle checks passed.

## Evidence

Environment: macOS arm64, Blender 5.2.2 LTS, Node.js 26.15.1, Python 3.15.0, Chrome 159.0.8154.113, Three.js 0.186.1, FrilAdd 0.2.3. The npm FrilAdd tarball matches the SHA-256 of the GitHub release asset (`d076e13b…dcdf45cee`).

The FrilAdd run used a **test-only fixture**: a temporary copy with version `0.1.0-unapproved.fixture` and placeholder approval fields. It proves the mechanics, not the rights.

| Check | Result |
| --- | --- |
| Generator in an isolated directory | `model.glb` and `preview.webp` byte-identical to the tracked files; `model.blend` differs in bytes |
| Geometry | No open edges, degenerate faces or self-intersections; pivots match the manifest |
| Motion | Clear across the documented ranges, tested every 1° and 1 mm |
| Registry | Deterministic; hash and size computed from the file; draft omitted from public output |
| Discovery | `registry verify`, `list`, `search` and `info` pass, with JSON output |
| Dry run | Consumer directory stays empty |
| Managed install | Exact bytes and path; only the lock file and `.friladd/mutation.lock` added; repeat is a no-op |
| Lifecycle | Missing file restored; local edit detected and preserved; remove and reinstall pass |
| Safety | Existing file kept; path traversal, absolute path, wrong hash and wrong size each rejected |
| Browser consumer | Installed copy loads with `GLTFLoader` and no FrilAdd dependency; flap, card, recoloring and artwork work; no extra requests |

Measured cost on this machine:

| Step | Time | Peak memory |
| --- | ---: | ---: |
| Isolated regeneration with preview | 9.3 s | 341 MB |
| Blender validation | 1.8 s | 264 MB |
| FrilAdd lifecycle | 2.5 s | 42 MB |
| Browser check (Node process; Chrome not measured) | 3.3 s | 257 MB |

Tools use 48 MB and qualification output 0.7 MB under the ignored `.work/` directory. The FrilAdd download is 10.6 MB.

### Not verified

- Installing this asset from an HTTPS registry. No released registry exists yet. Separately, the GLB at commit `cd516c26a54d29494dc985e63a546a557eb36665` was downloaded over HTTPS without redirects and matched the digest above, and FrilAdd verified the current empty registry over HTTPS.
- Hardware GPU rendering, mobile devices, Safari and Firefox.
- Windows and Linux consumers.
- Use inside FrilStudio or FrilRemotion. An earlier FrilCraft run is recorded in the asset notes and was not repeated.

## FrilRegistry admission handoff

Submit only after the approved release is on `main`, through the [submission form](https://github.com/FrilLab/frilregistry/issues/new?template=registry-submission.yml).

| Form field | Value |
| --- | --- |
| Operation / tier | `register` / `official` |
| Provider ID | `frilassets` |
| Repository | `https://github.com/FrilLab/frilassets` |
| Revision | **Pending:** full SHA of the merged release commit |
| Manifest path | `registry.json` |
| Manifest SHA-256 | **Pending:** hash of `registry.json` at that commit |
| License path | **Pending:** `assets/wedding/wedding-envelope/LICENSE` |
| Registry URL | `https://raw.githubusercontent.com/FrilLab/frilassets/<commit>/registry.json` |
| Provenance | The rights review above and the asset manifest |

After the merge, get the values and test the real URL in an empty directory:

```sh
commit=<merged release commit>
url="https://raw.githubusercontent.com/FrilLab/frilassets/$commit/registry.json"
curl -fsS "$url" | shasum -a 256
npx --yes friladd@0.2.4 add wedding.wedding-envelope --registry "$url" --managed
npx --yes friladd@0.2.4 status --check
```

Admission then needs a maintainer approval comment on the exact FrilRegistry PR, passing CI, a manual merge and a manual deployment.

Deferred to that phase: provider activation, live directory search, installation as `frilassets/wedding.wedding-envelope`, and the asset part of [FrilLab/friladd#33](https://github.com/FrilLab/friladd/issues/33) and [#43](https://github.com/FrilLab/friladd/issues/43).
