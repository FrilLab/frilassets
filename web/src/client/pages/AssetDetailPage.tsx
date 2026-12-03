import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileCode2,
  Grid3X3,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Suspense, lazy, useEffect, useState } from "react";
import { formatBytes } from "@/client/lib/utils";
import type { AssetDetail } from "@/shared/types";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader } from "../components/ui/card";

const GlbViewer = lazy(() =>
  import("../components/GlbViewer").then((mod) => ({ default: mod.GlbViewer }))
);

interface AssetDetailPageProps {
  assetId: string;
  localDraftPreviewAvailable: boolean;
  useDevPreview: boolean;
  onBack: () => void;
}

export function AssetDetailPage({
  assetId,
  localDraftPreviewAvailable,
  useDevPreview,
  onBack,
}: AssetDetailPageProps) {
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backdrop, setBackdrop] = useState<"checker" | "light" | "dark">("checker");
  const [tileMode, setTileMode] = useState(false);
  const [view3d, setView3d] = useState(true);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setTileMode(false);

    const prefix =
      useDevPreview && localDraftPreviewAvailable ? "/api/dev-preview/assets" : "/api/assets";

    fetch(`${prefix}/${assetId}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 404) {
          throw new Error("Asset not found or not yet released publicly.");
        }
        if (!res.ok) throw new Error(`Failed to load asset (${res.status})`);
        return (await res.json()) as { asset: AssetDetail };
      })
      .then((data) => {
        setAsset(data.asset);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load asset");
        setLoading(false);
      });

    return () => controller.abort();
  }, [assetId, useDevPreview, localDraftPreviewAvailable]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        Loading asset details…
      </div>
    );
  }

  if (error || !asset) {
    return (
      <div className="space-y-4">
        <Button type="button" variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to catalog
        </Button>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          {error ?? "Asset unavailable"}
        </div>
      </div>
    );
  }

  const glbFile = asset.runtimeFiles.find((f) => f.path.toLowerCase().endsWith(".glb"));
  const isTileable = asset.capabilities.includes("tileable");
  const backdropClass =
    backdrop === "dark"
      ? "bg-slate-900"
      : backdrop === "light"
        ? "bg-[#FAF8F4]"
        : "checkerboard-bg";

  const copyPrompt = async () => {
    if (!asset.generation?.prompt) return;
    await navigator.clipboard.writeText(asset.generation.prompt);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to catalog
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-500">{asset.id}</span>
          <Badge variant={asset.status === "released" ? "success" : "warning"}>
            {asset.status === "released" ? (
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="mr-1 h-3.5 w-3.5" />
            )}
            {asset.status}
          </Badge>
          <Badge variant="outline">v{asset.version}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Preview column */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">Preview</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {glbFile && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant={view3d ? "default" : "outline"}
                      onClick={() => setView3d(true)}
                    >
                      Interactive 3D
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={!view3d ? "default" : "outline"}
                      onClick={() => setView3d(false)}
                    >
                      Static Preview
                    </Button>
                  </>
                )}
                {!glbFile && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant={backdrop === "checker" ? "default" : "outline"}
                      onClick={() => setBackdrop("checker")}
                    >
                      Alpha Grid
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={backdrop === "light" ? "default" : "outline"}
                      onClick={() => setBackdrop("light")}
                    >
                      Light
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={backdrop === "dark" ? "default" : "outline"}
                      onClick={() => setBackdrop("dark")}
                    >
                      Dark
                    </Button>
                    {isTileable && (
                      <Button
                        type="button"
                        size="sm"
                        variant={tileMode ? "accent" : "outline"}
                        onClick={() => setTileMode((v) => !v)}
                      >
                        <Grid3X3 className="h-3.5 w-3.5" />
                        3×3 Tile
                      </Button>
                    )}
                  </>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {glbFile && view3d ? (
                <Suspense
                  fallback={
                    <div className="flex h-[400px] items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-600">
                      Loading 3D viewer…
                    </div>
                  }
                >
                  <GlbViewer glbUrl={glbFile.downloadUrl} assetName={asset.name} />
                </Suspense>
              ) : asset.previewUrl ? (
                tileMode ? (
                  <div
                    className="h-[420px] w-full rounded-xl border border-slate-200"
                    style={{
                      backgroundImage: `url(${asset.previewUrl})`,
                      backgroundRepeat: "repeat",
                      backgroundSize: "33.333% 33.333%",
                    }}
                    aria-label={`3x3 tiled repeat preview of ${asset.name}`}
                  />
                ) : (
                  <div
                    className={`flex h-[420px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 p-4 ${backdropClass}`}
                  >
                    <img
                      src={asset.previewUrl}
                      alt={asset.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )
              ) : (
                <div className="flex h-[320px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No preview available
                </div>
              )}
            </CardContent>
          </Card>

          {/* 1. Asset Files */}
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-slate-900">1. Asset Files</h2>
              <p className="text-xs text-slate-600">
                Runtime deliverables served directly from storage with verified byte size and SHA-256 integrity.
              </p>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 pt-2">
              {asset.runtimeFiles.map((file) => (
                <div key={file.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-mono text-sm font-medium text-slate-900">{file.path}</p>
                    <p className="text-xs text-slate-500">
                      {file.mimeType} · {formatBytes(file.sizeBytes)}
                      {file.width && file.height ? ` · ${file.width} × ${file.height} px` : ""}
                      {file.hasAlpha === true ? " · RGBA Alpha" : ""}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-400" title={file.sha256}>
                      SHA-256: {file.sha256}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="default">
                    <a href={`${file.downloadUrl}?download=1`} download={file.path.split("/").pop()}>
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* 2. Creation Resources (only when actually available!) */}
          {asset.hasCreationResources && (
            <Card className="border-amber-200/80">
              <CardHeader className="border-b border-amber-100 bg-amber-50/40 pb-3">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-amber-800" />
                  <h2 className="text-base font-semibold text-slate-900">2. Creation Resources</h2>
                </div>
                <p className="text-xs text-slate-600">
                  Authoring prompts, instructions, and source/generator scripts for local inspection. Scripts are never executed in the browser.
                </p>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                {asset.generation?.prompt && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Original Prompt
                      </span>
                      <Button type="button" size="sm" variant="outline" onClick={copyPrompt}>
                        {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedPrompt ? "Copied" : "Copy prompt"}
                      </Button>
                    </div>
                    <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800">
                      {asset.generation.prompt}
                    </pre>
                  </div>
                )}

                {asset.creationResources?.instructions && (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Creation Notes
                    </span>
                    <p className="text-sm text-slate-700">{asset.creationResources.instructions}</p>
                  </div>
                )}

                {asset.generation?.editingSteps && asset.generation.editingSteps.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Post-processing &amp; Editing Steps
                    </span>
                    <ul className="list-inside list-disc space-y-1 text-xs text-slate-700">
                      {asset.generation.editingSteps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {asset.creationResourceFiles.length > 0 && (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {asset.creationResourceFiles.map((file) => (
                      <div key={file.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-medium text-slate-900">{file.path}</p>
                          <p className="text-[11px] text-slate-500">
                            {file.mimeType} · {formatBytes(file.sizeBytes)} · SHA-256 {file.sha256.slice(0, 12)}…
                          </p>
                        </div>
                        <Button asChild size="sm" variant="outline">
                          <a href={`${file.downloadUrl}?download=1`} download={file.path.split("/").pop()}>
                            <Download className="h-3.5 w-3.5" />
                            Download resource
                          </a>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Metadata column */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader className="border-b border-slate-100 pb-4">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="default" className="capitalize">
                  {asset.type}
                </Badge>
                <Badge variant="outline">{asset.category}</Badge>
                {asset.creationMethods.map((m) => (
                  <Badge key={m} variant="accent">
                    {m}
                  </Badge>
                ))}
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{asset.name}</h1>
              <p className="text-sm text-slate-600">{asset.description}</p>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Format</dt>
                  <dd className="font-medium text-slate-900">{asset.primaryFormat ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Byte size</dt>
                  <dd className="font-medium text-slate-900">{formatBytes(asset.primarySizeBytes)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Dimensions / Geometry</dt>
                  <dd className="font-medium text-slate-900">{asset.dimensionsLabel ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Version</dt>
                  <dd className="font-mono font-medium text-slate-900">{asset.version}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Asset license</dt>
                  <dd className="font-medium text-slate-900">{asset.assetLicense ?? "Pending rights review"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Code license</dt>
                  <dd className="font-medium text-slate-900">{asset.codeLicense ?? "MIT"}</dd>
                </div>
                {asset.generation?.tool && (
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500">Generation tool</dt>
                    <dd className="font-medium text-slate-900">
                      {asset.generation.tool}
                      {asset.generation.model ? ` (${asset.generation.model})` : ""}
                    </dd>
                  </div>
                )}
              </dl>

              {asset.tags.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">Tags</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {asset.tags.map((tag) => (
                      <Badge key={tag} variant="secondary">
                        #{tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {(asset.themes.length > 0 || asset.useCases.length > 0 || asset.capabilities.length > 0) && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  {asset.themes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-medium text-slate-500">Themes:</span>
                      {asset.themes.map((t) => (
                        <Badge key={t} variant="outline">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {asset.useCases.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-medium text-slate-500">Use cases:</span>
                      {asset.useCases.map((u) => (
                        <Badge key={u} variant="outline">
                          {u}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {asset.capabilities.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-medium text-slate-500">Capabilities:</span>
                      {asset.capabilities.map((c) => (
                        <Badge key={c} variant="default">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
