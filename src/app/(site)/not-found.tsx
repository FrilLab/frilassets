import type { Metadata } from "next";
import { NotFoundView } from "@/components/layout/not-found-view";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return pageMetadata({ title: t.errors.notFound, description: t.errors.notFoundHint });
}

export default async function SiteNotFound() {
  const { t } = await getTranslations();
  return <NotFoundView t={t} />;
}
