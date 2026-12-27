import { Box, Check, Copy, Download } from "lucide-react";
import { Component, Suspense, lazy, useState, type ReactNode } from "react";
import { registryItemId } from "@/shared/taxonomy";
import type { AssetDetail, AssetFile } from "@/shared/types";
import { cn, formatBytes, formatDate, label } from "../lib/utils";
import { Link } from "./Link";
import { Button } from "./ui/button";

const GlbViewer = lazy(() => import("./GlbViewer"));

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

const LICENSES: Record<string, { name: string; url: string }> = {
  "CC0-1.0": { name: "CC0 1.0: free for any use, no credit needed", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "CC-BY-4.0": { name: "CC BY 4.0: free to use with credit", url: "https://creativecommons.org/licenses/by/4.0/" },
  "CC-BY-SA-4.0": { name: "CC BY-SA 4.0: use with credit, share alike", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
};

function CopyButton({ text, name }: { text: string; name: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      className="px-3"
      aria-label={copied ? "Copied" : name}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
      }
    >
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}

function Preview({ asset, model }: { asset: AssetDetail; model?: AssetFile }) {
  const [is3d, setIs3d] = useState(false);
  const [isTiled, setIsTiled] = useState(false);
  const [message, setMessage] = useState("");
  const still = asset.previewUrl ? (
    <img src={asset.previewUrl} alt={`Preview of ${asset.name}`} fetchPriority="high" className={cn("size-full object-contain", asset.hasAlpha && "p-4")} />
  ) : (
    <p className="grid size-full place-items-center text-muted">No preview</p>
  );
  const stop = () => {
    setIs3d(false);
    setMessage("The 3D view could not open here. You can still download the model.");
  };
  return (
    <div>
      <div className={cn("relative aspect-square overflow-hidden rounded-xl border sm:aspect-[4/3]", asset.hasAlpha && !is3d ? "checker" : "bg-surface")}>
        {model && is3d ? (
          <ViewerBoundary fallback={still}>
            <Suspense fallback={still}>
              <GlbViewer url={model.url} name={asset.name} poster={still} onError={stop} />
            </Suspense>
          </ViewerBoundary>
        ) : isTiled ? (
          <div role="img" aria-label={`${asset.name} repeated as tiles`} className="size-full" style={{ background: `url("${asset.previewUrl}") 0 0 / 33.34%` }} />
        ) : (
          still
        )}
        {model && !is3d && (
          <Button className="absolute right-4 bottom-4" onClick={() => setIs3d(true)}>
            <Box /> View in 3D ({formatBytes(model.size)})
          </Button>
        )}
        {asset.capabilities.includes("tileable") && (
          <Button variant="outline" className="absolute right-4 bottom-4" aria-pressed={isTiled} onClick={() => setIsTiled(!isTiled)}>
            {isTiled ? "Show one tile" : "Show tiled"}
          </Button>
        )}
      </div>
      {message && (
        <p role="alert" className="mt-2 text-sm">
          {message}
        </p>
      )}
    </div>
  );
}

function facts(asset: AssetDetail, primary?: AssetFile): [string, string][] {
  const { width, height, hasAlpha, triangles, materials, animations } = primary?.details ?? {};
  const methods = asset.manifest.creationMethods ?? [];
  const tool = asset.manifest.generation?.tool;
  return [
    ["Format", asset.format],
    ...(width && height ? [["Dimensions", `${width} × ${height}${hasAlpha && asset.format !== "SVG" ? ", transparent" : ""}`] as [string, string]] : []),
    ...(triangles !== undefined ? [["Geometry", `${triangles.toLocaleString("en")} triangles, ${materials} ${materials === 1 ? "material" : "materials"}`] as [string, string]] : []),
    ...(animations ? [["Animations", String(animations)] as [string, string]] : []),
    ["Version", asset.version],
    ...(methods.length > 0 ? [["Made", methods.map(label).join(", ")] as [string, string]] : []),
    ...(typeof tool === "string" ? [["Tool", tool] as [string, string]] : []),
  ];
}

function FileList({ files }: { files: AssetFile[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {files.map((file) => (
        <li key={file.path}>
          <a href={`${file.url}?download`} download className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-surface">
            <span className="min-w-0 flex-1 truncate">{file.path}</span>
            <span className="text-muted">{formatBytes(file.size)}</span>
            <Download className="size-4" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-10">
    <h2 className="mb-3 text-lg font-semibold">{title}</h2>
    {children}
  </section>
);

/** Public asset page. Maintainers see the same component as the private draft preview. */
export function AssetView({ asset, isPreview = false }: { asset: AssetDetail; isPreview?: boolean }) {
  const Title = isPreview ? "h3" : "h1";
  const runtime = asset.files.filter((file) => file.role === "runtime");
  const primary = runtime.find((file) => file.path.endsWith(".glb") || file.mime.startsWith("image/")) ?? runtime[0];
  const others = asset.files.filter((file) => file.role !== "manifest" && file.role !== "preview" && file !== primary);
  const license = LICENSES[asset.license];
  const prompt = asset.manifest.generation?.prompt;
  const tags = [...new Set([...asset.tags, ...asset.themes, ...asset.useCases])];
  const isLatest = asset.versions[0]?.version === asset.version;
  const command =
    asset.status === "released" && asset.registryPath
      ? `npx friladd add ${registryItemId(asset.id)} --registry ${location.origin}${asset.registryPath}`
      : "";
  return (
    <article>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Preview asset={asset} model={primary?.path.endsWith(".glb") ? primary : undefined} />
        <div>
          <Title className="text-2xl font-semibold tracking-tight">{asset.name}</Title>
          <p className="mt-2 text-muted">{asset.description}</p>
          {primary && (
            <Button asChild className="mt-6 h-12 w-full text-base">
              <a href={`${primary.url}?download`} download>
                <Download /> Download {asset.format} ({formatBytes(primary.size)})
              </a>
            </Button>
          )}
          <p className="mt-3 text-sm">
            {license ? (
              <a href={license.url} rel="license noreferrer" className="underline">
                {license.name}
              </a>
            ) : (
              asset.license || "No license chosen"
            )}
            {asset.licenseNoticeUrl && (
              <>
                {" · "}
                <a href={asset.licenseNoticeUrl} className="underline">
                  License notice
                </a>
              </>
            )}
          </p>
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {facts(asset, primary).map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted">{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {tags.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Tags">
              {tags.map((tag) => (
                <li key={tag}>
                  <Link href={`/?tag=${tag}`} className="inline-block rounded-full border px-3 py-1.5 text-sm hover:bg-surface">
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {command && (
        <Section title="Install with FrilAdd">
          <div className="flex items-center rounded-lg border bg-surface">
            <code tabIndex={0} className="min-w-0 flex-1 overflow-x-auto px-4 py-3 text-sm whitespace-nowrap">
              {command}
            </code>
            <CopyButton text={command} name="Copy command" />
          </div>
          <p className="mt-2 text-sm text-muted">Copies the files into public/frilassets/{asset.id}/ in your project.</p>
        </Section>
      )}
      {others.length > 0 && (
        <Section title="More files">
          <FileList files={others} />
        </Section>
      )}
      {typeof prompt === "string" && (
        <Section title="Prompt">
          <div className="flex items-start rounded-lg border bg-surface">
            <p className="min-w-0 flex-1 px-4 py-3 text-sm whitespace-pre-wrap">{prompt}</p>
            <CopyButton text={prompt} name="Copy prompt" />
          </div>
        </Section>
      )}
      {(asset.versions.length > 1 || (!isLatest && asset.versions.length > 0)) && (
        <Section title="Versions">
          <ul className="divide-y rounded-lg border text-sm">
            {asset.versions.map((entry, index) => (
              <li key={entry.version}>
                <Link
                  href={`/assets/${asset.id}${index === 0 ? "" : `?version=${encodeURIComponent(entry.version)}`}`}
                  aria-current={entry.version === asset.version ? "page" : undefined}
                  className="flex gap-4 px-4 py-3 hover:bg-surface aria-[current]:font-semibold"
                >
                  <span className="flex-1">{entry.version}</span>
                  <span className="text-muted">{formatDate(entry.publishedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
}
