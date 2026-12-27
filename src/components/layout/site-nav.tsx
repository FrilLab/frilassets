"use client";

import { Menu, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMessages } from "@/lib/i18n/client";
import { LanguageSelect } from "./language-select";

export function SiteNav() {
  const { t } = useMessages();
  const pathname = usePathname();
  const links = [
    ["/assets", t.nav.browse],
    ["/collections", t.nav.collections],
    ["/about", t.nav.about],
  ];
  const current = (href: string) => (pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "true" : undefined);
  // These two pages have their own, larger search field.
  const hasOwnSearch = pathname === "/" || pathname === "/assets";
  return (
    <>
      <nav aria-label={t.site.menu} className="hidden gap-1 text-sm md:flex">
        {links.map(([href, name]) => (
          <Link key={href} href={href} prefetch={false} aria-current={current(href)} className="rounded-md px-3 py-2.5 hover:bg-muted aria-[current]:font-semibold">
            {name}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        {!hasOwnSearch && (
          <>
            <form role="search" action="/assets" className="relative hidden md:block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" name="q" maxLength={100} placeholder={t.search.submit} aria-label={t.search.label} className="w-56 pl-9" />
            </form>
            <Button asChild variant="ghost" size="icon" className="md:hidden">
              <Link href="/assets" prefetch={false} aria-label={t.search.label}>
                <Search />
              </Link>
            </Button>
          </>
        )}
        <div className="ml-2 hidden md:block">
          <LanguageSelect />
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-3 md:hidden" aria-label={t.site.menu}>
              <Menu />
            </Button>
          </DialogTrigger>
          <DialogContent side="right" title={t.site.menu} closeLabel={t.site.close}>
            <nav className="grid p-2">
              {links.map(([href, name]) => (
                <DialogClose asChild key={href}>
                  <Link href={href} prefetch={false} aria-current={current(href)} className="rounded-md px-3 py-3 hover:bg-muted aria-[current]:font-semibold">
                    {name}
                  </Link>
                </DialogClose>
              ))}
            </nav>
            <div className="border-t p-5">
              <LanguageSelect />
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}
