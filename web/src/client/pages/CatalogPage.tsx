import { Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CREATION_METHODS } from "@/shared/taxonomy";
import type { CatalogResponse } from "@/shared/types";
import { AssetCard } from "../components/AssetCard";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";

interface CatalogPageProps {
  localDraftPreviewAvailable: boolean;
  useDevPreview: boolean;
  onToggleDevPreview: (enabled: boolean) => void;
  onSelectAsset: (assetId: string) => void;
}

export function CatalogPage({
  localDraftPreviewAvailable,
  useDevPreview,
  onToggleDevPreview,
  onSelectAsset,
}: CatalogPageProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [resourcesFilter, setResourcesFilter] = useState("");
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (typeFilter) params.set("type", typeFilter);
    if (categoryFilter) params.set("category", categoryFilter);
    if (methodFilter) params.set("creationMethod", methodFilter);
    if (resourcesFilter) params.set("hasResources", resourcesFilter);

    const endpoint = useDevPreview && localDraftPreviewAvailable ? "/api/dev-preview/assets" : "/api/assets";
    const qs = params.toString();

    fetch(`${endpoint}${qs ? `?${qs}` : ""}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Catalog request failed (${res.status})`);
        return (await res.json()) as CatalogResponse;
      })
      .then((data) => {
        setCatalog(data);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Unable to load catalog");
        setLoading(false);
      });

    return () => controller.abort();
  }, [query, typeFilter, categoryFilter, methodFilter, resourcesFilter, useDevPreview, localDraftPreviewAvailable]);

  const hasFilters = Boolean(query || typeFilter || categoryFilter || methodFilter || resourcesFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Asset Catalog</h1>
          <p className="mt-1 text-sm text-slate-600">
            Reusable 3D models, images, textures, and sprites with verified deliverables and transparent creation resources.
          </p>
        </div>

        {localDraftPreviewAvailable && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <span className="font-medium">
              {useDevPreview ? "Local Dev Draft Preview" : "Public Released View"}
            </span>
            <Button
              type="button"
              size="sm"
              variant={useDevPreview ? "accent" : "outline"}
              onClick={() => onToggleDevPreview(!useDevPreview)}
            >
              {useDevPreview ? "Switch to Public Only" : "Show Local Drafts"}
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, tag, material, use case…"
              className="pl-9"
              aria-label="Search assets"
            />
          </div>

          <Select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCategoryFilter("");
            }}
            aria-label="Filter by type"
          >
            <option value="">All types</option>
            {(catalog?.facets.types ?? ["model", "image", "texture", "sprite"]).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>

          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {(catalog?.facets.categories ?? []).map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          <Select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by creation method"
          >
            <option value="">All creation methods</option>
            {CREATION_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>

          <Select
            value={resourcesFilter}
            onChange={(e) => setResourcesFilter(e.target.value)}
            aria-label="Filter by creation resources"
          >
            <option value="">All resources</option>
            <option value="true">With creation resources</option>
            <option value="false">Files only</option>
          </Select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {loading
                ? "Loading catalog…"
                : `${catalog?.total ?? 0} asset${(catalog?.total ?? 0) === 1 ? "" : "s"}`}
            </span>
            {catalog?.mode === "local-dev-preview" && (
              <Badge variant="warning">Localhost draft preview active</Badge>
            )}
            {catalog?.mode === "public-released" && (
              <Badge variant="success">Public released catalog only</Badge>
            )}
          </div>
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setQuery("");
                setTypeFilter("");
                setCategoryFilter("");
                setMethodFilter("");
                setResourcesFilter("");
              }}
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      )}

      {!loading && catalog && catalog.assets.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="font-medium text-slate-900">
            {catalog.mode === "public-released" && !hasFilters
              ? "No assets have completed public rights review and release yet."
              : "No assets match the current filters."}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {localDraftPreviewAvailable && !useDevPreview
              ? "Use “Show Local Drafts” above to inspect staged local pilot and 3D assets during development."
              : "Adjust your search or filter selections."}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {catalog?.assets.map((asset) => (
          <AssetCard key={asset.id} asset={asset} onSelect={onSelectAsset} />
        ))}
      </div>
    </div>
  );
}
