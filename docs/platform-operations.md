# Platform operations

For maintainers of the [hosted asset platform](hosted-asset-platform.md). Run commands from the repository root.

## First deployment

Every step below changes the Cloudflare account and **needs maintainer approval first**. Start with `preview`, then repeat with `production`.

1. Create one D1 database and two R2 buckets with the names in `wrangler.jsonc`. Do not turn on public access or `r2.dev` addresses for the buckets.
2. Replace the `UNPROVISIONED_...` database ID in `wrangler.jsonc`. The ID is not a secret.
3. Add a domain or subdomain to the Worker. Turn on "Always Use HTTPS". Production has no `workers.dev` address on purpose.
4. Create a Cloudflare Access application for `/admin*` and `/api/admin/*`, limited to maintainer emails. For preview, protect the whole site.
5. Set the three Access values:
   ```bash
   npx wrangler secret put CF_ACCESS_TEAM_DOMAIN --env preview   # team.cloudflareaccess.com
   npx wrangler secret put CF_ACCESS_AUD --env preview
   npx wrangler secret put ADMIN_EMAILS --env preview            # comma-separated
   ```
6. Create the tables, then deploy:
   ```bash
   npx wrangler d1 migrations apply DB --remote --env preview
   npm run build
   npx wrangler deploy --env preview
   ```
7. Add a rate limiting rule for `/api/*` and all pages, and enable billing and usage alerts.

### Check the deployment

- [ ] `/api/health` answers, and an unknown address returns 404.
- [ ] `/admin` asks for sign-in. `/api/admin/session` without a token is refused, including on any `workers.dev` address.
- [ ] An account outside `ADMIN_EMAILS` is refused.
- [ ] Neither bucket opens in a browser.
- [ ] Import finishes with every package `verified`, and `/api/assets` stays empty.
- [ ] After one approved release: the page, the download and the stock command `npx friladd@0.2.4 add ... --managed` work from a clean project.
- [ ] A backup restores into an empty environment.
- [ ] CPU time of pages in the Workers metrics stays inside the plan limit. See [cost](#cost).

To roll back the app, run `npx wrangler rollback --env <name>`. Data does not change.

## Cost

The design targets the free plans. Free allowances are shared by the whole account and are **not a spending cap**: R2 bills usage above them. Limits checked on 2026-12-28 at [Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [R2](https://developers.cloudflare.com/r2/pricing/).

| Resource | Free allowance | Use |
| --- | --- | --- |
| R2 storage | 10 GB-month | All current packages: 25.4 MB. Budgets: 8 GiB production, 1 GiB preview |
| R2 writes | 1 million a month | About one per new file |
| R2 reads | 10 million a month | One per uncached file download |
| Worker requests | 100,000 a day | Pages, API and files. App code is free static content |
| Worker CPU | 10 ms a request | **Main risk.** Next.js renders every page on request, and that was not measured on Cloudflare |
| Worker size | See below | 5.3 MB, 1.1 MB compressed |
| D1 rows read | 5 million a day | An uncached catalog view reads about twice the number of published assets |
| D1 storage | 500 MB a database | Far below |

The [OpenNext guide](https://opennext.js.org/cloudflare) gives a Worker size limit of 64 MiB, while the Cloudflare limits page still lists 3 MB compressed for the free plan. The app fits both.

If pages exceed the CPU limit in preview, choose between the paid Workers plan and caching page HTML. Both need a decision first.

On the free Workers and D1 plans, requests fail at the daily limit and are not billed. Above 10 GB, R2 costs $0.0185 per GB-month. Moving to a paid plan needs approval.

## Routine

| When | Task |
| --- | --- |
| Weekly | Check storage in `/admin` and usage in the Cloudflare dashboard |
| Before each batch of releases, and monthly | Make a backup and keep it on a private disk |
| Monthly | Run the cleanup |
| Every three months | Restore a backup into an empty local environment |

### Backup

A backup contains private originals. Never commit or share it. If someone publishes or replaces files during a backup, it stops with an error. Delete the directory and run it again. Get the token with `cloudflared access token --app=https://<host>`.

```bash
FRILASSETS_TOKEN=<token> npm run backup -- save <directory> --url https://<host> -- --remote --env production
```

### Restore

The tool checks every object first and refuses a database that already has tables.

```bash
npm run backup -- restore <directory> -- --remote --env <empty environment>
```

For a recent mistake in the database only, D1 Time Travel can return to any minute of the last 7 days on the free plan. Stored files do not change, so older rows still match them unless a cleanup ran since.

### Cleanup

Closes releases that were interrupted more than 15 minutes ago, and removes files that nothing has used for an hour. Repeat with `?cursor=<next>` until `next` is `null`.

```bash
curl -X POST -H "Authorization: Bearer $FRILASSETS_TOKEN" -H "Cf-Access-Token: $FRILASSETS_TOKEN" https://<host>/api/admin/reconcile
```

## Incidents

| Problem | Action |
| --- | --- |
| A released file must disappear | Revoke the version, then purge the Cloudflare cache for its `/files/` addresses |
| Suspicious admin activity | Remove the person from Access and `ADMIN_EMAILS`. Each asset's activity list shows who changed what |
| Uploads must stop | Set `MAX_STORAGE_BYTES` to `0` and deploy. The site stays online |
| The whole site must stop | Remove the domain from the Worker. Data stays |
| A release failed | Publish again. Finished steps are reused |
| A stored file is missing | Upload it again to the draft, or restore it from a backup |
