import { ArrowRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AssetGrid } from "@/components/assets/asset-card";
import { CollectionList } from "@/components/assets/collection-list";
import { JsonLd } from "@/components/json-ld";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCatalog, getCollections, siteOrigin } from "@/lib/data";
import { getTranslations } from "@/lib/i18n/server";
import { SITE_NAME, pageMetadata } from "@/lib/metadata";

const LATEST = 8;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return pageMetadata({ title: t.site.title, description: t.site.description, path: "/" });
}

export default async function HomePage() {
  const [{ t, locale }, catalog, collections, origin] = await Promise.all([getTranslations(), getCatalog(`pageSize=${LATEST}`), getCollections(), siteOrigin()]);
  const latest = catalog.assets;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: SITE_NAME,
          url: `${origin}/`,
          description: t.site.description,
          potentialAction: { "@type": "SearchAction", target: `${origin}/assets?q={query}`, "query-input": "required name=query" },
        }}
      />
      <section className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="max-w-xl">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t.home.heading}</h1>
          <p className="mt-3 text-lg text-muted-foreground">{t.home.intro}</p>
        </div>
        <form role="search" action="/assets" className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
          <div className="relative min-w-0 flex-1 md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" name="q" maxLength={100} placeholder={t.search.placeholder} aria-label={t.search.label} className="pl-9" />
          </div>
          {/* An empty search opens the whole catalog, so one button serves both. */}
          <Button type="submit">{t.home.browse}</Button>
        </form>
      </section>

      {latest.length === 0 ? (
        <section className="mt-10 rounded-lg border px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">{t.home.empty}</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">{t.home.emptyHint}</p>
        </section>
      ) : (
        <section className="mt-10">
          <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1">
            <h2 className="text-lg font-semibold">{t.home.latest}</h2>
            {catalog.types.length > 1 && (
              <nav aria-label={t.catalog.type} className="order-last -mx-2 flex w-full flex-wrap text-sm sm:order-none sm:w-auto">
                {catalog.types.map(({ value }) => (
                  <Link key={value} href={`/assets?type=${value}`} prefetch={false} className="rounded-md px-2 py-2.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                    {t.types[value]}
                  </Link>
                ))}
              </nav>
            )}
            {catalog.total > latest.length && (
              <Link href="/assets" prefetch={false} className="ml-auto inline-flex min-h-11 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline">
                {t.home.all} <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
          <AssetGrid assets={latest} t={t} eager={4} />
        </section>
      )}

      {collections.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-4 text-lg font-semibold">{t.collections.title}</h2>
          <CollectionList collections={collections} t={t} locale={locale} headingLevel="h3" />
        </section>
      )}
    </>
  );
}
