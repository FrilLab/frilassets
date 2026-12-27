import { afterAll, beforeAll, expect, it } from "vitest";
import type { AssetDetail, CatalogPage } from "../shared/types";
import { ORIGIN, createHarness, png, workerFetch, type Harness } from "./harness";

const COUNT = 5000;
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
  await h.admin("POST", "collections", { id: "flowers", name: "Flowers" });
  await h.draft("image/white-rose", {
    name: 'White "Rose" </script><script>alert(1)</script>', description: "Ivory petals & $& stem.", tags: ["rose", "white"], themes: ["wedding"],
  });
  await h.upload("image/white-rose", "image.png", png("rose"));
  await h.admin("PUT", "assets/image/white-rose/collections", { collections: ["flowers"] });
  await h.publish("image/white-rose");
  await h.draft("image/hidden", { name: "Hidden rose", tags: ["rose"] });

  // Synthetic index rows, in batches, to measure search at a realistic future size.
  const rows = Array.from({ length: COUNT }, (_, index) => ({ id: `texture/item-${String(index).padStart(5, "0")}`, word: `word${index % 500}`, tag: `tag-${index % 50}` }));
  const json = JSON.stringify(rows);
  await h.env.DB.batch([
    h.env.DB.prepare(
      `INSERT INTO assets (id, type, category, name, description, version, metadata_json, created_at, updated_at)
       SELECT value ->> 'id', 'texture', 'surfaces', value ->> 'id', 'x', '1.0.0', '{}', '2020', '2020' FROM json_each(?)`
    ).bind(json),
    h.env.DB.prepare(
      `INSERT INTO asset_versions SELECT value ->> 'id', '1.0.0', 'released', '{}', '{}', '', '', '{}', '2020', NULL, '2020' FROM json_each(?)`
    ).bind(json),
    h.env.DB.prepare(
      `INSERT INTO catalog SELECT value ->> 'id', '1.0.0', 'texture', 'surfaces', json_object('id', value ->> 'id', 'name', 'n', 'description', 'd'), '2020-01-01' FROM json_each(?)`
    ).bind(json),
    h.env.DB.prepare("INSERT INTO catalog_terms SELECT 'word', value ->> 'word', value ->> 'id' FROM json_each(?)").bind(json),
    h.env.DB.prepare("INSERT INTO catalog_terms SELECT 'tag', value ->> 'tag', value ->> 'id' FROM json_each(?)").bind(json),
  ]);
});
afterAll(() => h.dispose());

const search = async (query: string) => (await (await h.fetch(`/api/assets?${query}`)).json()) as CatalogPage;

it("finds published assets by keyword, type, tag and collection, and never lists drafts", async () => {
  for (const query of ["q=rose", "q=ROS%20ivory", "q=wedding", "tag=white", "tag=wedding", "collection=flowers", "type=image", "q=rose&type=image&tag=rose"]) {
    const result = await search(query);
    expect(result.assets.map((asset) => asset.id), query).toEqual(["image/white-rose"]);
    expect(result.total).toBe(1);
  }
  for (const query of ["q=hidden", "q=rose&type=texture", "tag=ros", "q=%25", "category=wax"]) {
    const { total } = await search(query);
    expect(total, query).toBe(query === "q=%25" ? COUNT + 1 : 0);
  }
  expect((await search("")).types).toEqual([{ value: "image", count: 1 }, { value: "texture", count: COUNT }]);
});

it("bounds pages and stays fast with 5,000 assets", async () => {
  expect((await search("pageSize=5000")).assets).toHaveLength(48);
  expect((await search("page=-1&pageSize=abc")).assets).toHaveLength(24);
  const first = await search("type=texture");
  const second = await search("type=texture&page=2");
  expect(new Set([...first.assets, ...second.assets].map((asset) => asset.id)).size).toBe(48);
  const started = performance.now();
  for (let index = 0; index < 20; index += 1) expect((await search(`q=word${index + 100}`)).total).toBe(10);
  expect((performance.now() - started) / 20).toBeLessThan(150);
  const plan = await h.env.DB.prepare(
    "EXPLAIN QUERY PLAN SELECT asset_id FROM catalog_terms WHERE kind = 'word' AND value >= 'word1' AND value < 'word2'"
  ).all<{ detail: string }>();
  expect(plan.results[0].detail).toContain("SEARCH catalog_terms USING PRIMARY KEY (kind=? AND value>? AND value<?)");
});

it("renders escaped, crawlable pages with metadata and strict headers", async () => {
  const response = await h.fetch("/assets/image/white-rose");
  const html = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
  expect(html).not.toContain("<script>alert(1)");
  expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/assets/image/white-rose">`);
  expect(html).toContain("Ivory petals &#38; $&#38; stem.");
  const script = (type: string) => JSON.parse(new RegExp(`<script type="${type}"[^>]*>(.*?)</script>`, "s").exec(html)?.[1] ?? "") as unknown;
  expect(script("application/ld\\+json")).toMatchObject({
    "@type": "ImageObject", version: "1.0.0", license: "https://creativecommons.org/publicdomain/zero/1.0/",
  });
  expect((script("application/json") as { asset: AssetDetail }).asset.id).toBe("image/white-rose");

  const home = await (await h.fetch("/")).text();
  expect(home).toContain('<a href="/assets/image/white-rose">');
  expect(home).toContain('<a href="/?page=2">');
  expect(await (await h.fetch("/?q=rose")).text()).toContain('content="noindex"');
});

it("returns real 404s and keeps drafts and admin pages out of indexes", async () => {
  for (const url of ["/nope", "/assets/image/none", "/assets/image/hidden", "/assets/a/b/c", "/files/x", "/registry/abc/registry.json"]) {
    expect((await h.fetch(url)).status, url).toBe(404);
  }
  expect((await h.fetch("/%E0%A4%A")).status).toBe(400);
  expect((await h.fetch("/api/assets", { method: "POST" })).status).toBe(405);
  expect(await (await h.fetch("/admin")).text()).toContain('content="noindex"');
  const sitemap = await (await h.fetch("/sitemap.xml")).text();
  expect(sitemap).toContain(`${ORIGIN}/assets/image/white-rose`);
  expect(sitemap).not.toContain("hidden");
  expect(await (await h.fetch("/robots.txt")).text()).toBe("User-agent: *\nDisallow: /\n");
  const production = await workerFetch(new Request("https://assets.example.test/robots.txt"), { ...h.env, ENVIRONMENT: "production" });
  expect(await production.text()).toContain("Sitemap: https://assets.example.test/sitemap.xml");
});
