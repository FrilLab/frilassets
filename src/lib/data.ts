import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { cache } from "react";
import type { AssetDetail, AssetSummary, CatalogPage, CollectionSummary } from "@/types/assets";
import { isAssetId } from "./assets/taxonomy";
import { publicCache } from "./platform/cache";
import { publicCollections, publicDetail, queryCatalog, relatedAssets } from "./platform/catalog";
import { ORIGIN_HEADER } from "./platform/worker";

/** Pages read published data through these functions only. None of them can reach a draft. */

const CACHE_SECONDS = 60;

const context = () => getCloudflareContext({ async: true });

/** Public address of this site. The Worker sets the header; `next dev` has only the host. */
export const siteOrigin = cache(async () => {
  const list = await headers();
  return list.get(ORIGIN_HEADER) ?? `http://${list.get("Host") ?? "localhost:3000"}`;
});

export const isIndexable = async () => (await context()).env.ENVIRONMENT === "production";

/** Same short lifetime as the public API, so traffic does not turn into database reads. Empty results are not kept. */
async function cached<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
  const store = publicCache();
  const url = `${await siteOrigin()}/_data/${key}`;
  const known = await store?.match(url);
  if (known) return known.json();
  const value = await load();
  if (store && value !== null) {
    const { ctx } = await context();
    ctx.waitUntil(store.put(url, Response.json(value, { headers: { "Cache-Control": `public, max-age=${CACHE_SECONDS}` } })));
  }
  return value;
}

export const getCatalog = cache(async (query: string): Promise<CatalogPage> => {
  const { env } = await context();
  return (await cached(`catalog?${query}`, () => queryCatalog(env, new URLSearchParams(query)))) as CatalogPage;
});

export const getAsset = cache(async (id: string, version: string | null): Promise<AssetDetail | null> => {
  if (!isAssetId(id)) return null;
  const { env } = await context();
  return cached(`asset/${id}?version=${encodeURIComponent(version ?? "")}`, () => publicDetail(env, id, version));
});

export const getRelatedAssets = cache(async (id: string): Promise<AssetSummary[]> => {
  const { env } = await context();
  return (await cached(`related/${id}`, () => relatedAssets(env, id))) ?? [];
});

export const getCollections = cache(async (): Promise<CollectionSummary[]> => {
  const { env } = await context();
  return (await cached("collections", () => publicCollections(env))) ?? [];
});

export const getCollection = cache(async (id: string): Promise<CollectionSummary | null> => {
  if (!/^[a-z0-9-]{1,64}$/.test(id)) return null;
  const { env } = await context();
  return cached(`collections/${id}`, async () => (await publicCollections(env, id))[0] ?? null);
});
