import { Layers, Shield } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "./components/ui/button";
import { AdminPage } from "./pages/AdminPage";
import { AssetDetailPage } from "./pages/AssetDetailPage";
import { CatalogPage } from "./pages/CatalogPage";

type RouteState =
  | { kind: "catalog" }
  | { kind: "asset"; assetId: string }
  | { kind: "admin" };

function parseRoute(pathname: string): RouteState {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return { kind: "admin" };
  }
  if (pathname.startsWith("/assets/")) {
    const rest = pathname.slice("/assets/".length).replace(/^\/+|\/+$/g, "");
    const parts = rest.split("/");
    if (parts.length === 2 && parts[0] && parts[1]) {
      return { kind: "asset", assetId: `${decodeURIComponent(parts[0])}/${decodeURIComponent(parts[1])}` };
    }
  }
  return { kind: "catalog" };
}

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRoute(window.location.pathname));
  const [localDraftPreviewAvailable, setLocalDraftPreviewAvailable] = useState(false);
  const [useDevPreview, setUseDevPreview] = useState(false);

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { localDraftPreviewAvailable?: boolean } | null) => {
        if (data?.localDraftPreviewAvailable) {
          setLocalDraftPreviewAvailable(true);
          setUseDevPreview(true);
        }
      })
      .catch(() => undefined);
  }, []);

  const navigate = (path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1186CE] text-white shadow-xs">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                Fril<span className="text-[#1186CE]">Assets</span>
              </span>
              <span className="ml-2 rounded-sm bg-[#FFCD49] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-950">
                Library
              </span>
            </div>
          </button>

          <nav className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={route.kind !== "admin" ? "default" : "ghost"}
              onClick={() => navigate("/")}
            >
              Catalog
            </Button>
            <Button
              type="button"
              size="sm"
              variant={route.kind === "admin" ? "default" : "outline"}
              onClick={() => navigate("/admin")}
            >
              <Shield className="h-3.5 w-3.5" />
              Admin
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {route.kind === "catalog" && (
          <CatalogPage
            localDraftPreviewAvailable={localDraftPreviewAvailable}
            useDevPreview={useDevPreview}
            onToggleDevPreview={setUseDevPreview}
            onSelectAsset={(id) => navigate(`/assets/${id}`)}
          />
        )}
        {route.kind === "asset" && (
          <AssetDetailPage
            assetId={route.assetId}
            localDraftPreviewAvailable={localDraftPreviewAvailable}
            useDevPreview={useDevPreview}
            onBack={() => navigate("/")}
          />
        )}
        {route.kind === "admin" && <AdminPage />}
      </main>
    </div>
  );
}
