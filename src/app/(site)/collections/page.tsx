import type { Metadata } from "next";
import { CollectionList } from "@/components/assets/collection-list";
import { getCollections } from "@/lib/data";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return pageMetadata({ title: t.collections.title, description: t.collections.description, path: "/collections" });
}

export default async function CollectionsPage() {
  const [{ t, locale }, collections] = await Promise.all([getTranslations(), getCollections()]);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t.collections.title}</h1>
      <p className="mt-2 mb-6 text-muted-foreground">{t.collections.description}</p>
      {collections.length > 0 ? (
        <CollectionList collections={collections} t={t} locale={locale} headingLevel="h2" />
      ) : (
        <p className="rounded-lg border px-6 py-16 text-center">{t.collections.empty}</p>
      )}
    </>
  );
}
