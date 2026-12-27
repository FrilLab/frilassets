import { useEffect, useState } from "react";
import { isSemVer } from "@/shared/taxonomy";
import type { AssetDetail } from "@/shared/types";
import { AssetView } from "../components/AssetView";
import { Button } from "../components/ui/button";
import { api, initialData } from "../lib/api";

export function AssetPage({ id, version }: { id: string; version: string | null }) {
  const query = version && isSemVer(version) ? `?version=${encodeURIComponent(version)}` : "";
  const [asset, setAsset] = useState<AssetDetail | undefined>(() => initialData(location.pathname + location.search).asset);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (asset) {
      document.title = `${asset.name} · FrilAssets`;
      return;
    }
    const controller = new AbortController();
    api<AssetDetail>(`/api/assets/${id}${query}`, { signal: controller.signal })
      .then((result) => {
        setAsset(result);
        setError("");
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [asset, id, query, attempt]);

  if (asset) return <AssetView asset={asset} />;
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-24">
      <h1 className="text-xl font-semibold">{error}</h1>
      <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>
        Try again
      </Button>
    </div>
  );
}
