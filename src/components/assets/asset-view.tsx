import { Download } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AssetPreview } from "@/components/viewers/asset-preview";
import { Button } from "@/components/ui/button";
import { registryItemId } from "@/lib/assets/taxonomy";
import { format, type Locale, type Messages } from "@/lib/i18n";
import { formatBytes, formatDate, label } from "@/lib/utils";
import type { AssetDetail, AssetFile } from "@/types/assets";
import { CopyButton } from "./copy-button";

const LICENSE_URLS: Record<string, string> = {
  "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC-BY-SA-4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};
export const licenseUrl = (id: string): string | undefined => LICENSE_URLS[id];

export const primaryFile = (asset: AssetDetail): AssetFile | undefined => {
  const runtime = asset.files.filter((file) => file.role === "runtime");
  return runtime.find((file) => file.path.endsWith(".glb") || file.mime.startsWith("image/")) ?? runtime[0];
};

/**
 * The newest version uses the short registry address, and --managed records the exact version in the project.
 * Older versions are only in their own snapshot, so their command needs its full address.
 */
export function installCommand(asset: AssetDetail, origin: string): string | null {
  if (asset.status !== "released" || !asset.registryPath) return null;
  const isNewest = asset.versions[0]?.version === asset.manifest.version;
  return `npx friladd add ${registryItemId(asset.id)} --managed --registry ${origin}${isNewest ? "/registry.json" : asset.registryPath}`;
}

function facts(asset: AssetDetail, primary: AssetFile | undefined, t: Messages, locale: Locale): [string, string][] {
  const { width, height, hasAlpha, triangles, materials, animations } = primary?.details ?? {};
  const term = (value: string) => t.terms[value] ?? label(value);
  const methods = asset.manifest.creationMethods ?? [];
  const tool = asset.manifest.generation?.tool;
  const rows: [string, string | false | undefined][] = [
    [t.facts.format, asset.format],
    [t.facts.category, term(asset.category)],
    [t.facts.dimensions, width && height ? `${width} × ${height}${hasAlpha && asset.format !== "SVG" ? `, ${t.facts.transparent}` : ""}` : false],
    [t.facts.geometry, triangles !== undefined && format(t.facts.triangles, { count: triangles.toLocaleString(locale) })],
    [t.facts.materials, materials ? String(materials) : false],
    [t.facts.animations, animations ? String(animations) : false],
    [t.facts.version, asset.version],
    [t.facts.made, methods.map(term).join(", ")],
    [t.facts.tool, typeof tool === "string" && tool],
  ];
  return rows.filter((row): row is [string, string] => Boolean(row[1]));
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-12">
    <h2 className="mb-3 text-lg font-semibold">{title}</h2>
    {children}
  </section>
);

interface Props {
  asset: AssetDetail;
  origin: string;
  t: Messages;
  locale: Locale;
  isPreview?: boolean;
}

/** Public asset page. Maintainers see the same component as the private draft preview. */
export function AssetView({ asset, origin, t, locale, isPreview = false }: Props) {
  const Title = isPreview ? "h3" : "h1";
  const primary = primaryFile(asset);
  const others = asset.files.filter((file) => file.role !== "manifest" && file.role !== "preview" && file !== primary);
  const licenseHref = licenseUrl(asset.license);
  const licenseName = t.licenses[asset.license] ?? (asset.license || t.asset.noLicense);
  const prompt = asset.manifest.generation?.prompt;
  const tags = [...new Set([...asset.tags, ...asset.themes, ...asset.useCases])];
  const isLatest = asset.versions[0]?.version === asset.version;
  const command = installCommand(asset, origin);
  return (
    <article>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
        <AssetPreview asset={asset} primary={primary} />
        <div>
          <Title className="text-2xl font-semibold tracking-tight text-balance">{asset.name}</Title>
          <p className="mt-2 text-muted-foreground">{asset.description}</p>
          {primary && (
            <Button asChild size="lg" className="mt-6 w-full">
              <a href={`${primary.url}?download`} download>
                <Download aria-hidden /> {format(t.asset.download, { format: asset.format, size: formatBytes(primary.size) })}
              </a>
            </Button>
          )}
          <p className="mt-3 text-sm">
            {licenseHref ? (
              <a href={licenseHref} rel="license noreferrer" className="underline underline-offset-4">
                {licenseName}
              </a>
            ) : (
              licenseName
            )}
            {asset.licenseNoticeUrl && (
              <>
                {" · "}
                <a href={asset.licenseNoticeUrl} className="underline underline-offset-4">
                  {t.asset.licenseNotice}
                </a>
              </>
            )}
          </p>
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t pt-6 text-sm">
            {facts(asset, primary, t, locale).map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted-foreground">{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {tags.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2" aria-label={t.asset.tags}>
              {tags.map((tag) => (
                <li key={tag}>
                  <Link href={`/assets?tag=${encodeURIComponent(tag)}`} prefetch={false} className="inline-block rounded-md border px-2.5 py-1.5 text-sm hover:bg-muted">
                    {tag}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {command && (
        <Section title={t.asset.install}>
          <div className="flex items-center rounded-lg border bg-muted">
            {/* Keyboard users can scroll the long command. */}
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <code tabIndex={0} className="min-w-0 flex-1 overflow-x-auto px-4 py-3 text-sm whitespace-nowrap">
              {command}
            </code>
            <CopyButton text={command} name={t.asset.copyCommand} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{format(t.asset.installHint, { path: `public/frilassets/${asset.id}/` })}</p>
        </Section>
      )}
      {others.length > 0 && (
        <Section title={t.asset.moreFiles}>
          <ul className="divide-y rounded-lg border">
            {others.map((file) => (
              <li key={file.path}>
                <a
                  href={`${file.url}?download`}
                  download
                  aria-label={format(t.asset.downloadFile, { file: file.path })}
                  className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted"
                >
                  <span className="min-w-0 flex-1 truncate">{file.path}</span>
                  <span className="text-muted-foreground">{formatBytes(file.size)}</span>
                  <Download className="size-4" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {typeof prompt === "string" && (
        <Section title={t.asset.prompt}>
          <div className="flex items-start rounded-lg border bg-muted">
            <p className="min-w-0 flex-1 px-4 py-3 text-sm whitespace-pre-wrap">{prompt}</p>
            <CopyButton text={prompt} name={t.asset.copyPrompt} />
          </div>
        </Section>
      )}
      {(asset.versions.length > 1 || (!isLatest && asset.versions.length > 0)) && (
        <Section title={t.asset.versions}>
          <ul className="divide-y rounded-lg border text-sm">
            {asset.versions.map((entry, index) => (
              <li key={entry.version}>
                <Link
                  href={`/assets/${asset.id}${index === 0 ? "" : `?version=${encodeURIComponent(entry.version)}`}`}
                  prefetch={false}
                  aria-current={entry.version === asset.version ? "page" : undefined}
                  className="flex gap-4 px-4 py-3 hover:bg-muted aria-[current]:font-semibold"
                >
                  <span className="flex-1">{entry.version}</span>
                  <span className="text-muted-foreground">{formatDate(entry.publishedAt, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
}
