import { Suspense, lazy } from "react";
import { Link } from "./components/Link";
import { useUrl } from "./lib/router";
import { AssetPage } from "./pages/AssetPage";
import { CatalogPage } from "./pages/CatalogPage";

const AdminPage = lazy(() => import("./pages/AdminPage"));

function Page({ url }: { url: string }) {
  const { pathname, searchParams } = new URL(url, location.origin);
  if (pathname === "/") return <CatalogPage params={searchParams} />;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return (
      <Suspense>
        <AdminPage id={pathname.slice("/admin/".length)} />
      </Suspense>
    );
  }
  const id = /^\/assets\/([^/]+\/[^/]+)$/.exec(pathname)?.[1];
  if (id) return <AssetPage key={url} id={id} version={searchParams.get("version")} />;
  return <NotFound />;
}

function NotFound() {
  return (
    <div className="py-24 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link href="/" className="mt-3 inline-block underline">
        Browse all assets
      </Link>
    </div>
  );
}

export function App() {
  const url = useUrl();
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <header className="flex h-16 items-center">
        <Link href="/" className="text-xl font-bold tracking-tight">
          <span className="text-[var(--fril)]">Fril</span>
          <span className="text-[var(--assets)]">Assets</span>
        </Link>
      </header>
      <main className="pb-16">
        <Page url={url} />
      </main>
    </div>
  );
}
