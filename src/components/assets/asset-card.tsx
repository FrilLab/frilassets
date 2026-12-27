import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { AssetSummary } from "@/types/assets";

/** Renders and photos fill the tile. Cut-outs and vector artwork, which is often tall, stay whole. */
export const previewFit = (asset: AssetSummary) =>
  asset.type === "icon" ? "object-contain p-[22%]" : asset.hasAlpha || asset.format === "SVG" ? "object-contain p-3" : "object-cover";

function AssetCard({ asset, t, isEager }: { asset: AssetSummary; t: Messages; isEager: boolean }) {
  return (
    <Link href={`/assets/${asset.id}`} prefetch={false} className="group block rounded-lg">
      <div className="aspect-[4/3] overflow-hidden rounded-lg border bg-muted">
        {asset.previewUrl && (
          <img src={asset.previewUrl} alt="" loading={isEager ? "eager" : "lazy"} decoding="async" className={cn("size-full", previewFit(asset))} />
        )}
      </div>
      <h3 className="mt-2.5 truncate font-medium underline-offset-4 group-hover:underline">{asset.name}</h3>
      <p className="text-sm text-muted-foreground">
        {t.typeNames[asset.type]} · {asset.format}
      </p>
    </Link>
  );
}

export const AssetGrid = ({ assets, t, eager = 0, className = "grid-cols-2 md:grid-cols-3 lg:grid-cols-4" }: { assets: AssetSummary[]; t: Messages; eager?: number; className?: string }) => (
  <ul className={cn("grid gap-x-4 gap-y-7", className)}>
    {assets.map((asset, index) => (
      <li key={asset.id} className="min-w-0">
        <AssetCard asset={asset} t={t} isEager={index < eager} />
      </li>
    ))}
  </ul>
);
