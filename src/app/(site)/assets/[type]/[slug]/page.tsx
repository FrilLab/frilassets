import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssetGrid } from "@/components/assets/asset-card";
import { AssetView, licenseUrl } from "@/components/assets/asset-view";
import { JsonLd } from "@/components/json-ld";
import { getAsset, getRelatedAssets, siteOrigin } from "@/lib/data";
import { format } from "@/lib/i18n";
import { getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import type { AssetDetail } from "@/types/assets";

type Props = PageProps<"/assets/[type]/[slug]">;

/** Asset IDs are the addresses: image/white-silk is at /assets/image/white-silk in every language. */
async function load({ params, searchParams }: Props): Promise<AssetDetail> {
  const { type, slug } = await params;
  const version = [(await searchParams).version].flat()[0] ?? null;
  const asset = await getAsset(`${type}/${slug}`, version);
  if (!asset) notFound();
  return asset;
}

/** Vector previews cannot be shown by most sharing services. */
const shareImage = (asset: AssetDetail) => (asset.previewUrl && !asset.previewUrl.endsWith(".svg") ? asset.previewUrl : undefined);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const [{ t }, asset] = await Promise.all([getTranslations(), load(props)]);
  return pageMetadata({
    title: `${asset.name} · ${format(t.asset.free, { type: t.typeNames[asset.type] })}`,
    description: asset.description,
    path: `/assets/${asset.id}`,
    image: shareImage(asset),
  });
}

function structuredData(asset: AssetDetail, origin: string): Record<string, unknown> {
  const image = shareImage(asset);
  const license = licenseUrl(asset.license);
  return {
    "@context": "https://schema.org",
    "@type": asset.type === "model" ? "3DModel" : "ImageObject",
    name: asset.name,
    description: asset.description,
    url: `${origin}/assets/${asset.id}`,
    version: asset.version,
    ...(image ? { thumbnailUrl: origin + image } : {}),
    ...(license ? { license } : {}),
    encoding: asset.files
      .filter((file) => file.role === "runtime")
      .map((file) => ({
        "@type": "MediaObject",
        contentUrl: origin + file.url,
        encodingFormat: file.mime,
        contentSize: `${file.size} B`,
        sha256: file.sha256,
      })),
  };
}

export default async function AssetPage(props: Props) {
  const asset = await load(props);
  const [{ t, locale }, related, origin] = await Promise.all([getTranslations(), getRelatedAssets(asset.id), siteOrigin()]);
  return (
    <>
      <JsonLd data={structuredData(asset, origin)} />
      <nav aria-label={t.asset.breadcrumb} className="mb-4 text-sm text-muted-foreground">
        <ol className="flex gap-2">
          <li>
            <Link href="/assets" prefetch={false} className="underline-offset-4 hover:underline">
              {t.nav.browse}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/assets?type=${asset.type}`} prefetch={false} className="underline-offset-4 hover:underline">
              {t.types[asset.type]}
            </Link>
          </li>
        </ol>
      </nav>
      <AssetView asset={asset} origin={origin} t={t} locale={locale} />
      {related.length > 0 && (
        <section className="mt-16 border-t pt-8">
          <h2 className="mb-4 text-lg font-semibold">{t.asset.related}</h2>
          <AssetGrid assets={related} t={t} />
        </section>
      )}
    </>
  );
}
