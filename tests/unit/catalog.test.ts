import { afterAll, beforeAll, expect, it } from "vitest";
import { publicCollections, relatedAssets } from "../../src/lib/platform/catalog";
import type { CatalogPage } from "../../src/types/assets";
import { ORIGIN, createHarness, pageRequests, png, workerFetch, type Harness } from "./harness";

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

it("sorts, counts categories of the chosen type, and accepts unknown sort orders", async () => {
  const byName = await search("sort=name&type=image");
  expect(byName.assets.map((asset) => asset.id)).toEqual(["image/white-rose"]);
  expect((await search("sort=name")).assets[0].name).toBe("n");
  expect((await search("sort=newest")).assets[0].id).toBe("image/white-rose");
  expect((await search("sort=1;DROP TABLE catalog")).assets[0].id).toBe("image/white-rose");
  expect((await search("type=image")).categories).toEqual([{ value: "botanical", count: 1 }]);
  expect((await search("")).categories).toEqual([{ value: "botanical", count: 1 }, { value: "surfaces", count: COUNT }]);
});

it("lists collections and related assets without drafts", async () => {
  await h.admin("POST", "collections", { id: "only-drafts", name: "Only drafts" });
  await h.admin("PUT", "assets/image/hidden/collections", { collections: ["flowers", "only-drafts"] });
  const collections = await publicCollections(h.env);
  expect(collections.map(({ id, count, assets }) => [id, count, assets.map((asset) => asset.id)])).toEqual([["flowers", 1, ["image/white-rose"]]]);
  expect(await publicCollections(h.env, "only-drafts")).toEqual([]);
  expect(await relatedAssets(h.env, "image/white-rose")).toEqual([]);
  expect((await relatedAssets(h.env, "texture/item-00001")).map((asset) => asset.id)).toEqual(
    ["texture/item-00000", "texture/item-00002", "texture/item-00003", "texture/item-00004"]
  );
  expect(await relatedAssets(h.env, "image/hidden")).toEqual([]);
});

it("gathers published assets into a collection by their metadata", async () => {
  await h.admin("POST", "collections", { id: "weddings", name: "Weddings", match: ["wedding", "white", "unused"] });
  expect((await publicCollections(h.env, "weddings")).map(({ count, assets }) => [count, assets.map((asset) => asset.id)])).toEqual([[1, ["image/white-rose"]]]);
  expect((await search("collection=weddings")).assets.map((asset) => asset.id)).toEqual(["image/white-rose"]);
  // A hand-picked asset that also matches counts once, and drafts stay out.
  await h.admin("PUT", "assets/image/white-rose/collections", { collections: ["flowers", "weddings"] });
  expect((await publicCollections(h.env, "weddings"))[0].count).toBe(1);
  await h.admin("POST", "collections", { id: "roses", name: "Roses", match: ["rose"] });
  expect((await publicCollections(h.env, "roses"))[0].assets.map((asset) => asset.id)).toEqual(["image/white-rose"]);
  for (const match of ["rose", ["Not a tag"], [1], Array.from({ length: 33 }, (_, index) => `t${index}`)]) {
    await h.admin("POST", "collections", { id: "bad", name: "Bad", match }, 400);
  }
});

it("gives every page a strict policy with a fresh nonce and the real origin", async () => {
  const nonce = async (init?: RequestInit) => {
    const policy = (await h.fetch("/assets/image/white-rose", init)).headers.get("Content-Security-Policy") ?? "";
    expect(policy).toContain("default-src 'none'");
    expect(policy).toMatch(/script-src 'self' 'nonce-[\w+/=]{20,}';/);
    expect(policy).toContain("frame-ancestors 'none'");
    return policy;
  };
  const first = await nonce({ headers: { "X-Site-Origin": "https://evil.test", "Content-Security-Policy": "script-src 'nonce-guess'" } });
  // Next.js must see the policy that visitors get, and never values that a visitor sent.
  expect(pageRequests.at(-1)?.headers.get("Content-Security-Policy")).toBe(first);
  expect(pageRequests.at(-1)?.headers.get("X-Site-Origin")).toBe(ORIGIN);
  expect(await nonce()).not.toBe(first);
});

it("returns real 404s for platform addresses and keeps drafts out of the sitemap", async () => {
  const before = pageRequests.length;
  for (const url of ["/api/nope", "/api/assets/image/none", "/api/assets/image/hidden", "/files/x", "/registry/abc/registry.json", "/_next/image?url=%2Fx.png&w=64&q=75"]) {
    expect((await h.fetch(url)).status, url).toBe(404);
  }
  expect((await h.fetch("/%E0%A4%A")).status).toBe(400);
  expect((await h.fetch("/api/assets", { method: "POST" })).status).toBe(405);
  expect((await h.fetch("/assets", { method: "POST" })).status).toBe(405);
  expect(pageRequests.length).toBe(before);
  const sitemap = await (await h.fetch("/sitemap.xml")).text();
  expect(sitemap).toContain(`${ORIGIN}/assets/image/white-rose`);
  expect(sitemap).toContain(`<loc>${ORIGIN}/collections/flowers</loc>`);
  expect(sitemap).not.toContain("hidden");
  expect(sitemap).not.toContain("only-drafts");
  expect(await (await h.fetch("/robots.txt")).text()).toBe("User-agent: *\nDisallow: /\n");
  const production = await workerFetch(new Request("https://assets.example.test/robots.txt"), { ...h.env, ENVIRONMENT: "production" });
  expect(await production.text()).toContain("Sitemap: https://assets.example.test/sitemap.xml");
});
