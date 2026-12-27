# Hosted asset platform

FrilAssets is a public website for finding, previewing and downloading reusable digital assets. It works on its own. FrilAdd users can also install the same files from an immutable Registry v2 snapshot.

**Status:** implemented and tested locally. Nothing is deployed. Cloudflare resources, domains and the first real release need maintainer approval. See the [verification record](platform-verification.md) and the [operations guide](platform-operations.md).

## Boundaries

FrilAssets owns asset authoring, metadata, provenance, licensing, search, previews, storage, versions, downloads and its own FrilAdd manifests. It does not install packages, resolve dependencies between providers, list other providers, or provide app, animation or video tools. It needs no other FrilLab product at runtime.

## Architecture

One Cloudflare Worker serves everything. `worker.ts` sends each request to one of two parts:

- **Platform** (`src/lib/platform/`): the API, asset files, registry, sitemap and robots file.
- **Pages** (`src/app/`): a Next.js App Router app, built for Workers with [OpenNext](https://opennext.js.org/cloudflare).

| Path | Responsibility |
| --- | --- |
| `src/lib/platform/handler.ts` | Routes |
| `catalog.ts` | Public search, asset pages, collections |
| `drafts.ts` | Private drafts, uploads, release blockers |
| `publish.ts` | Releases, retiring, revoking, registry snapshots |
| `storage.ts`, `validation.ts` | Stored objects and budget, checks on uploaded bytes |
| `auth.ts`, `worker.ts` | Maintainer sign-in, page security policy |
| `src/lib/data.ts` | The only way pages read data. It has no access to drafts |
| `src/lib/assets/` | Types, formats, Asset Manifest v1, Registry v2 |

### Why the API is not made of Next.js routes

The platform code already had its own tests for 50 MB streamed uploads, range requests, authentication and immutable releases. A [custom Worker](https://opennext.js.org/cloudflare/howtos/custom-worker) lets it run unchanged in front of Next.js, in the same deployment. It also avoids a second Worker and the extra Cloudflare resources that Next.js caching would need.

`next dev` cannot run a custom Worker. Files named `route.dev.ts` connect the same platform code there, and the production build leaves them out.

### Storage

| Part | Responsibility |
| --- | --- |
| D1 | Metadata, versions, reviews, search index, release state, activity log |
| Private R2 bucket | Drafts and originals |
| Public R2 bucket | Approved files, release manifests, registry snapshots |
| Git | Code, schema, tools, and the original packages until cutover |
| `public/` | The favicon and, once approved, small samples. Never uploads |

Neither bucket has a public address. The Worker is the only way in, so a draft can never be reached through a storage URL.

### Data rules

- `assets` is the editable working copy. `asset_versions` holds releases, whose content never changes. `catalog` lists what is public.
- A version is a draft until it has a row in `asset_versions`. No status field can make it public.
- `manifest.json` and `registry.json` are generated. Nobody edits them.
- Files are stored once per bucket under their SHA-256. New versions, snapshots and duplicate files therefore use no extra space.
- A collection gathers published assets by its `match` terms: any tag, theme, use case or capability. Assets can also be added by hand.
- Tables only refer to earlier tables. A D1 export cannot be restored otherwise.

### Types and formats

A type is supported only when the server can check it, the site can preview it and FrilAdd can install it.

| Type | Formats | Registry v2 kind |
| --- | --- | --- |
| Model | GLB | `asset` |
| Image | PNG, JPEG, WebP, SVG | `image` |
| Icon | SVG | `image` |
| Sprite | PNG | `image` |
| Texture | PNG, JPEG, WebP | `texture` |

Materials, environments, effects and audio stay in the taxonomy, but the platform refuses them until they have a validator and a preview. Asset packs with `members` are also refused.

## From draft to release

1. **Create** a draft from a form or a package folder, and upload files. The server measures the stored bytes: format, size, SHA-256, dimensions, transparency, GLB structure and missing companion files. SVG files with scripts, external links or other active content are refused.
2. **Complete** the details. The editor lists what is missing: a runtime file, a preview under 500 KB, a license, a notice for any license other than CC0, how the asset was made and where it came from.
3. **Approve** the visual, technical and rights reviews, and write down the evidence. The approval applies only to the exact revision on screen.
4. **Publish.** The Worker copies approved files to the public bucket, where R2 checks each hash. It then writes the release manifest and a registry snapshot. One database transaction makes everything visible.

If any step fails, nothing becomes public, and publishing again continues safely. If two releases finish together, the second one rebuilds its registry snapshot so neither is lost.

Private files, unapproved prompts, sourcing notes and local paths are left out of public manifests.

### After release

- **New version:** starts from the previous files. The public version stays online until the new one is published.
- **Retire:** removes a version from the catalog and new snapshots. Its files stay available, so existing installs can still be restored.
- **Revoke:** also stops its downloads, permanently. Older snapshots still list it, but installing it fails. Browsers and caches may keep a copy for up to one day.

## Addresses

| Address | Content | Cache |
| --- | --- | --- |
| `/`, `/about` | Home and about | Data for 1 minute, HTML never |
| `/assets` | Catalog. Search, filters, order, page size and page number are in the address | Same |
| `/assets/<type>/<slug>` | Asset page | Same |
| `/collections`, `/collections/<id>` | Collections | Same |
| `/api/assets`, `/api/assets/<type>/<slug>` | The same data as JSON | 1 minute |
| `/files/<type>/<slug>/<version>/<path>` | Published files, with range requests | 1 day |
| `/registry/<sha256>/registry.json` | Immutable registry snapshot | 1 year |
| `/registry.json` | Redirect to the newest snapshot | 1 minute |
| `/sitemap.xml`, `/robots.txt` | Search engine files. Only production allows indexing | 1 hour |
| `/admin`, `/api/admin/*` | Maintainer area | Never |

## Security

- Cloudflare Access protects the maintainer area. The Worker also verifies the token's signature, issuer, audience, expiry and email on every admin request, so reaching the Worker directly does not help.
- Changes need a same-origin request or an explicit `Authorization` header, which blocks cross-site requests.
- The local test key works only when `ENVIRONMENT` is `local-dev`.
- Pages use a strict content security policy with a new nonce for every response, which is why their HTML is not cached. Files are served with a sandbox policy, and source code is always a plain-text download. Uploaded scripts are never run.
- Uploads are limited to 50 MB per file and 64 files per version. Details are limited to 64 KB, which keeps every row restorable.
- A single SQL statement reserves storage before each write, so simultaneous uploads cannot exceed the budget.

## Search

Each published asset adds its words and tags to an indexed table. Search matches the start of every word. FTS5 was not used because a D1 export cannot include virtual tables, and backups matter more here. Results are paged. The catalog sends 12 assets at a time, and visitors can choose 24 or 48. The API returns 24 by default and never more than 48.

## Languages

English is the default. Korean and Japanese are chosen in the header and stored in a cookie, so addresses, IDs and file names never change. Missing translations fall back to English. Collection names are translated. Asset names and descriptions are shown as written. Search engines see English.

## FrilAdd

Every release creates a snapshot named after its own SHA-256. The command on an asset page uses the short address, which leads to the newest snapshot. `--managed` records the exact snapshot and version in the project. The page of an older version shows the full address of the snapshot that contains it.

```bash
npx friladd add wedding.wedding-envelope --managed --registry https://<host>/registry.json
```

Since FrilAdd 0.2.4, restoring missing files from a custom HTTPS registry needs approval, because a lock file could have been changed by someone else. Use 0.2.4 or newer: versions 0.2.1 to 0.2.3 skip this check.

```bash
npx friladd restore --trust-source https://<host>/registry/<sha256>/registry.json
```

Registry v2 allows 1,000 items and 1 MiB per snapshot. A typical entry takes about 0.7 KB, so the item limit comes first. Publishing stops with an error at either limit and never drops entries. **Before 800 published assets**, split the registry by asset type, with one address per type. Item IDs and install paths stay the same.

FrilRegistry's official admission process pins a Git commit, which hosted snapshots do not have. The [admission proposal](hosted-registry-admission.md) describes a possible change. Custom registry addresses work without it.

## Migration

Git packages stay authoritative until a documented cutover. Nothing is deleted and history is not rewritten.

1. List packages and files with `npm run import -- --dry-run`.
2. Import into an isolated environment. The tool uploads drafts, downloads every file again and compares bytes, roles and metadata.
3. Fix differences and repeat. Packages keep their IDs, versions and rights status. Import never approves anything.
4. Run the backup and restore drill.
5. After hosted verification, the maintainer records the cutover date for each asset. From then on D1 is authoritative for it, and its Git package becomes a read-only original.

The 78 planned raster assets are a production backlog. They are not registered, generated or imported by this work.

## Roadmap

| Issue | Remaining work |
| --- | --- |
| [#17](https://github.com/FrilLab/frilassets/issues/17) | Provision preview and production after approval |
| [#18](https://github.com/FrilLab/frilassets/issues/18) | None locally |
| [#19](https://github.com/FrilLab/frilassets/issues/19) | Verify a real Cloudflare Access application |
| [#20](https://github.com/FrilLab/frilassets/issues/20) | Hosted check |
| [#21](https://github.com/FrilLab/frilassets/issues/21) | Hosted check |
| [#22](https://github.com/FrilLab/frilassets/issues/22) | Install with stock FrilAdd from a public HTTPS address |
| [#23](https://github.com/FrilLab/frilassets/issues/23) | Hosted import, rights decisions, cutover |
| [#24](https://github.com/FrilLab/frilassets/issues/24) | Alerts and rate limiting in the Cloudflare account |
| [#16](https://github.com/FrilLab/frilassets/issues/16) | Independent: the first Git-backed asset release |
