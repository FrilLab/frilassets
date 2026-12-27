import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CatalogPage as Catalog } from "@/shared/types";
import { AssetCard } from "../components/AssetCard";
import { Link } from "../components/Link";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { api, initialData } from "../lib/api";
import { navigate } from "../lib/router";
import { cn, label } from "../lib/utils";

const SEARCH_DELAY_MS = 250;

export function CatalogPage({ params }: { params: URLSearchParams }) {
  const query = params.toString();
  const [catalog, setCatalog] = useState<Catalog | undefined>(() => initialData(`/${query && `?${query}`}`).catalog);
  const [loaded, setLoaded] = useState(catalog ? query : null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState(params.get("q") ?? "");
  const written = useRef(params.get("q") ?? "");

  /** URL with some filters changed. Changing any filter returns to the first page. */
  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams(query);
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const search = next.toString();
    return search ? `/?${search}` : "/";
  };
  const hrefRef = useRef(href);
  useEffect(() => {
    hrefRef.current = href;
  });

  useEffect(() => {
    document.title = "FrilAssets · Free reusable digital assets";
  }, []);

  useEffect(() => {
    if (loaded === query) return;
    const controller = new AbortController();
    api<Catalog>(`/api/assets?${query}`, { signal: controller.signal })
      .then((result) => {
        setCatalog(result);
        setLoaded(query);
        setError("");
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [query, loaded, attempt]);

  // Follow back and forward, without overwriting what is being typed.
  const urlText = params.get("q") ?? "";
  useEffect(() => {
    if (urlText !== written.current) {
      written.current = urlText;
      setText(urlText);
    }
  }, [urlText]);
  useEffect(() => {
    if (text.trim() === written.current) return;
    const timer = setTimeout(() => {
      written.current = text.trim();
      navigate(hrefRef.current({ q: text.trim() }), { replace: true });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const type = params.get("type") ?? "";
  const tag = params.get("tag");
  const isFiltered = ["q", "type", "tag", "category", "collection"].some((key) => params.get(key));
  const pages = catalog ? Math.max(1, Math.ceil(catalog.total / catalog.pageSize)) : 1;
  const chip = (active: boolean) =>
    cn("inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm", active ? "border-text bg-text text-bg" : "hover:bg-surface");

  return (
    <>
      <h1 className="sr-only">Free reusable digital assets</h1>
      <search className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <Input
          type="search"
          value={text}
          maxLength={100}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search 3D models, images, textures and icons"
          aria-label="Search assets"
          className="h-13 rounded-xl pl-12 text-base sm:text-base"
        />
      </search>

      {catalog && (catalog.types.length > 1 || catalog.collections.length > 0 || tag) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {catalog.types.length > 1 &&
            [{ value: "", count: 0 }, ...catalog.types].map(({ value }) => (
              <Link key={value} href={href({ type: value })} className={chip(type === value)} aria-current={type === value ? "true" : undefined}>
                {value ? label(value) : "All"}
              </Link>
            ))}
          {tag && (
            <Link href={href({ tag: "" })} className={chip(true)} aria-label={`Remove tag ${tag}`}>
              {tag} <X className="size-3.5" aria-hidden />
            </Link>
          )}
          {catalog.collections.length > 0 && (
            <Select aria-label="Collection" value={params.get("collection") ?? ""} onChange={(event) => navigate(href({ collection: event.target.value }))}>
              <option value="">All collections</option>
              {catalog.collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}

      <p className="sr-only" role="status">
        {catalog && loaded === query ? `${catalog.total} assets found` : ""}
      </p>
      {error && (
        <div role="alert" className="mt-8 flex items-center gap-4">
          <p>{error}</p>
          <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        </div>
      )}
      {catalog && !error && catalog.assets.length === 0 && (
        <div className="py-24 text-center">
          <p className="text-lg font-medium">{isFiltered ? "No matching assets" : "No assets published yet"}</p>
          {isFiltered && (
            <Link href="/" onClick={() => setText("")} className="mt-2 inline-block underline">
              Show all assets
            </Link>
          )}
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4" aria-busy={loaded !== query}>
        {catalog?.assets.map((asset, index) => <AssetCard key={asset.id} asset={asset} eager={index < 4} />)}
      </div>
      {catalog && pages > 1 && (
        <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-4 text-sm">
          {catalog.page > 1 && (
            <Button asChild variant="outline">
              <Link href={href({ page: catalog.page > 2 ? String(catalog.page - 1) : "" })}>Previous</Link>
            </Button>
          )}
          <span>
            Page {catalog.page} of {pages}
          </span>
          {catalog.page < pages && (
            <Button asChild variant="outline">
              <Link href={href({ page: String(catalog.page + 1) })}>Next</Link>
            </Button>
          )}
        </nav>
      )}
    </>
  );
}
