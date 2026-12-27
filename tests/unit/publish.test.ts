import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Manifest, RegistryItem } from "../../src/lib/assets/manifest";
import type { AssetDetail, CatalogPage } from "../../src/types/assets";
import { REPO_ROOT, createHarness, png, sha256, type Harness } from "./harness";

const BUILD_ITEMS = `
import json, pathlib, sys
sys.path.insert(0, sys.argv[1])
import build_registry
print(json.dumps(json.loads(build_registry.build(pathlib.Path(sys.argv[2]))["registry.json"])["items"]))
`;

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.dispose());

const get = async <T>(url: string): Promise<T> => {
  const response = await h.fetch(url);
  expect(response.status, url).toBe(200);
  return (await response.json()) as T;
};
const latestRegistry = async () => {
  const { headers } = await h.fetch("/registry.json");
  const url = headers.get("Location") as string;
  return { url, text: await (await h.fetch(url)).text() };
};
const itemsOf = (text: string) => (JSON.parse(text) as { items: RegistryItem[] }).items;
const setStatus = (id: string, version: string, status: string, expected = 200) =>
  h.admin("POST", `assets/${id}/status`, { version, status, reason: "Test" }, expected);

it("publishes only what a maintainer approved, for the exact revision they saw", async () => {
  await h.draft("image/approval", { assetLicense: null });
  await h.upload("image/approval", "image.png", png("approval"));
  const { blockers } = await h.admin("GET", "assets/image/approval");
  expect(blockers).toEqual(["Choose a license."]);
  await h.publish("image/approval", 422);
  const { revision } = await h.admin("PATCH", "assets/image/approval", { assetLicense: "CC0-1.0" });
  const body = { revision, visual: true, technical: true, rights: true, note: "Evidence" };
  await h.admin("POST", "assets/image/approval/publish", { ...body, rights: false }, 400);
  await h.admin("POST", "assets/image/approval/publish", { ...body, note: " " }, 400);
  await h.admin("POST", "assets/image/approval/publish", { ...body, revision: revision - 1 }, 409);
  expect((await h.fetch("/api/assets/image/approval")).status).toBe(404);
  const released = await h.admin("POST", "assets/image/approval/publish", body);
  expect(released.versions[0]).toMatchObject({ version: "1.0.0", status: "released", reviewer: "maintainer@example.test", note: "Evidence" });
});

it("keeps private files and unapproved prompts out of the public release", async () => {
  await h.draft("image/privacy", {
    generation: { tool: "Tool", prompt: "SECRET PROMPT" },
    creationResources: { publicPrompt: false, instructions: "SECRET INSTRUCTIONS" },
    sourcing: { localSearch: "SECRET SOURCING" },
    provenance: [{ type: "ai", tool: "Tool", path: "source.png", sha256: "x", localArchivePath: ".work/SECRET" }],
  });
  await h.upload("image/privacy", "image.png", png("privacy"));
  await h.upload("image/privacy", "source.png", png("SECRET source"), "role=source");
  await h.upload("image/privacy", "recipe.py", Buffer.from("print('hi')"), "role=creation_resource&public=1");
  const before = await h.admin("GET", "assets/image/privacy");
  expect(JSON.stringify(before.preview)).not.toContain("SECRET");
  await h.publish("image/privacy");

  const detail = await get<AssetDetail>("/api/assets/image/privacy");
  expect(detail.files.map((file) => file.path)).toEqual(["image.png", "manifest.json", "recipe.py"]);
  const page = await (await h.fetch("/assets/image/privacy")).text();
  const manifest = await (await h.fetch("/files/image/privacy/1.0.0/manifest.json")).text();
  for (const text of [JSON.stringify(detail), page, manifest]) expect(text).not.toMatch(/SECRET|source\.png/);
  expect((await h.fetch("/files/image/privacy/1.0.0/source.png")).status).toBe(404);
  expect(await h.env.PUBLIC_BUCKET.head(`blobs/${sha256(png("SECRET source"))}`)).toBeNull();
  // The original stays in private storage; the published copy is not stored twice.
  expect(await h.env.PRIVATE_BUCKET.head(`blobs/${sha256(png("SECRET source"))}`)).not.toBeNull();
  expect(await h.env.PRIVATE_BUCKET.head(`blobs/${sha256(png("privacy"))}`)).toBeNull();

  const script = await h.fetch("/files/image/privacy/1.0.0/recipe.py");
  expect(script.headers.get("Content-Disposition")).toContain("attachment");
  expect(script.headers.get("Content-Type")).toContain("text/plain");
});

it("keeps released versions and registry snapshots immutable while a new version is prepared", async () => {
  await h.draft("image/versions");
  await h.upload("image/versions", "image.png", png("v1"));
  await h.publish("image/versions");
  const first = await latestRegistry();
  await h.upload("image/versions", "image.png", png("changed"), "", 409);
  await h.admin("PATCH", "assets/image/versions", { name: "Changed" }, 409);
  await h.admin("DELETE", "assets/image/versions", undefined, 409);
  await h.publish("image/versions", 409);

  await h.admin("POST", "assets/image/versions/versions", { version: "1.0.0" }, 409);
  const draft = await h.admin("POST", "assets/image/versions/versions", { version: "1.1.0" }, 201);
  expect(draft.files.map((file) => file.path)).toEqual(["image.png"]);
  await h.admin("PATCH", "assets/image/versions", { name: "Second name" });
  await h.upload("image/versions", "image.png", png("v2"));
  // The public page still shows the released version, including its name.
  expect(await get<AssetDetail>("/api/assets/image/versions")).toMatchObject({ version: "1.0.0", name: "Test image/versions" });
  await h.publish("image/versions");

  const second = await latestRegistry();
  expect(second.url).not.toBe(first.url);
  expect(await (await h.fetch(first.url)).text()).toBe(first.text);
  expect(second.url).toBe(`/registry/${sha256(second.text)}/registry.json`);
  for (const [registry, label] of [[first, "v1"], [second, "v2"]] as const) {
    const item = itemsOf(registry.text).find((entry) => entry.id === "image.versions") as RegistryItem;
    const url = new URL(item.files[0].source, `http://localhost${registry.url}`).pathname;
    const bytes = Buffer.from(await (await h.fetch(url)).arrayBuffer());
    expect(bytes.equals(png(label))).toBe(true);
    expect(item.files[0]).toMatchObject({ sha256: sha256(bytes), size: bytes.length, target: "public/frilassets/image/versions/image.png" });
  }
  const old = await get<AssetDetail>("/api/assets/image/versions?version=1.0.0");
  expect(old.registryPath).toBe(first.url);
  expect(old.versions.map((entry) => entry.version)).toEqual(["1.1.0", "1.0.0"]);
});

it("retires, relists and revokes versions with the right visibility", async () => {
  const id = "image/versions";
  const file = "/files/image/versions/1.1.0/image.png";
  await setStatus(id, "1.1.0", "retired");
  expect(await get<AssetDetail>(`/api/assets/${id}`)).toMatchObject({ version: "1.0.0" });
  expect((await h.fetch(file)).status).toBe(200); // Exact restores still work.
  await setStatus(id, "1.1.0", "released");
  expect(await get<AssetDetail>(`/api/assets/${id}`)).toMatchObject({ version: "1.1.0" });
  await setStatus(id, "1.1.0", "revoked");
  expect((await h.fetch(file)).status).toBe(410);
  await setStatus(id, "1.1.0", "released", 409);
  await setStatus(id, "1.0.0", "retired");
  expect((await h.fetch(`/api/assets/${id}`)).status).toBe(404);
  expect((await h.fetch(`/assets/${id}`)).status).toBe(404);
  const catalog = await get<CatalogPage>("/api/assets?q=versions");
  expect(catalog.total).toBe(0);
  expect(itemsOf((await latestRegistry()).text).some((item) => item.id === "image.versions")).toBe(false);
});

it("recovers from a storage failure without exposing a partial release", async () => {
  await h.draft("image/recovery");
  await h.upload("image/recovery", "image.png", png("recovery"));
  const put = h.env.PUBLIC_BUCKET.put;
  h.env.PUBLIC_BUCKET.put = async () => Promise.reject(new Error("R2 unavailable"));
  const before = (await latestRegistry()).url;
  await h.publish("image/recovery", 500);
  h.env.PUBLIC_BUCKET.put = put;
  expect((await h.fetch("/api/assets/image/recovery")).status).toBe(404);
  expect((await h.fetch("/files/image/recovery/1.0.0/image.png")).status).toBe(404);
  expect((await latestRegistry()).url).toBe(before);
  const failed = await h.env.DB.prepare("SELECT state, error FROM publish_operations WHERE asset_id = 'image/recovery'").first();
  expect(failed).toMatchObject({ state: "failed", error: "R2 unavailable" });
  // The same draft can be published again without another upload.
  await h.publish("image/recovery");
  expect((await h.fetch("/files/image/recovery/1.0.0/image.png")).status).toBe(200);
});

it("locks a draft during publication, and releases an interrupted lock", async () => {
  await h.draft("image/locked");
  await h.upload("image/locked", "image.png", png("locked"));
  const pending = (at: number) =>
    h.env.DB.prepare(
      "INSERT INTO publish_operations (id, asset_id, version, state, actor, created_at, updated_at) VALUES (?1, 'image/locked', '1.0.0', 'pending', 'x', ?2, ?2)"
    ).bind(crypto.randomUUID(), new Date(at).toISOString()).run();
  await pending(Date.now());
  await h.admin("PATCH", "assets/image/locked", { name: "Late edit" }, 409);
  await h.publish("image/locked", 409);
  await h.env.DB.prepare("DELETE FROM publish_operations WHERE state = 'pending'").run();
  await pending(Date.now() - 60 * 60 * 1000);
  await h.publish("image/locked");
});

it("serializes concurrent releases so no registry entry is lost", async () => {
  const ids = Array.from({ length: 4 }, (_, index) => `image/parallel-${index}`);
  for (const id of ids) {
    await h.draft(id);
    await h.upload(id, "image.png", png(id));
  }
  await Promise.all(ids.map((id) => h.publish(id)));
  const listed = itemsOf((await latestRegistry()).text).map((item) => item.id);
  expect(listed).toEqual(expect.arrayContaining(ids.map((id) => id.replace("/", "."))));
  expect(listed).toEqual([...listed].sort());
});

it("does not hide a new release when an older version is retired at the same moment", async () => {
  const id = "image/overlap";
  await h.draft(id);
  await h.upload(id, "image.png", png("overlap-1"));
  await h.publish(id);
  await h.admin("POST", `assets/${id}/versions`, { version: "2.0.0" }, 201);
  await h.upload(id, "image.png", png("overlap-2"));
  // Finish the new release while the retirement is storing its registry snapshot.
  const { head } = h.env.PUBLIC_BUCKET;
  let interrupted = false;
  h.env.PUBLIC_BUCKET.head = async (key) => {
    h.env.PUBLIC_BUCKET.head = head;
    interrupted = true;
    await h.publish(id);
    return head(key);
  };
  await setStatus(id, "1.0.0", "retired", 409);
  expect(interrupted).toBe(true);
  expect(await get<AssetDetail>(`/api/assets/${id}`)).toMatchObject({ version: "2.0.0" });
  expect(itemsOf((await latestRegistry()).text).find((item) => item.id === "image.overlap")?.version).toBe("2.0.0");
  await setStatus(id, "1.0.0", "retired");
  expect(await get<AssetDetail>(`/api/assets/${id}`)).toMatchObject({ version: "2.0.0" });
});

it("starts only one of two new versions requested at the same moment, without leftovers", async () => {
  const id = "image/two-drafts";
  await h.draft(id);
  await h.upload(id, "image.png", png("two-drafts"));
  await h.publish(id);
  const results = await Promise.allSettled(["1.1.0", "1.2.0"].map((version) => h.admin("POST", `assets/${id}/versions`, { version }, 201)));
  expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
  const { manifest } = await h.admin("GET", `assets/${id}`);
  const { results: rows } = await h.env.DB.prepare("SELECT DISTINCT version FROM asset_files WHERE asset_id = ? ORDER BY version").bind(id).all();
  expect(rows).toEqual([{ version: "1.0.0" }, { version: manifest.version }]);
  // The refused version can still be used later.
  await h.publish(id);
  await h.admin("POST", `assets/${id}/versions`, { version: manifest.version === "1.1.0" ? "1.2.0" : "1.1.0" }, 201);
});

it("publishes identical bytes once, however many assets use them", async () => {
  for (const id of ["image/same-a", "image/same-b"]) {
    await h.draft(id);
    await h.upload(id, "image.png", png("same"));
    await h.publish(id);
  }
  const { results } = await h.env.DB.prepare("SELECT bucket FROM blobs WHERE sha256 = ?").bind(sha256(png("same"))).all();
  expect(results).toEqual([{ bucket: "public" }]);
});

it("removes orphaned objects but keeps everything still referenced", async () => {
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const orphan = png("orphan");
  await h.env.PRIVATE_BUCKET.put(`blobs/${sha256(orphan)}`, new Uint8Array(orphan));
  await h.env.DB.batch([
    h.env.DB.prepare("INSERT INTO blobs VALUES ('private', ?, ?, ?)").bind(sha256(orphan), orphan.length, old),
    h.env.DB.prepare("UPDATE blobs SET created_at = ?").bind(old),
  ]);
  const { url } = await latestRegistry();
  expect(await h.admin("POST", "reconcile")).toMatchObject({ next: "public:" });
  expect(await h.admin("POST", "reconcile?cursor=public:")).toMatchObject({ next: null });
  expect(await h.env.PRIVATE_BUCKET.head(`blobs/${sha256(orphan)}`)).toBeNull();
  expect((await h.fetch(url)).status).toBe(200);
  expect((await h.fetch("/files/image/same-a/1.0.0/image.png")).status).toBe(200);
});

it("supports range requests, revalidation and safe SVG delivery", async () => {
  const url = "/files/image/same-a/1.0.0/image.png";
  const bytes = png("same");
  const part = await h.fetch(url, { headers: { Range: "bytes=4-9" } });
  expect(part.status).toBe(206);
  expect(part.headers.get("Content-Range")).toBe(`bytes 4-9/${bytes.length}`);
  expect(Buffer.from(await part.arrayBuffer()).equals(bytes.subarray(4, 10))).toBe(true);
  expect((await h.fetch(url, { headers: { "If-None-Match": `"${sha256(bytes)}"` } })).status).toBe(304);
  expect((await h.fetch(`${url}?download`)).headers.get("Content-Disposition")).toBe('attachment; filename="image.png"');

  await h.draft("icon/safe", { type: "icon", category: "elements" });
  await h.upload("icon/safe", "icon.svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>'));
  await h.publish("icon/safe");
  expect((await h.fetch("/files/icon/safe/1.0.0/icon.svg")).headers.get("Content-Security-Policy")).toContain("sandbox");
});

it("produces releases that the repository's own registry builder accepts unchanged", async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "frilassets-compat-"));
  try {
    const { text } = await latestRegistry();
    const items = itemsOf(text);
    for (const item of items) {
      const id = item.id.replace(".", "/");
      const [type, slug] = id.split("/");
      const manifest = await get<Manifest>(`/files/${id}/${item.version}/manifest.json`);
      const directory = path.join(work, `${type}s`, slug);
      fs.mkdirSync(directory, { recursive: true });
      for (const file of [...Object.keys(manifest.integrity as object), "manifest.json"]) {
        fs.mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
        fs.writeFileSync(path.join(directory, file), Buffer.from(await (await h.fetch(`/files/${id}/${item.version}/${file}`)).arrayBuffer()));
      }
    }
    const output = execFileSync("python3", ["-B", "-c", BUILD_ITEMS, path.join(REPO_ROOT, "scripts"), work], { encoding: "utf8" });
    const strip = (list: RegistryItem[]) => list
      .map((item) => ({ ...item, files: item.files.map(({ target, sha256: hash, size }) => ({ target, sha256: hash, size })) }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(strip(JSON.parse(output) as RegistryItem[])).toEqual(strip(items));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
