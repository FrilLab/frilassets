import { isAssetId } from "../shared/taxonomy";
import type { AssetDetail, AssetSummary, CatalogPage } from "../shared/types";
import { publicDetail, queryCatalog } from "./catalog";
import type { Env } from "./env";

const SITE = "FrilAssets";
const TAGLINE = "Free 3D models, images, textures and icons with clear licenses, ready to download or install.";
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "connect-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
/** JSON inside a script element. Escaping "<" keeps data from closing the element. */
const inlineJson = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

interface Page {
  title: string;
  description: string;
  status?: number;
  canonical?: string;
  image?: string;
  /** Readable content for crawlers and clients without JavaScript. React replaces it. */
  body?: string;
  data?: { catalog?: CatalogPage; asset?: AssetDetail };
  jsonLd?: Record<string, unknown>;
}

async function render(env: Env, origin: string, page: Page): Promise<Response> {
  const shell = await env.ASSETS.fetch(new Request(`${origin}/`));
  const { title, description, canonical, image } = page;
  const head = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    ...(canonical
      ? [
          `<link rel="canonical" href="${escapeHtml(canonical)}">`,
          `<meta property="og:site_name" content="${SITE}">`,
          `<meta property="og:type" content="website">`,
          `<meta property="og:title" content="${escapeHtml(title)}">`,
          `<meta property="og:description" content="${escapeHtml(description)}">`,
          `<meta property="og:url" content="${escapeHtml(canonical)}">`,
          `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
          ...(image ? [`<meta property="og:image" content="${escapeHtml(image)}">`] : []),
        ]
      : [`<meta name="robots" content="noindex">`]),
    ...(page.jsonLd ? [`<script type="application/ld+json">${inlineJson(page.jsonLd)}</script>`] : []),
    ...(page.data ? [`<script type="application/json" id="page-data">${inlineJson(page.data)}</script>`] : []),
  ].join("\n    ");
  // Replacement functions keep "$" in asset text literal.
  const html = (await shell.text()).replace("<!--page-head-->", () => head).replace("<!--page-body-->", () => page.body ?? "");
  return new Response(html, {
    status: page.status ?? 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": canonical ? "public, max-age=60" : "no-store",
      "Content-Security-Policy": CSP,
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

const link = (asset: AssetSummary) =>
  `<li><a href="/assets/${asset.id}">${escapeHtml(asset.name)}</a>: ${escapeHtml(asset.description)}</li>`;

const LICENSE_URLS: Record<string, string> = {
  "CC0-1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC-BY-SA-4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};

function assetPage(origin: string, asset: AssetDetail): Page {
  const canonical = `${origin}/assets/${asset.id}`;
  const downloads = asset.files.filter((file) => file.role === "runtime");
  const image = asset.previewUrl && !asset.previewUrl.endsWith(".svg") ? origin + asset.previewUrl : undefined;
  return {
    title: `${asset.name} · Free ${asset.type} · ${SITE}`,
    description: asset.description,
    canonical,
    image,
    data: { asset },
    jsonLd: {
      "@context": "https://schema.org",
      "@type": asset.type === "model" ? "3DModel" : "ImageObject",
      name: asset.name,
      description: asset.description,
      url: canonical,
      version: asset.version,
      ...(image ? { thumbnailUrl: image } : {}),
      ...(LICENSE_URLS[asset.license] ? { license: LICENSE_URLS[asset.license] } : {}),
      encoding: downloads.map((file) => ({
        "@type": "MediaObject",
        contentUrl: origin + file.url,
        encodingFormat: file.mime,
        contentSize: `${file.size} B`,
        sha256: file.sha256,
      })),
    },
    body: `<main><h1>${escapeHtml(asset.name)}</h1><p>${escapeHtml(asset.description)}</p>
<img src="${escapeHtml(asset.previewUrl)}" alt="${escapeHtml(`Preview of ${asset.name}`)}" width="640">
<p>License: ${escapeHtml(asset.license)}. Version ${escapeHtml(asset.version)}.</p>
<ul>${downloads.map((file) => `<li><a href="${escapeHtml(file.url)}?download">${escapeHtml(file.path)}</a></li>`).join("")}</ul>
<p><a href="/">All assets</a></p></main>`,
  };
}

/** Serve the app shell with real metadata and content for public pages, and a real 404 otherwise. */
export async function renderPage(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { origin, pathname } = url;
  if (pathname === "/") {
    const catalog = await queryCatalog(env, url.searchParams);
    const page = catalog.page > 1 ? `?page=${catalog.page}` : "";
    const filtered = [...url.searchParams.keys()].some((key) => key !== "page");
    return render(env, origin, {
      title: `${SITE} · Free reusable digital assets`,
      description: TAGLINE,
      // Search and filter combinations stay out of indexes.
      canonical: filtered ? undefined : `${origin}/${page}`,
      data: { catalog },
      body: `<main><h1>${SITE}</h1><p>${TAGLINE}</p><ul>${catalog.assets.map(link).join("")}</ul>${
        catalog.page * catalog.pageSize < catalog.total && !filtered ? `<a href="/?page=${catalog.page + 1}">Next page</a>` : ""
      }</main>`,
    });
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return render(env, origin, { title: `Admin · ${SITE}`, description: "Maintainer area" });
  }
  const id = pathname.startsWith("/assets/") ? pathname.slice("/assets/".length) : "";
  const asset = isAssetId(id) ? await publicDetail(env, id, url.searchParams.get("version")) : null;
  if (asset) return render(env, origin, assetPage(origin, asset));
  return render(env, origin, { title: `Not found · ${SITE}`, description: "This page does not exist.", status: 404 });
}

const SITEMAP_LIMIT = 5000;

export async function sitemap(env: Env, origin: string): Promise<Response> {
  const rows = await env.DB.prepare("SELECT asset_id, published_at FROM catalog ORDER BY published_at DESC LIMIT ?")
    .bind(SITEMAP_LIMIT)
    .all<{ asset_id: string; published_at: string }>();
  const urls = [
    `<url><loc>${origin}/</loc></url>`,
    ...rows.results.map((row) => `<url><loc>${origin}/assets/${row.asset_id}</loc><lastmod>${row.published_at}</lastmod></url>`),
  ];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } }
  );
}

export function robots(env: Env, origin: string): Response {
  const body =
    env.ENVIRONMENT === "production"
      ? `User-agent: *\nDisallow: /admin\nDisallow: /api/admin/\n\nSitemap: ${origin}/sitemap.xml\n`
      : "User-agent: *\nDisallow: /\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
