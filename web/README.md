# FrilAssets Web Platform

Public asset catalog and private maintainer console built with React, Vite, TypeScript, Tailwind CSS, shadcn/ui-style primitives, Cloudflare Workers Static Assets, D1, and R2.

## Local development

1. Install dependencies:
   ```bash
   cd web
   npm install
   ```
2. Build client assets and Worker bundle:
   ```bash
   npm run build
   ```
3. Seed local Wrangler D1 and R2 bindings from repository packages (keeps draft assets in `PRIVATE_BUCKET` and excludes them from public endpoints):
   ```bash
   node scripts/seed-local.mjs
   ```
4. Start local Cloudflare Worker + Static Assets server:
   ```bash
   npx wrangler dev
   ```
   - `GET /api/assets` and `GET /registry.json` expose **released** assets only.
   - On `localhost` / `127.0.0.1` when `ENVIRONMENT=local-dev` and `ENABLE_LOCAL_DRAFT_PREVIEW=true`, the UI provides an isolated **Local Dev Draft Preview** toggle (`/api/dev-preview/*`). Outside localhost or `local-dev`, `/api/dev-preview/*` returns `403`.
   - Admin endpoints (`/api/admin/*`, `/api/files/private/*`) always require RS256 JWT verification (`Cf-Access-Jwt-Assertion` or `Authorization: Bearer <jwt>`).

## Verification commands

```bash
cd web
npm run typecheck
npm run lint
npm run build
npm test
```

## Production & deployment status

- `wrangler.jsonc` defines separate `local-dev`, `preview`, and `production` bindings with an `8589934592` byte (8 GB) aggregate storage guardrail.
- Production Cloudflare D1 databases, R2 buckets, Cloudflare Access policies, and DNS records are **not** provisioned yet.
