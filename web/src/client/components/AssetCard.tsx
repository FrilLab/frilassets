import { cn, label } from "@/client/lib/utils";
import type { AssetSummary } from "@/shared/types";
import { Link } from "./Link";

export function AssetCard({ asset, eager }: { asset: AssetSummary; eager: boolean }) {
  return (
    <Link href={`/assets/${asset.id}`} className="group block rounded-lg">
      <div className={cn("aspect-[4/3] overflow-hidden rounded-lg border", asset.hasAlpha ? "checker" : "bg-surface")}>
        <img
          src={asset.previewUrl}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className={cn("size-full transition-transform group-hover:scale-[1.02] motion-reduce:transition-none", asset.hasAlpha ? "object-contain p-2" : "object-cover")}
        />
      </div>
      <h2 className="mt-2 truncate font-medium group-hover:underline">{asset.name}</h2>
      <p className="text-sm text-muted">
        {label(asset.type)} · {asset.format}
      </p>
    </Link>
  );
}
