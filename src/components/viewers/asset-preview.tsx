"use client";

import { Box, Image as ImageIcon, Maximize2 } from "lucide-react";
import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { format } from "@/lib/i18n";
import { useMessages } from "@/lib/i18n/client";
import { cn, formatBytes } from "@/lib/utils";
import type { AssetDetail, AssetFile } from "@/types/assets";

/** Three.js is large, so it loads only after a visitor asks for the 3D view. */
const GlbViewer = lazy(() => import("./glb-viewer"));

/** A failed viewer download or a crash inside it falls back to the still image. */
class ViewerBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const BACKGROUNDS = { checker: "checker", light: "bg-white", dark: "bg-neutral-900" };
type Background = keyof typeof BACKGROUNDS;
const ICON_SIZES = [16, 24, 32, 48, 64];

function EnlargeButton({ name, url }: { name: string; url: string }) {
  const { t } = useMessages();
  const [isActualSize, setIsActualSize] = useState(false);
  return (
    <Dialog onOpenChange={() => setIsActualSize(false)}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Maximize2 aria-hidden /> {t.viewer.enlarge}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={name}
        closeLabel={t.site.close}
        actions={
          <Button variant="ghost" size="sm" onClick={() => setIsActualSize(!isActualSize)}>
            {isActualSize ? t.viewer.fit : t.viewer.actualSize}
          </Button>
        }
      >
        <div className="checker min-h-0 flex-1 overflow-auto">
          <img src={url} alt={format(t.viewer.preview, { name })} className={isActualSize ? "m-auto max-w-none" : "size-full object-contain"} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Each type gets only the checks that its files support. */
export function AssetPreview({ asset, primary }: { asset: AssetDetail; primary?: AssetFile }) {
  const { t } = useMessages();
  const [is3d, setIs3d] = useState(false);
  const [isTiled, setIsTiled] = useState(false);
  const [background, setBackground] = useState<Background>("checker");
  const [message, setMessage] = useState("");

  const model = primary?.path.endsWith(".glb") ? primary : undefined;
  const image = primary?.mime.startsWith("image/") ? primary : undefined;
  const isIcon = asset.type === "icon";
  const canTile = asset.type === "texture" || asset.capabilities.includes("tileable");
  const still = asset.previewUrl ? (
    <img
      src={asset.previewUrl}
      alt={format(t.viewer.preview, { name: asset.name })}
      fetchPriority="high"
      className={cn("size-full object-contain", isIcon ? "p-[20%]" : asset.hasAlpha && "p-4")}
    />
  ) : (
    <p className="grid size-full place-items-center text-muted-foreground">{t.viewer.none}</p>
  );
  const stop = () => {
    setIs3d(false);
    setMessage(t.viewer.failed3d);
  };

  return (
    <div className="min-w-0">
      <div
        className={cn(
          "relative aspect-square overflow-hidden rounded-lg border sm:aspect-[4/3]",
          asset.hasAlpha && !model ? BACKGROUNDS[background] : "bg-muted"
        )}
      >
        {model && is3d ? (
          <ViewerBoundary fallback={still}>
            <Suspense fallback={still}>
              <GlbViewer url={model.url} name={asset.name} poster={still} onError={stop} />
            </Suspense>
          </ViewerBoundary>
        ) : isTiled ? (
          <div
            role="img"
            aria-label={format(t.viewer.tiledLabel, { name: asset.name })}
            className="size-full"
            style={{ background: `url("${asset.previewUrl}") 0 0 / 33.34%` }}
          />
        ) : (
          still
        )}
      </div>

      {isIcon && image && (
        <figure className="mt-3">
          <div className={cn("flex flex-wrap items-end gap-6 rounded-lg border p-4", BACKGROUNDS[background])}>
            {ICON_SIZES.map((size) => (
              <img key={size} src={image.url} alt={`${size} px`} width={size} height={size} />
            ))}
          </div>
          <figcaption className="mt-1.5 text-sm text-muted-foreground">
            {t.viewer.sizes}: {ICON_SIZES.join(", ")} px
          </figcaption>
        </figure>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {model && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMessage("");
              setIs3d(!is3d);
            }}
          >
            {is3d ? <ImageIcon aria-hidden /> : <Box aria-hidden />}
            {is3d ? t.viewer.close3d : format(t.viewer.open3d, { size: formatBytes(model.size) })}
          </Button>
        )}
        {asset.hasAlpha && !model && (
          <div role="group" aria-label={t.viewer.background} className="flex rounded-md border">
            {(Object.keys(BACKGROUNDS) as Background[]).map((value) => (
              <Button key={value} variant="ghost" size="sm" aria-pressed={background === value} onClick={() => setBackground(value)}>
                {t.viewer[value]}
              </Button>
            ))}
          </div>
        )}
        {canTile && image && (
          <Button variant="outline" size="sm" aria-pressed={isTiled} onClick={() => setIsTiled(!isTiled)}>
            {isTiled ? t.viewer.single : t.viewer.tiled}
          </Button>
        )}
        {image && !isIcon && <EnlargeButton name={asset.name} url={image.url} />}
      </div>
      {message && (
        <p role="alert" className="mt-3 text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
