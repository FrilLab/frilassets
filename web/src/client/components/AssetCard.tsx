import { Box, FileCode2, Image as ImageIcon, Layers, Sparkles } from "lucide-react";
import { formatBytes } from "@/client/lib/utils";
import type { AssetSummary } from "@/shared/types";
import { Badge } from "./ui/badge";
import { Card, CardContent } from "./ui/card";

interface AssetCardProps {
  asset: AssetSummary;
  onSelect: (id: string) => void;
}

function TypeIcon({ type }: { type: AssetSummary["type"] }) {
  if (type === "model") return <Box className="h-3.5 w-3.5" />;
  if (type === "texture" || type === "material") return <Layers className="h-3.5 w-3.5" />;
  if (type === "sprite") return <Sparkles className="h-3.5 w-3.5" />;
  return <ImageIcon className="h-3.5 w-3.5" />;
}

export function AssetCard({ asset, onSelect }: AssetCardProps) {
  const usesCheckerboard =
    asset.capabilities.includes("transparent-background") || asset.type === "sprite" || asset.type === "icon";

  return (
    <Card className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <button
        type="button"
        onClick={() => onSelect(asset.id)}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1186CE] cursor-pointer"
      >
        <div
          className={`relative aspect-[4/3] w-full overflow-hidden border-b border-slate-100 ${
            usesCheckerboard ? "checkerboard-bg" : "bg-slate-100"
          }`}
        >
          {asset.previewUrl ? (
            <img
              src={asset.previewUrl}
              alt={asset.name}
              loading="lazy"
              className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400">
              <TypeIcon type={asset.type} />
            </div>
          )}

          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
            <Badge variant="default" className="bg-white/90 text-slate-800 backdrop-blur-xs">
              <TypeIcon type={asset.type} />
              <span className="ml-1 capitalize">{asset.type}</span>
            </Badge>
            {asset.status !== "released" && (
              <Badge variant="warning" className="uppercase">
                {asset.status}
              </Badge>
            )}
          </div>

          {asset.hasCreationResources && (
            <div className="absolute top-2.5 right-2.5">
              <Badge variant="accent" title="Includes creation resources">
                <FileCode2 className="mr-1 h-3 w-3" />
                Resources
              </Badge>
            </div>
          )}
        </div>

        <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-semibold text-slate-900 group-hover:text-[#1186CE]">{asset.name}</h3>
              <span className="shrink-0 font-mono text-xs text-slate-500">v{asset.version}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{asset.description}</p>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{asset.category}</Badge>
              {asset.creationMethods.map((method) => (
                <Badge key={method} variant="default">
                  {method}
                </Badge>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span>
                {asset.primaryFormat ?? asset.type.toUpperCase()} · {formatBytes(asset.primarySizeBytes)}
              </span>
              <span>{asset.assetLicense ?? "Pending review"}</span>
            </div>
          </div>
        </CardContent>
      </button>
    </Card>
  );
}
