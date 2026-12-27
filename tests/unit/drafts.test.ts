import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inspectSvg } from "../../src/lib/platform/validation";
import { REPO_ROOT, createHarness, png, sha256, token, type Harness } from "./harness";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.dispose());

const blobCount = async (hash: string) =>
  (await h.env.DB.prepare("SELECT COUNT(*) AS n FROM blobs WHERE sha256 = ?").bind(hash).first<{ n: number }>())?.n;

describe("uploads", () => {
  it("measures stored bytes and keeps drafts private", async () => {
    await h.draft("image/private");
    const asset = await h.upload("image/private", "image.png", png());
    expect(asset.files[0]).toMatchObject({ role: "runtime", mime: "image/png", size: png().length, details: { width: 1, height: 1, hasAlpha: true } });
    expect(asset.preview.status).toBe("draft");
    for (const url of ["/api/assets/image/private", "/files/image/private/1.0.0/image.png", "/assets/image/private"]) {
      expect((await h.fetch(url)).status, url).toBe(404);
    }
    const file = await h.fetch("/api/admin/files/image/private/1.0.0/image.png", { headers: { Authorization: `Bearer ${token()}` } });
    expect(sha256(Buffer.from(await file.arrayBuffer()))).toBe(sha256(png()));
    expect(file.headers.get("Cache-Control")).toContain("no-store");
  });

  it("rejects wrong bytes, unsafe paths, unsupported types and wrong checksums, and leaves nothing behind", async () => {
    await h.draft("image/invalid");
    const text = Buffer.from("not an image");
    await h.upload("image/invalid", "image.png", text, "", 422);
    expect(await blobCount(sha256(text))).toBe(0);
    expect(await h.env.PRIVATE_BUCKET.head(`blobs/${sha256(text)}`)).toBeNull();
    await h.upload("image/invalid", "truncated.png", png().subarray(0, 50), "", 422);
    await h.upload("image/invalid", "script.js", text, "", 415);
    await h.upload("image/invalid", "model.glb", text, "", 415);
    for (const bad of ["..%2f..%2fetc.png", "a%2f%2fb.png", ".git/x.png", "con.png", "manifest.json", "a%5cb.png", "%00.png"]) {
      await h.upload("image/invalid", bad, png(), "", 400);
    }
    const mismatch = await h.fetch("/api/admin/assets/image/invalid/files/image.png", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token()}`, "X-Content-SHA256": "0".repeat(64), "Content-Length": String(png().length) },
      body: new Uint8Array(png()),
    });
    expect(mismatch.status).toBe(422);
    expect(await blobCount("0".repeat(64))).toBe(0);
    const huge = await h.fetch("/api/admin/assets/image/invalid/files/image.png", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token()}`, "X-Content-SHA256": sha256(png()), "Content-Length": String(51 * 1024 * 1024) },
      body: new Uint8Array(png()),
    });
    expect(huge.status).toBe(413);
  });

  it("removes replaced and deleted files from storage", async () => {
    await h.draft("image/replace");
    await h.upload("image/replace", "image.png", png("first"));
    await h.upload("image/replace", "image.png", png("second"));
    expect(await blobCount(sha256(png("first")))).toBe(0);
    await h.admin("DELETE", "assets/image/replace/files/image.png");
    expect(await blobCount(sha256(png("second")))).toBe(0);
    await h.admin("DELETE", "assets/image/replace");
    await h.admin("GET", "assets/image/replace", undefined, 404);
  });

  it("never exceeds the storage budget, even with concurrent uploads", async () => {
    const small = await createHarness({ MAX_STORAGE_BYTES: String(png("quota-0").length * 3) });
    try {
      for (let index = 0; index < 6; index += 1) await small.draft(`image/quota-${index}`);
      const results = await Promise.allSettled(
        Array.from({ length: 6 }, (_, index) => small.upload(`image/quota-${index}`, "image.png", png(`quota-${index}`)))
      );
      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
      for (const result of results) if (result.status === "rejected") expect(String(result.reason)).toContain("507");
      const { storage } = await small.admin<{ storage: { privateBytes: number; maxBytes: number } }>("GET", "session");
      expect(storage.privateBytes).toBe(storage.maxBytes);
    } finally {
      await small.dispose();
    }
  });
});

describe("metadata", () => {
  it("round-trips every repository manifest without losing fields", async () => {
    const manifests = ["assets", "images", "textures", "sprites", "icons"].flatMap((root) =>
      fs.globSync(`${root}/**/manifest.json`, { cwd: REPO_ROOT }));
    expect(manifests.length).toBeGreaterThanOrEqual(21);
    for (const file of manifests) {
      const source = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, file), "utf8"));
      const { manifest } = await h.admin("POST", "assets", source, 201);
      const { files: sourceFiles, ...expected } = source;
      const { files, ...stored } = manifest;
      expect(files).toEqual({}); // No bytes uploaded yet.
      expect(Object.keys(sourceFiles).length).toBeGreaterThan(0);
      for (const key of ["tags", "themes", "useCases", "capabilities"]) {
        if (expected[key]) expected[key] = [...expected[key]].sort();
        if (expected[key]?.length === 0) delete expected[key];
      }
      expect(stored, file).toMatchObject(expected);
    }
  });

  it("rejects invalid fields, stale edits and direct status changes", async () => {
    const { revision } = await h.draft("image/edit", { tags: ["rose"] });
    const edit = (body: object, status: number) => h.admin("PATCH", "assets/image/edit", body, status);
    expect((await edit({ revision, name: "Renamed", tags: ["lily"] }, 200)).manifest).toMatchObject({ name: "Renamed", tags: ["lily"] });
    await edit({ revision, name: "Stale" }, 409);
    await edit({ status: "released" }, 400);
    await edit({ version: "9.0.0" }, 400);
    await edit({ tags: ["Not Valid"] }, 400);
    await edit({ category: "wax" }, 400);
    await edit({ name: "" }, 400);
    await edit({ description: "é".repeat(600) }, 400);
    await edit({ specifications: { text: "x".repeat(70_000) } }, 413);
    expect(await h.admin<{ total: number }>("GET", `assets?q=${"long".repeat(25)}`)).toMatchObject({ total: 0 });
    expect(await h.admin<{ total: number }>("GET", "assets?q=RENAMED")).toMatchObject({ total: 1 });
    await h.admin("POST", "assets", { id: "image/edit", type: "image", category: "other", name: "a", description: "b", version: "1.0.0" }, 409);
    await h.admin("POST", "assets", { id: "audio/x", type: "audio", category: "music", name: "a", description: "b", version: "1.0.0" }, 400);
  });
});

describe("SVG checks", () => {
  const svg = (body: string, root = 'viewBox="0 0 10 20"') => `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`;

  it("accepts every SVG deliverable in the repository", () => {
    const files = fs.globSync("{icons,images}/*/*.svg", { cwd: REPO_ROOT });
    expect(files.length).toBeGreaterThanOrEqual(12);
    for (const file of files) expect(inspectSvg(fs.readFileSync(path.join(REPO_ROOT, file), "utf8")).width, file).toBeGreaterThan(0);
  });

  it.each([
    "<script>alert(1)</script>", '<g onload="x()"/>', "<g/onclick=x() />", '<a href="javascript:x()"/>', '<image href="https://evil.test/a.png"/>',
    '<use href="//evil.test/a.svg#a"/>', "<foreignObject/>", "<style>@import 'x';</style>", '<rect style="fill:url(https://evil.test/a)"/>',
    '<a href="&#106;avascript:x()"/>', '<animate attributeName="href"/>', "<x:script xmlns:x='http://www.w3.org/2000/svg'/>", "&evil;",
    '<image href="data:image/svg+xml;base64,AAAA"/>', "<?xml-stylesheet href='x'?>", "<a href=//evil.test/a>x</a>",
  ])("rejects %s", (body) => {
    expect(() => inspectSvg(svg(body))).toThrow(/cannot contain/);
  });

  it("reads dimensions and rejects document types", () => {
    expect(inspectSvg(svg('<path fill="url(#a)" d="M0 0"/>'))).toMatchObject({ width: 10, height: 20 });
    expect(() => inspectSvg(`<!DOCTYPE svg [<!ENTITY a "b">]>${svg("")}`)).toThrow();
    expect(() => inspectSvg(svg("", ""))).toThrow(/viewBox/);
  });
});
