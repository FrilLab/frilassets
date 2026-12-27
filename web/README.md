# FrilAssets web platform

The public catalog and the maintainer area, in one Cloudflare Worker with D1 and R2. Read the [architecture](../docs/hosted-asset-platform.md) for design decisions and the [operations guide](../docs/platform-operations.md) for deployment and recovery.

## Run it locally

Requires Node.js 22.18 or newer.

```bash
cd web
npm ci
npm run db:migrate:local
npm run dev:token      # prints a local admin token, valid for 12 hours
npm run dev            # http://localhost:8787
```

Open `/admin`, paste the token, and create or import an asset. The token only works in local development.

To load every repository package as a private draft, with the server running:

```bash
npm run import -- --dry-run                    # inventory only
FRILASSETS_TOKEN=<token> npm run import        # upload, then compare every byte and field
```

If you ran the earlier prototype, delete `web/.wrangler/state` first. Its database schema was replaced before any hosted environment existed.

## Check it

```bash
npm run typecheck
npm run lint
npm test               # Worker, D1 and R2 rules
npm run build && npm run test:e2e
```

`test:e2e` runs the built app over HTTPS in temporary storage. It imports every package, publishes test releases through the interface, browses them in Chrome, and restores a backup into an empty environment. Releases it makes are test data and approve nothing. Screenshots go to `.work/e2e/`.

FrilAdd trusts only public certificate authorities, so its part is skipped unless `FRILADD_BIN` names a build that also reads `SSL_CERT_FILE`. From a FrilAdd v0.2.3 source checkout:

```bash
cargo build --features reqwest/rustls-tls-native-roots
```

## Code map

| Path | Purpose |
| --- | --- |
| `src/shared/taxonomy.ts` | Types, categories, supported formats, safe names |
| `src/shared/manifest.ts` | Asset Manifest v1, release manifest, Registry v2 |
| `src/worker/drafts.ts` | Private drafts, uploads, release blockers |
| `src/worker/publish.ts` | Releases, retiring, revoking, registry snapshots |
| `src/worker/catalog.ts` | Public search and asset pages |
| `src/worker/storage.ts` | Stored objects, storage budget, cleanup |
| `src/worker/validation.ts` | Checks on uploaded bytes |
| `src/worker/pages.ts` | HTML with metadata, sitemap, robots |
| `src/client/` | React interface |
| `scripts/` | Import, backup, local token, end-to-end check |
