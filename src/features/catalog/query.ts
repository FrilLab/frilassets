/** The address is the only place that stores search and filter state, so reloads and shared links restore it. */
const KEYS = ["q", "type", "category", "collection", "tag", "sort", "pageSize", "page"] as const;
type Key = (typeof KEYS)[number];
export type CatalogQuery = Partial<Record<Key, string>>;

const MAX_LENGTH = 100;

/** Choices for assets per page. The first is the default and stays out of the address. Each fills whole rows. */
export const PAGE_SIZES = ["12", "24", "48"] as const;

export function parseCatalogQuery(params: Record<string, string | string[] | undefined>): CatalogQuery {
  const query: CatalogQuery = {};
  for (const key of KEYS) {
    const value = [params[key]].flat()[0]?.trim().slice(0, MAX_LENGTH);
    if (value) query[key] = value;
  }
  if (!/^[1-9]\d{0,3}$/.test(query.page ?? "") || query.page === "1") delete query.page;
  if (query.sort !== "name") delete query.sort;
  if (!(PAGE_SIZES as readonly string[]).slice(1).includes(query.pageSize ?? "")) delete query.pageSize;
  return query;
}

/** Fixed key order, so equal searches share one cache entry. */
export const catalogSearch = (query: CatalogQuery): string =>
  new URLSearchParams(KEYS.flatMap((key) => (query[key] ? [[key, query[key]]] : []))).toString();

/** Address with some filters changed. A change returns to the first page, and a new type drops the old category. */
export function catalogHref(query: CatalogQuery, changes: CatalogQuery = {}): string {
  const next: CatalogQuery = { ...query, page: undefined, ...changes };
  if ("type" in changes && changes.type !== query.type) next.category = changes.category;
  if (next.page === "1") delete next.page;
  const search = catalogSearch(next);
  return search ? `/assets?${search}` : "/assets";
}

/** The type is a place in the catalog, so clearing the filters stays in it. */
export const clearedQuery = ({ type, sort, pageSize }: CatalogQuery): CatalogQuery => ({ type, sort, pageSize });

export const isFiltered = ({ q, type, category, collection, tag }: CatalogQuery) => Boolean(q || type || category || collection || tag);

/** Page numbers to link: the first, the last and those around the current one. A gap is null. */
export function pageNumbers(page: number, pages: number): (number | null)[] {
  const near = [1, page - 1, page, page + 1, pages].filter((number) => number >= 1 && number <= pages);
  const shown = [...new Set(near)].sort((a, b) => a - b);
  return shown.flatMap((number, index) => {
    const skipped = index === 0 ? 0 : number - shown[index - 1] - 1;
    // One missing number takes no more room than a gap sign.
    return skipped === 0 ? [number] : [skipped === 1 ? number - 1 : null, number];
  });
}
