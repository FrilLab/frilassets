# Platform verification record

What was checked on 2026-12-28 for the [hosted asset platform](hosted-asset-platform.md), and what was not. Repeat it with the commands in [`web/README.md`](../web/README.md).

## Implemented and verified locally

Checks used the real Workers runtime with local D1 and R2 storage, HTTPS with a temporary certificate, and Chrome.

| Area | Evidence |
| --- | --- |
| Import | All 21 packages, 25,406,063 bytes. Every file was downloaded again and matched, and every manifest field round-tripped. Nothing became public |
| Access control | Every admin route refuses missing tokens. Wrong signature, algorithm, key, expiry, audience, issuer and email are refused, as are cross-site changes and local keys outside local development |
| Uploads | Wrong bytes, checksums, paths, types and sizes are refused and leave nothing stored. Simultaneous uploads stay within the budget |
| Release | Approval is tied to one revision. Storage failure, interruption and four simultaneous releases expose nothing partial and lose nothing. Retiring one version cannot hide another that is released at the same moment |
| Privacy | Private files, unapproved prompts and sourcing notes do not appear in pages, API responses, manifests or the public bucket |
| Compatibility | `scripts/build_registry.py` rebuilt identical Registry v2 items from the published packages |
| FrilAdd 0.2.3 | Verify, search, info, JSON output, dry run, managed install, change detection, conflict protection, exact restore from an old snapshot, and update |
| Recovery | A backup restored into an empty environment gave the same registry, published files and asset list |
| Search | 5,000 generated assets: indexed lookups, with an average under 150 ms enforced by a test |
| Website | Search, back button, 3D view, viewer failure, 360 px width, light and dark themes. No browser errors |

FrilAdd was built from unmodified v0.2.3 source with one extra build feature, because the released program trusts only public certificates.

### Wedding Envelope pilot

The platform refused to publish the envelope as imported: its manifest names no license and does not say how it was made. That is the correct result.

The rest of the pilot used test values and a note reading "TEST ONLY" in temporary storage, which was then deleted. It proves the workflow. **It does not approve the asset or clear its rights.** The installed GLB matched the repository file exactly.

A separate review of the envelope found that its flap cannot close flat without cutting into the pocket. That review is in [PR #34](https://github.com/FrilLab/frilassets/pull/34), which was closed without merging. Mention the limitation if the envelope is released.

## Implemented, not verified on hosted infrastructure

- Sign-in through a real Cloudflare Access application
- D1, R2, cache and CPU limits on Cloudflare
- Installing with the released FrilAdd program from a public address
- Remote backup and restore, which use the same commands with `--remote`

## Blocked

- **By infrastructure approval:** creating Cloudflare resources, a domain and the first deployment.
- **By maintainer decisions:** all 21 packages are drafts. Each needs a rights review, and any release needs explicit approval.

## Deferred

- Audio, materials, environments, effects and asset packs
- Splitting the registry, needed before 800 published assets
- Official FrilRegistry admission
- The 78 planned raster assets

## What the review of the first prototype changed

| Problem found | Now |
| --- | --- |
| Starting a new draft took the released version offline | Releases are separate, unchangeable records |
| A missing license was reported as CC0 | A release without a license is refused |
| `/registry.json` changed in place | Immutable snapshots, named by their hash |
| Reviews were switches without a reviewer or date | Approval records who, when, why and which revision |
| Simultaneous uploads could pass the storage limit | Storage is reserved in one SQL statement |
| Changes without an `Origin` header skipped the cross-site check | They are refused unless they carry their own credential |
| The admin page stored a pasted token in every environment | Hosted environments use Cloudflare Access only |
| SVG assets could not be published (12 of 21 packages) | Supported, with strict content checks |
| The catalog loaded whole tables for each visitor | Indexed queries, pages and a one-minute cache |
| Unknown addresses returned 200, and pages had no content for search engines | Real 404s, readable HTML, metadata and a sitemap |

Problems found while testing the new version, also fixed: a database export that could not be restored, two D1 limits that local storage does not enforce, and washed-out lighting in the 3D view.

## Design and accessibility

Checked by automated tests on the catalog, asset and editor pages: every control has a name, each page has one main heading, and nothing scrolls sideways at 360 px. Checked by reading the code and screenshots: visible keyboard focus, text contrast, reduced motion, and color never used as the only signal. The 3D view rotates with Shift and the arrow keys, and its still image stays available if 3D fails.

Not done: testing with a screen reader or with real users.
