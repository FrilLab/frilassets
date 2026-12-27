import type { Metadata } from "next";
import { NotFoundView } from "@/components/layout/not-found-view";
import { SiteShell } from "@/components/layout/site-shell";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslations();
  return pageMetadata({ title: t.errors.notFound, description: t.errors.notFoundHint });
}

export default async function NotFound() {
  const { t } = await getTranslations();
  return (
    <SiteShell t={t}>
      <NotFoundView t={t} />
    </SiteShell>
  );
}
