import { Lock, Plus, ShieldCheck, Upload } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { formatBytes } from "@/client/lib/utils";
import {
  ASSET_TYPES,
  CATEGORIES_BY_TYPE,
  CREATION_METHODS,
  type AssetType,
  type CreationMethod,
  type FileRole,
} from "@/shared/taxonomy";
import type { AssetDetail, AssetSummary, CatalogResponse, StorageStats } from "@/shared/types";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Select } from "../components/ui/select";

export function AdminPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem("frilassets_admin_jwt") ?? "");
  const [session, setSession] = useState<{ email: string; environment: string } | null>(null);
  const [storage, setStorage] = useState<StorageStats | null>(null);
  const [assets, setAssets] = useState<AssetSummary[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<AssetDetail | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Draft creation state
  const [newId, setNewId] = useState("image/");
  const [newType, setNewType] = useState<AssetType>("image");
  const [newCategory, setNewCategory] = useState("backgrounds");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newMethod, setNewMethod] = useState<CreationMethod>("ai-generated");
  const [newPrompt, setNewPrompt] = useState("");

  // Upload state
  const [uploadRole, setUploadRole] = useState<FileRole>("runtime");
  const [uploadPath, setUploadPath] = useState("image.png");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [nextVersion, setNextVersion] = useState("");

  const authHeaders = useCallback(
    (extra?: HeadersInit): HeadersInit => ({
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    }),
    [token]
  );

  const loadWorkspace = useCallback(async () => {
    setErrorMsg(null);
    const res = await fetch("/api/admin/session", { headers: authHeaders() });
    if (!res.ok) {
      setSession(null);
      const err = (await res.json().catch(() => ({ error: "Unauthorized" }))) as { error?: string };
      setErrorMsg(err.error ?? `Authentication failed (${res.status})`);
      return;
    }
    const data = (await res.json()) as {
      email: string;
      environment: string;
      storage: StorageStats;
    };
    setSession({ email: data.email, environment: data.environment });
    setStorage(data.storage);

    const listRes = await fetch("/api/admin/assets?pageSize=48", { headers: authHeaders() });
    if (listRes.ok) {
      const listData = (await listRes.json()) as CatalogResponse;
      setAssets(listData.assets);
    }
  }, [authHeaders]);

  useEffect(() => {
    if (token) {
      loadWorkspace().catch(() => undefined);
    }
  }, [token, loadWorkspace]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    sessionStorage.setItem("frilassets_admin_jwt", token.trim());
    await loadWorkspace();
  };

  const selectAdminAsset = async (id: string) => {
    setErrorMsg(null);
    const res = await fetch(`/api/admin/assets/${id}`, { headers: authHeaders() });
    if (!res.ok) {
      setErrorMsg(`Unable to load ${id}`);
      return;
    }
    const data = (await res.json()) as { asset: AssetDetail };
    setSelectedAsset(data.asset);
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/admin/assets", {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        id: newId,
        type: newType,
        category: newCategory,
        name: newName,
        description: newDesc,
        creationMethods: [newMethod],
        generation: newPrompt.trim() ? { prompt: newPrompt.trim() } : undefined,
        creationResources: {
          publicPrompt: Boolean(newPrompt.trim()),
          publicFiles: [],
          reviewed: false,
        },
      }),
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Failed to create draft");
      return;
    }
    setStatusMsg(`Created draft ${data.asset?.id}`);
    setNewName("");
    setNewDesc("");
    setNewPrompt("");
    await loadWorkspace();
    if (data.asset) setSelectedAsset(data.asset);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !uploadFile) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const form = new FormData();
    form.append("file", uploadFile);
    form.append("path", uploadPath);
    form.append("role", uploadRole);

    const res = await fetch(`/api/admin/assets/${selectedAsset.id}/files`, {
      method: "POST",
      headers: authHeaders(),
      body: form,
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Upload failed");
      return;
    }
    setStatusMsg(`Uploaded ${uploadPath} (${uploadRole}) to private staging`);
    setUploadFile(null);
    if (data.asset) setSelectedAsset(data.asset);
    await loadWorkspace();
  };

  const toggleValidation = async (field: "visualReview" | "technicalReview" | "rightsReview") => {
    if (!selectedAsset) return;
    const nextVal = !(selectedAsset.validation?.[field] === true);
    const res = await fetch(`/api/admin/assets/${selectedAsset.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        validation: {
          ...selectedAsset.validation,
          [field]: nextVal,
        },
      }),
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Update failed");
      return;
    }
    if (data.asset) setSelectedAsset(data.asset);
  };

  const setLicense = async (license: string | null) => {
    if (!selectedAsset) return;
    const res = await fetch(`/api/admin/assets/${selectedAsset.id}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ assetLicense: license }),
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Failed to update license");
      return;
    }
    if (data.asset) setSelectedAsset(data.asset);
    await loadWorkspace();
  };

  const handlePublish = async () => {
    if (!selectedAsset) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch(`/api/admin/assets/${selectedAsset.id}/publish`, {
      method: "POST",
      headers: authHeaders(),
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Publish failed");
      return;
    }
    setStatusMsg(`Published ${selectedAsset.id} v${selectedAsset.version}`);
    if (data.asset) setSelectedAsset(data.asset);
    await loadWorkspace();
  };

  const handleStartDraftVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !nextVersion.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch(`/api/admin/assets/${selectedAsset.id}/versions`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ version: nextVersion.trim() }),
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Failed to start new draft version");
      return;
    }
    setStatusMsg(`Started draft v${nextVersion.trim()} for ${selectedAsset.id}`);
    setNextVersion("");
    if (data.asset) setSelectedAsset(data.asset);
    await loadWorkspace();
  };

  const handleRevoke = async () => {
    if (!selectedAsset) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch(`/api/admin/assets/${selectedAsset.id}/revoke`, {
      method: "POST",
      headers: authHeaders(),
    });
    const data = (await res.json()) as { asset?: AssetDetail; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? "Revoke failed");
      return;
    }
    setStatusMsg(`Revoked ${selectedAsset.id}`);
    if (data.asset) setSelectedAsset(data.asset);
    await loadWorkspace();
  };

  if (!session) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#1186CE]">
            <Lock className="h-5 w-5" />
            <h1 className="text-lg font-bold text-slate-900">Private Maintainer Console</h1>
          </div>
          <p className="text-sm text-slate-600">
            Protected by Cloudflare Access RS256 JWT verification. Public requests to admin or private draft storage are rejected.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignIn} className="space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              Access JWT Assertion
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste signed RS256 JWT…"
                className="mt-1 font-mono"
              />
            </label>
            {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}
            <Button type="submit" className="w-full">
              Verify &amp; Enter Admin
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Admin Staging &amp; Release Console</h1>
          <p className="text-xs text-slate-600">
            Signed in as <span className="font-medium text-slate-900">{session.email}</span> · Environment:{" "}
            <span className="font-mono">{session.environment}</span>
          </p>
        </div>
        {storage && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
            <span className="font-medium text-slate-800">
              Storage Guardrail: {formatBytes(storage.totalBytes)} / {formatBytes(storage.maxStorageBytes)}
            </span>
            <span className="ml-2 text-slate-500">
              ({storage.objectCount} objects · Private {formatBytes(storage.privateBytes)} · Public{" "}
              {formatBytes(storage.publicBytes)})
            </span>
          </div>
        )}
      </div>

      {statusMsg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{statusMsg}</div>}
      {errorMsg && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorMsg}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Plus className="h-4 w-4 text-[#1186CE]" />
                Register Draft Asset
              </h2>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateDraft} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={newType}
                    onChange={(e) => {
                      const t = e.target.value as AssetType;
                      setNewType(t);
                      setNewCategory(CATEGORIES_BY_TYPE[t][0]);
                      setNewId(`${t}/`);
                    }}
                  >
                    {ASSET_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                  <Select value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
                    {CATEGORIES_BY_TYPE[newType].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>
                <Input
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                  placeholder="image/example-slug"
                  required
                />
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Asset display name"
                  required
                />
                <Input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Concise asset description"
                  required
                />
                <Select
                  value={newMethod}
                  onChange={(e) => setNewMethod(e.target.value as CreationMethod)}
                >
                  {CREATION_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
                <Input
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Original prompt (optional)"
                />
                <Button type="submit" className="w-full">
                  Create Draft in D1
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-semibold">Staged &amp; Released Assets ({assets.length})</h2>
            </CardHeader>
            <CardContent className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
              {assets.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectAdminAsset(item.id)}
                  className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:bg-slate-50 cursor-pointer"
                >
                  <div>
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="font-mono text-xs text-slate-500">{item.id}</p>
                  </div>
                  <Badge variant={item.status === "released" ? "success" : "warning"}>{item.status}</Badge>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          {selectedAsset ? (
            <Card>
              <CardHeader className="border-b border-slate-100 pb-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs text-slate-500">{selectedAsset.id}</p>
                    <h2 className="text-lg font-bold text-slate-900">{selectedAsset.name}</h2>
                  </div>
                  <Badge variant={selectedAsset.status === "released" ? "success" : "warning"}>
                    {selectedAsset.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-5 pt-4">
                {selectedAsset.status !== "draft" && (
                  <form
                    onSubmit={handleStartDraftVersion}
                    className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span>
                      Version <strong>v{selectedAsset.version}</strong> is immutable ({selectedAsset.status}). Start a new draft version to upload replacement files.
                    </span>
                    <div className="flex items-center gap-2">
                      <Input
                        value={nextVersion}
                        onChange={(e) => setNextVersion(e.target.value)}
                        placeholder="0.2.0"
                        className="h-8 w-24 font-mono"
                        required
                      />
                      <Button type="submit" size="sm" variant="accent">
                        New Draft
                      </Button>
                    </div>
                  </form>
                )}

                <form onSubmit={handleUpload} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Upload className="h-4 w-4 text-[#1186CE]" />
                    Upload Validated File to Private Staging
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Select
                      value={uploadRole}
                      onChange={(e) => setUploadRole(e.target.value as FileRole)}
                      disabled={selectedAsset.status !== "draft"}
                    >
                      <option value="runtime">runtime</option>
                      <option value="preview">preview</option>
                      <option value="creation_resource">creation_resource</option>
                      <option value="source">source</option>
                    </Select>
                    <Input
                      value={uploadPath}
                      onChange={(e) => setUploadPath(e.target.value)}
                      placeholder="image.png"
                      disabled={selectedAsset.status !== "draft"}
                      required
                    />
                    <Input
                      type="file"
                      onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                      disabled={selectedAsset.status !== "draft"}
                      required
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={selectedAsset.status !== "draft"}>
                    Upload &amp; Verify Header/SHA-256
                  </Button>
                </form>

                <div className="space-y-2 rounded-lg border border-slate-200 p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <ShieldCheck className="h-4 w-4 text-[#1186CE]" />
                    Review &amp; Publication Gate
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedAsset.validation.visualReview ? "default" : "outline"}
                      onClick={() => toggleValidation("visualReview")}
                    >
                      Visual Review: {selectedAsset.validation.visualReview ? "Approved" : "Pending"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        selectedAsset.validation.technicalReview || selectedAsset.validation.glbLoad
                          ? "default"
                          : "outline"
                      }
                      onClick={() => toggleValidation("technicalReview")}
                    >
                      Technical Review:{" "}
                      {selectedAsset.validation.technicalReview || selectedAsset.validation.glbLoad
                        ? "Approved"
                        : "Pending"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedAsset.validation.rightsReview ? "default" : "outline"}
                      onClick={() => toggleValidation("rightsReview")}
                    >
                      Rights Review: {selectedAsset.validation.rightsReview ? "Approved" : "Pending"}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <span className="text-xs text-slate-600">License:</span>
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedAsset.assetLicense === "CC0-1.0" ? "accent" : "outline"}
                      onClick={() => setLicense("CC0-1.0")}
                    >
                      CC0-1.0
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedAsset.assetLicense === null ? "default" : "outline"}
                      onClick={() => setLicense(null)}
                    >
                      Unassigned (null)
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Button type="button" onClick={handlePublish}>
                      Publish Immutable v{selectedAsset.version}
                    </Button>
                    <Button type="button" variant="destructive" onClick={handleRevoke}>
                      Revoke Public Release
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Select an asset on the left to inspect staged files, review gates, or publish.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
