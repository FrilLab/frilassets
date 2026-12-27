import type { ReactNode } from "react";
import { SiteShell } from "@/components/layout/site-shell";
import { getTranslations } from "@/lib/i18n/server";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { t } = await getTranslations();
  return <SiteShell t={t}>{children}</SiteShell>;
}
