# Changelog

## Unreleased

<!-- Record user-facing changes and migration or security notes here. -->

- Rebuilt the web platform: search, asset pages, private drafts, reviewed releases, immutable registry snapshots, and backup and restore. It is not deployed.
- Made the website the centre of the repository. It moved from `web/` to the root and now uses Next.js. New: a home page, collections, an about page, category filter, sorting, a choice of 12, 24 or 48 assets per page, related assets, and Korean and Japanese. The catalog moved from `/` to `/assets`. Run `npm ci` in the root and delete an old `web/` directory.
- Prepared the Wedding Envelope 0.1.0 release candidate. It remains a draft pending rights approval. See the [release record](docs/releases/wedding-envelope-0.1.0.md).
- Corrected the Wedding Envelope motion limits: the flap opens freely but cannot close flat against the pocket.
- Added `scripts/qualify_candidate.py` to test a model package through the FrilAdd install lifecycle.
- Tests and instructions now use FrilAdd 0.2.4. Restoring files from the hosted registry needs `--trust-source` or a global registration.
- Chose licenses for all 21 packages: CC0-1.0, except CC-BY-4.0 with credit to FrilLab for the Fril Signature Seal. Nothing is released yet.
- Collections can gather assets by tags and other metadata with `match`. Added Backgrounds & Surfaces, Botanical, and Editorial & Print.
- Added approved small files in `public/samples/`.
- Rewrote the about page, moved the language menu to the header, and added the FrilAssets logo and icon.
