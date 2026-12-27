# Proposal: official admission for hosted registries

**Status:** proposal for FrilRegistry maintainers. Nothing in FrilRegistry or FrilAdd was changed, and FrilAssets does not depend on this.

## Problem

FrilRegistry identifies an official provider version by a Git commit and a registry digest. A FrilAssets snapshot has a digest but no commit, so it cannot be admitted today. Users can still pass the snapshot address with `--registry`.

## Proposed evidence

| Today | For a hosted snapshot |
| --- | --- |
| Git commit | Snapshot address that contains the registry's own SHA-256 |
| Registry digest | The same SHA-256, checked against the downloaded bytes |
| Reviewed repository | Fixed HTTPS origin, reviewed once per provider |
| Files at that commit | Every file's SHA-256 and size, already required by Registry v2 |

An admission review would then:

1. Download the snapshot and compare its SHA-256 with the address.
2. Run `friladd registry verify --registry <address>`.
3. Check the license evidence of each new or changed item.
4. Record the address, digest, reviewer and date in a pull request.

Each new snapshot needs its own review. `/registry.json` changes with every release and must never be admitted.

## Open questions

- **Availability:** Git keeps old commits, but a provider can go offline or revoke a file. FrilRegistry should decide whether this only blocks installs or also removes the provider.
- **Origin changes:** a new domain should need a new review.
- **Who decides:** the change needs approval from FrilRegistry maintainers, and probably a reviewed schema change there.

Until then, the Git-backed path in [#16](https://github.com/FrilLab/frilassets/issues/16) remains the way to become an official provider.
