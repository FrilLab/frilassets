import type { Env } from "./env";

const SITEMAP_LIMIT = 5000;

export async function sitemap(env: Env, origin: string): Promise<Response> {
  const rows = await env.DB.prepare("SELECT asset_id, published_at FROM catalog ORDER BY published_at DESC LIMIT ?")
    .bind(SITEMAP_LIMIT)
    .all<{ asset_id: string; published_at: string }>();
  const { results: collections } = await env.DB.prepare(
    "SELECT DISTINCT m.collection_id AS id FROM collection_members m JOIN catalog c ON c.asset_id = m.asset_id ORDER BY id"
  ).all<{ id: string }>();
  const urls = [
    ...["", "assets", "collections", "about", ...collections.map(({ id }) => `collections/${id}`)].map(
      (path) => `<url><loc>${origin}/${path}</loc></url>`
    ),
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
