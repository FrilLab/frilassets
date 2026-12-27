import type { Metadata } from "next";
import { AssetGrid } from "@/components/assets/asset-card";
import { CatalogControls } from "@/features/catalog/catalog-controls";
import { Pagination } from "@/features/catalog/pagination";
import { PAGE_SIZES, catalogHref, catalogSearch, isFiltered, parseCatalogQuery } from "@/features/catalog/query";
import { getCatalog } from "@/lib/data";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";

type Props = PageProps<"/assets">;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [{ t }, query] = [await getTranslations(), parseCatalogQuery(await searchParams)];
  return pageMetadata({
    title: t.catalog.title,
    description: t.catalog.description,
    // Search and filter combinations stay out of indexes. Plain pages stay in, so every asset can be found.
    path: isFiltered(query) || query.sort || query.pageSize ? undefined : catalogHref(query, { page: query.page }),
  });
}

export default async function CatalogPage({ searchParams }: Props) {
  const query = parseCatalogQuery(await searchParams);
  const [{ t }, catalog] = await Promise.all([getTranslations(), getCatalog(catalogSearch({ ...query, pageSize: query.pageSize ?? PAGE_SIZES[0] }))]);
  const { types, categories, collections, total, page } = catalog;
  const pages = Math.max(1, Math.ceil(total / catalog.pageSize));
  return (
    <CatalogControls query={query} facets={{ types, categories, collections, total }}>
      {catalog.assets.length > 0 ? (
        <>
          <h2 className="sr-only">{t.catalog.results}</h2>
          <AssetGrid assets={catalog.assets} t={t} eager={3} className="grid-cols-2 lg:grid-cols-3" />
        </>
      ) : (
        <div className="rounded-lg border px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">{types.length > 0 ? t.catalog.noMatches : t.home.empty}</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">{types.length > 0 ? t.catalog.noMatchesHint : t.home.emptyHint}</p>
        </div>
      )}
      <Pagination query={query} page={page} pages={pages} t={t} />
    </CatalogControls>
  );
}
