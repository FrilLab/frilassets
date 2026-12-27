import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssetGrid } from "@/components/assets/asset-card";
import { getCatalog, getCollection } from "@/lib/data";
import { localizeCollection } from "@/lib/i18n";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import type { CollectionSummary } from "@/types/assets";

type Props = PageProps<"/collections/[id]">;

async function load({ params }: Props): Promise<CollectionSummary> {
  const collection = await getCollection((await params).id);
  if (!collection) notFound();
  return collection;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const [{ t }, stored] = await Promise.all([getTranslations(), load(props)]);
  const collection = localizeCollection(t, stored);
  return pageMetadata({
    title: collection.name,
    description: collection.description || t.collections.description,
    path: `/collections/${collection.id}`,
  });
}

export default async function CollectionPage(props: Props) {
  const stored = await load(props);
  const [{ t }, catalog] = await Promise.all([getTranslations(), getCatalog(`collection=${stored.id}&pageSize=12`)]);
  const collection = localizeCollection(t, stored);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{collection.name}</h1>
      <p className="mt-2 mb-6 max-w-2xl text-muted-foreground">{collection.description}</p>
      <h2 className="sr-only">{t.nav.browse}</h2>
      <AssetGrid assets={catalog.assets} t={t} eager={4} />
      {catalog.total > catalog.assets.length && (
        <Link href={`/assets?collection=${collection.id}`} prefetch={false} className="mt-8 inline-block underline underline-offset-4">
          {t.collections.viewAll}
        </Link>
      )}
    </>
  );
}
