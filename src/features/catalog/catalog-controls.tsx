"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { format, formatCount, localizeCollection } from "@/lib/i18n";
import { useMessages } from "@/lib/i18n/client";
import { cn, label } from "@/lib/utils";
import type { CatalogPage } from "@/types/assets";
import { PAGE_SIZES, catalogHref, clearedQuery, isFiltered, type CatalogQuery } from "./query";

const SEARCH_DELAY_MS = 250;

interface Props {
  query: CatalogQuery;
  facets: Pick<CatalogPage, "types" | "categories" | "collections" | "total">;
  /** The results, rendered on the server. */
  children: ReactNode;
}

/** Types in a side column, search and the other filters above the results. Every change becomes an address change, and the server renders the matching page. */
export function CatalogControls({ query, facets, children }: Props) {
  const { t, locale } = useMessages();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [text, setText] = useState(query.q ?? "");
  const written = useRef(query.q ?? "");
  const input = useRef<HTMLInputElement>(null);
  // Keep what was typed before this component started to react.
  useEffect(() => setText(input.current?.value ?? ""), []);

  const apply = (changes: CatalogQuery) => startTransition(() => router.push(catalogHref(query, changes), { scroll: false }));
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
    // Follow back and forward, without overwriting what is being typed.
    if ((query.q ?? "") !== written.current) {
      written.current = query.q ?? "";
      setText(written.current);
    }
  }, [query]);
  useEffect(() => {
    if (text.trim() === written.current) return;
    const timer = setTimeout(() => {
      written.current = text.trim();
      startTransition(() => router.replace(catalogHref(latest.current, { q: written.current }), { scroll: false }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, router]);

  const { types, categories, collections, total } = facets;
  const termName = (term: string) => t.terms[term] ?? label(term);
  const select = (key: "type" | "category" | "collection" | "sort" | "pageSize", name: string, options: [string, string][], isLabelled = false) => (
    <NativeSelect
      aria-label={isLabelled ? undefined : name}
      className="w-full md:w-auto md:max-w-40 lg:max-w-52"
      value={query[key] ?? ""}
      onChange={(event) => apply({ [key]: event.target.value })}
    >
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </NativeSelect>
  );
  const options = {
    type: [["", t.catalog.allTypes], ...types.map(({ value }) => [value, t.types[value] ?? label(value)])] as [string, string][],
    category: [["", t.catalog.allCategories], ...categories.map(({ value }) => [value, termName(value)])] as [string, string][],
    collection: [["", t.catalog.allCollections], ...collections.map((entry) => localizeCollection(t, entry)).map(({ id, name }) => [id, name])] as [string, string][],
    sort: [["", t.catalog.newest], ["name", t.catalog.name]] as [string, string][],
    pageSize: PAGE_SIZES.map((size, index) => [index === 0 ? "" : size, format(t.catalog.perPage, { count: size })] as [string, string]),
  };
  // The choice matters only when the results do not fit on the smallest page.
  const hasPageSize = total > Number(PAGE_SIZES[0]);
  const active = [query.type, query.category, query.collection].filter(Boolean).length;
  const count = (
    <p role="status" className="text-sm text-muted-foreground">
      {formatCount(locale, t.catalog.count, total)}
    </p>
  );

  return (
    <div className="md:grid md:grid-cols-[9rem_minmax(0,1fr)] md:gap-8 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-10">
      <nav aria-label={t.catalog.type} className="hidden md:block">
        <div className="sticky top-6 -ml-3 grid gap-1">
          {options.type.map(([value, name]) => {
            const isActive = (query.type ?? "") === value;
            return (
              <Link
                key={value}
                href={catalogHref(query, { type: value })}
                prefetch={false}
                scroll={false}
                aria-current={isActive ? "true" : undefined}
                className={cn("flex min-h-10 items-center rounded-md px-3 text-sm hover:bg-muted", isActive && "bg-muted font-medium")}
              >
                {name}
              </Link>
            );
          })}
        </div>
      </nav>
      <div className="min-w-0">
        <h1 className="mb-5 text-2xl font-semibold tracking-tight">{t.catalog.title}</h1>
        <form
          role="search"
          action="/assets"
          className="relative"
          onSubmit={(event) => {
            event.preventDefault();
            written.current = text.trim();
            apply({ q: text.trim() });
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            ref={input}
            type="search"
            name="q"
            value={text}
            maxLength={100}
            onChange={(event) => setText(event.target.value)}
            placeholder={t.search.placeholder}
            aria-label={t.search.label}
            className="h-12 pl-12 md:text-base"
          />
        </form>

        <div className="mt-4 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
          {count}
          {query.tag && (
            <Button asChild variant="outline" size="sm">
              <Link href={catalogHref(query, { tag: "" })} prefetch={false} scroll={false} aria-label={format(t.catalog.removeTag, { tag: query.tag })}>
                {query.tag} <X aria-hidden />
              </Link>
            </Button>
          )}
          {isFiltered({ ...query, type: undefined }) && (
            <Link href={catalogHref(clearedQuery(query))} prefetch={false} scroll={false} className="text-sm underline underline-offset-4">
              {t.catalog.clear}
            </Link>
          )}
          <div className="ml-auto hidden flex-wrap gap-2 md:flex">
            {categories.length > 1 && select("category", t.catalog.category, options.category)}
            {collections.length > 0 && select("collection", t.catalog.collection, options.collection)}
            {select("sort", t.catalog.sort, options.sort)}
            {hasPageSize && select("pageSize", t.catalog.pageSize, options.pageSize)}
          </div>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="ml-auto md:hidden">
                <SlidersHorizontal aria-hidden /> {t.catalog.filters}
                {active > 0 && ` (${active})`}
              </Button>
            </DialogTrigger>
            <DialogContent side="bottom" title={t.catalog.filters} closeLabel={t.site.close}>
              <div className="grid gap-4 overflow-y-auto p-5">
                <Field label={t.catalog.type}>{select("type", t.catalog.type, options.type, true)}</Field>
                <Field label={t.catalog.category}>{select("category", t.catalog.category, options.category, true)}</Field>
                {collections.length > 0 && <Field label={t.catalog.collection}>{select("collection", t.catalog.collection, options.collection, true)}</Field>}
                <Field label={t.catalog.sort}>{select("sort", t.catalog.sort, options.sort, true)}</Field>
                {hasPageSize && <Field label={t.catalog.pageSize}>{select("pageSize", t.catalog.pageSize, options.pageSize, true)}</Field>}
                <DialogClose asChild>
                  <Button>
                    {t.catalog.showResults} ({total.toLocaleString(locale)})
                  </Button>
                </DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div aria-busy={isPending} className={cn("mt-4 transition-opacity", isPending && "opacity-60")}>
          {children}
        </div>
      </div>
    </div>
  );
}
