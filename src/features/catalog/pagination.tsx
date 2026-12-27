import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { format, type Messages } from "@/lib/i18n";
import { catalogHref, pageNumbers, type CatalogQuery } from "./query";

export function Pagination({ query, page, pages, t }: { query: CatalogQuery; page: number; pages: number; t: Messages }) {
  if (pages <= 1 && page <= 1) return null;
  const href = (number: number) => catalogHref(query, { page: String(number) });
  return (
    <nav aria-label={t.catalog.pages} className="mt-12 flex items-center justify-center gap-1 text-sm">
      {page > 1 && (
        <Button asChild variant="outline" size="sm">
          <Link href={href(Math.min(page - 1, pages))} prefetch={false} rel="prev">
            <ChevronLeft aria-hidden /> {t.catalog.previous}
          </Link>
        </Button>
      )}
      <span className="px-3 sm:hidden">{format(t.catalog.page, { page, pages })}</span>
      <span className="hidden items-center gap-1 px-2 sm:flex">
        {pageNumbers(page, pages).map((number, index) =>
          number === null ? (
            <span key={`gap-${index}`} className="px-2 text-muted-foreground">
              …
            </span>
          ) : (
            <Button key={number} asChild variant={number === page ? "default" : "ghost"} size="sm" className="min-w-10">
              <Link href={href(number)} prefetch={false} aria-current={number === page ? "page" : undefined}>
                {number}
              </Link>
            </Button>
          )
        )}
      </span>
      {page < pages && (
        <Button asChild variant="outline" size="sm">
          <Link href={href(page + 1)} prefetch={false} rel="next">
            {t.catalog.next} <ChevronRight aria-hidden />
          </Link>
        </Button>
      )}
    </nav>
  );
}
