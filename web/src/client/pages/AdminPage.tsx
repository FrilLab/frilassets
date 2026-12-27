import { FolderUp, Plus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CATEGORIES_BY_TYPE, SUPPORTED_TYPES, type SupportedType } from "@/shared/taxonomy";
import type { AdminAsset, AdminAssetSummary, Session } from "@/shared/types";
import { AssetEditor } from "../components/AssetEditor";
import { Field } from "../components/Field";
import { Link } from "../components/Link";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";
import { importFolder, send } from "../lib/admin";
import { api } from "../lib/api";
import { navigate } from "../lib/router";
import { formatBytes, label } from "../lib/utils";

const isLocal = location.hostname === "localhost" || location.hostname === "127.0.0.1";

/** Local development has no Cloudflare Access, so the test token is stored where Access would put it. */
function LocalSignIn({ onDone }: { onDone: () => void }) {
  const [token, setToken] = useState("");
  return (
    <form
      className="flex w-full max-w-md gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        document.cookie = `CF_Authorization=${token.trim()}; path=/; SameSite=Strict`;
        onDone();
      }}
    >
      <Input type="password" required value={token} onChange={(event) => setToken(event.target.value)} placeholder="Token from npm run dev:token" aria-label="Local admin token" />
      <Button type="submit">Sign in</Button>
    </form>
  );
}

function NewAsset() {
  const [type, setType] = useState<SupportedType>("image");
  const [status, setStatus] = useState("");
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name"));
    const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) return setStatus("Use at least one Latin letter or number in the name.");
    try {
      const { preview } = await send("POST", "assets", { id: `${type}/${slug}`, type, version: "0.1.0", ...Object.fromEntries(form) });
      navigate(`/admin/${preview.id}`);
    } catch (error) {
      setStatus((error as Error).message);
    }
  };
  const importPackage = async (files: File[]) => {
    try {
      navigate(`/admin/${await importFolder(files, setStatus)}`);
    } catch (error) {
      setStatus((error as Error).message);
    }
  };
  return (
    <details className="rounded-lg border">
      <summary className="flex h-12 list-none items-center gap-2 px-4 font-medium">
        <Plus className="size-4" aria-hidden /> New asset
      </summary>
      <form onSubmit={(event) => void create(event)} className="grid gap-4 border-t p-4 sm:grid-cols-2">
        <Field label="Name">
          <Input name="name" required maxLength={120} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Type">
            <Select value={type} onChange={(event) => setType(event.target.value as SupportedType)}>
              {SUPPORTED_TYPES.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category">
            <Select name="category" key={type}>
              {CATEGORIES_BY_TYPE[type].map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description" className="sm:col-span-2">
          <Input name="description" required maxLength={1024} />
        </Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit">Create draft</Button>
          <Button asChild variant="outline">
            <label className="cursor-pointer has-focus-visible:outline-2">
              <FolderUp /> Import package folder
              <input
                type="file"
                className="sr-only"
                ref={(input) => input?.setAttribute("webkitdirectory", "")}
                onChange={(event) => void importPackage([...(event.target.files ?? [])])}
              />
            </label>
          </Button>
          <p role="status" className="text-sm">
            {status}
          </p>
        </div>
      </form>
    </details>
  );
}

function AssetList({ session }: { session: Session }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<{ assets: AdminAssetSummary[]; total: number }>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ assets: AdminAssetSummary[]; total: number }>(`/api/admin/assets?q=${encodeURIComponent(query)}&page=${page}`, { signal: controller.signal })
        .then((result) => {
          setList(result);
          setError("");
        })
        .catch((cause: Error) => {
          if (!controller.signal.aborted) setError(cause.message);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, page]);
  const { privateBytes, publicBytes, maxBytes } = session.storage;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">Assets</h1>
        <p className="text-sm text-muted">
          {formatBytes(privateBytes + publicBytes)} of {formatBytes(maxBytes)} used
        </p>
      </div>
      <NewAsset />
      <Input
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
        placeholder="Search assets"
        aria-label="Search assets"
      />
      {error && <p role="alert">{error}</p>}
      {list?.total === 0 && <p className="py-10 text-center text-muted">{query ? "No matching assets" : "No assets yet"}</p>}
      {list && list.total > 0 && (
        <ul className="divide-y rounded-lg border">
          {list.assets.map((asset) => (
            <li key={asset.id}>
              <Link href={`/admin/${asset.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-surface">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{asset.name}</span>
                  <span className="block truncate text-sm text-muted">{asset.id}</span>
                </span>
                <span className="text-right text-sm">
                  {label(asset.status)} {asset.version}
                  {asset.publishedVersion && asset.publishedVersion !== asset.version && (
                    <span className="block text-muted">{asset.publishedVersion} is public</span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list && list.total > 50 && (
        <div className="flex justify-center gap-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button variant="outline" disabled={page * 50 >= list.total} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

function EditPage({ id }: { id: string }) {
  const [asset, setAsset] = useState<AdminAsset>();
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<AdminAsset>(`/api/admin/assets/${id}`).then(setAsset, (cause: Error) => setError(cause.message));
  }, [id]);
  useEffect(load, [load]);
  if (asset) return <AssetEditor key={asset.manifest.version} asset={asset} onChange={setAsset} onReload={load} />;
  return <p role="alert">{error}</p>;
}

export default function AdminPage({ id }: { id: string }) {
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api<Session>("/api/admin/session").then(
      (result) => {
        setSession(result);
        setError("");
      },
      (cause: Error) => setError(cause.message)
    );
  }, []);
  // Reload on return to the list, so the storage figure is current.
  useEffect(load, [load, id]);
  useEffect(() => {
    document.title = "Admin · FrilAssets";
  }, []);
  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 py-24">
        <h1 className="text-xl font-semibold">Maintainer sign-in</h1>
        <p role="alert" className="text-muted">
          {error}
        </p>
        {isLocal ? <LocalSignIn onDone={load} /> : <Button onClick={() => location.reload()}>Sign in again</Button>}
      </div>
    );
  }
  if (!session) return null;
  return id ? <EditPage key={id} id={id} /> : <AssetList session={session} />;
}
