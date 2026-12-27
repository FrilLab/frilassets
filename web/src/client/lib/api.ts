import type { AssetDetail, CatalogPage } from "@/shared/types";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error("Could not connect. Check your connection and try again.");
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (response.ok && body) return body;
  throw new Error(body?.error ?? "Something went wrong. Try again.");
}

/** Data the Worker placed in the page, valid only for the URL that was first opened. */
const embedded = document.getElementById("page-data")?.textContent;
const pageData = embedded ? (JSON.parse(embedded) as { catalog?: CatalogPage; asset?: AssetDetail }) : {};
const pageUrl = location.pathname + location.search;

export const initialData = (url: string) => (url === pageUrl ? pageData : {});
