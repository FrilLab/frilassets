import Link from "next/link";
import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { SiteNav } from "./site-nav";
import { Wordmark } from "./wordmark";

/** Header and footer of every public page. */
export function SiteShell({ t, children }: { t: Messages; children: ReactNode }) {
  const footerLink = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";
  return (
    <div className="flex min-h-svh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-3">
        {t.site.skip}
      </a>
      <header className="border-b">
        <div className="shell flex h-16 items-center gap-6">
          <Link href="/" prefetch={false} aria-label="FrilAssets" className="rounded-md">
            <Wordmark />
          </Link>
          <SiteNav />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="shell flex-1 pt-8 pb-20 outline-none">
        {children}
      </main>
      <footer className="border-t">
        <div className="shell flex flex-wrap items-center gap-x-6 gap-y-2 py-5 text-sm text-muted-foreground">
          <Wordmark className="h-6" loading="lazy" />
          <Link href="/about#licenses" prefetch={false} className={footerLink}>
            {t.nav.license}
          </Link>
          <a href="https://github.com/FrilLab/frilassets" className={footerLink}>
            {t.nav.code}
          </a>
          <a href="https://frillab.com" className={footerLink}>
            FrilLab
          </a>
        </div>
      </footer>
    </div>
  );
}
