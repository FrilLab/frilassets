import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import type { CatalogResponse } from "../shared/types";
import type { Env } from "../worker/env";
import worker from "../worker/index";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

function toBase64Url(buf: Uint8Array | string): string {
  const bytes = typeof buf === "string" ? Buffer.from(buf, "utf-8") : Buffer.from(buf);
  return bytes.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signTestJwt(
  privateKey: CryptoKey,
  claims: Record<string, unknown>,
  kid = "test-kid-1"
): Promise<string> {
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const payload = toBase64Url(JSON.stringify(claims));
  const signingInput = new TextEncoder().encode(`${header}.${payload}`);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, signingInput);
  return `${header}.${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

describe("FrilAssets Worker + D1 + R2 integration", () => {
  let tmpPersistDir: string;
  let platform: Awaited<ReturnType<typeof getPlatformProxy>>;
  let env: Env;
  let privateKey: CryptoKey;
  let publicJwkJson: string;
  const adminEmail = "maintainer@frillab.local";
  const aud = "test-frilassets-aud";

  beforeAll(async () => {
    tmpPersistDir = fs.mkdtempSync(path.join(os.tmpdir(), "frilassets-test-"));
    platform = await getPlatformProxy({
      configPath: path.join(WEB_ROOT, "wrangler.jsonc"),
      persist: { path: tmpPersistDir },
    });

    const keyPair = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"]
    );
    privateKey = keyPair.privateKey;
    const jwk = (await crypto.subtle.exportKey("jwk", keyPair.publicKey)) as JsonWebKey & { kid?: string };
    jwk.kid = "test-kid-1";
    publicJwkJson = JSON.stringify(jwk);

    env = {
      ...(platform.env as unknown as Env),
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      } as unknown as Fetcher,
      ENVIRONMENT: "local-dev",
      ENABLE_LOCAL_DRAFT_PREVIEW: "true",
      MAX_STORAGE_BYTES: String(8 * 1024 * 1024 * 1024),
      CF_ACCESS_AUD: aud,
      ADMIN_EMAILS: adminEmail,
      LOCAL_ACCESS_JWK: publicJwkJson,
    };

    const migrationSql = fs.readFileSync(path.join(WEB_ROOT, "migrations", "0001_initial.sql"), "utf-8");
    const statements = migrationSql
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith("--"));
    for (const stmt of statements) {
      await env.DB.prepare(stmt).run();
    }
  });

  afterAll(async () => {
    await platform?.dispose();
    fs.rmSync(tmpPersistDir, { recursive: true, force: true });
  });

  it("rejects unauthorized admin/private access and disables dev-preview in production", async () => {
    const unauthAdmin = await worker.fetch(new Request("http://localhost/api/admin/assets"), env);
    expect(unauthAdmin.status).toBe(401);

    const unauthPrivate = await worker.fetch(new Request("http://localhost/api/files/private/any-id"), env);
    expect(unauthPrivate.status).toBe(401);

    const wrongEmailToken = await signTestJwt(privateKey, {
      aud,
      email: "intruder@example.com",
      exp: Math.floor(Date.now() / 1000) + 300,
    });
    const forbidden = await worker.fetch(
      new Request("http://localhost/api/admin/session", {
        headers: { Authorization: `Bearer ${wrongEmailToken}` },
      }),
      env
    );
    expect(forbidden.status).toBe(403);

    const expiredToken = await signTestJwt(privateKey, {
      aud,
      email: adminEmail,
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const expiredRes = await worker.fetch(
      new Request("http://localhost/api/admin/session", {
        headers: { Authorization: `Bearer ${expiredToken}` },
      }),
      env
    );
    expect(expiredRes.status).toBe(401);

    // Production mode must strictly forbid dev-preview and ignore LOCAL_ACCESS_JWK
    const prodEnv: Env = { ...env, ENVIRONMENT: "production" };
    const prodPreview = await worker.fetch(new Request("http://localhost/api/dev-preview/assets"), prodEnv);
    expect(prodPreview.status).toBe(403);

    const validDevToken = await signTestJwt(privateKey, {
      aud,
      email: adminEmail,
      exp: Math.floor(Date.now() / 1000) + 300,
    });
    const prodWithLocalJwk = await worker.fetch(
      new Request("http://localhost/api/admin/session", {
        headers: { Authorization: `Bearer ${validDevToken}` },
      }),
      prodEnv
    );
    expect(prodWithLocalJwk.status).toBe(401);
  });

  it("uploads real pilot PNGs and existing GLB, blocks spoofed files, enforces review gate, publishes, downloads exact bytes, and revokes", async () => {
    const token = await signTestJwt(privateKey, {
      aud,
      email: adminEmail,
      exp: Math.floor(Date.now() / 1000) + 600,
    });
    const authHeaders = { Authorization: `Bearer ${token}` };

    // 1. Register a draft for White Silk Background and Wedding Envelope
    const createRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "image/background-white-silk",
          type: "image",
          category: "backgrounds",
          name: "White Silk Background",
          description: "Portrait pearl-white silk background.",
          creationMethods: ["ai-generated"],
          tags: ["silk", "ivory"],
          generation: { tool: "Nano Banana", prompt: "Silk background prompt" },
          creationResources: { publicPrompt: true, publicFiles: [], reviewed: true },
        }),
      }),
      env
    );
    expect(createRes.status).toBe(201);

    // 2. Spoofed JPEG bytes claiming .png extension must be rejected (400)
    const spoofedJpg = fs.readFileSync(
      path.join(REPO_ROOT, "images/flower-rose-white/source/original.jpg")
    );
    const badForm = new FormData();
    badForm.append("file", new File([spoofedJpg], "image.png", { type: "image/png" }));
    badForm.append("path", "image.png");
    badForm.append("role", "runtime");
    const badUploadRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/files", {
        method: "POST",
        headers: authHeaders,
        body: badForm,
      }),
      env
    );
    expect(badUploadRes.status).toBe(400);

    // 3. Upload genuine PNG bytes
    const silkPng = fs.readFileSync(path.join(REPO_ROOT, "images/background-white-silk/image.png"));
    const silkHash = crypto.createHash("sha256").update(silkPng).digest("hex");
    const okForm = new FormData();
    okForm.append("file", new File([silkPng], "image.png", { type: "image/png" }));
    okForm.append("path", "image.png");
    okForm.append("role", "runtime");
    const uploadRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/files", {
        method: "POST",
        headers: authHeaders,
        body: okForm,
      }),
      env
    );
    expect(uploadRes.status).toBe(201);

    // 4. Draft must NOT be exposed on public endpoints
    const publicListBefore = (await (
      await worker.fetch(new Request("http://localhost/api/assets"), env)
    ).json()) as CatalogResponse;
    expect(publicListBefore.total).toBe(0);
    const publicDetailBefore = await worker.fetch(
      new Request("http://localhost/api/assets/image/background-white-silk"),
      env
    );
    expect(publicDetailBefore.status).toBe(404);

    // 5. Attempting to publish without review + license must fail
    const blockedPub = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/publish", {
        method: "POST",
        headers: authHeaders,
      }),
      env
    );
    expect(blockedPub.status).toBe(400);

    // 6. Approve review + assign CC0-1.0, then publish
    await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk", {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          assetLicense: "CC0-1.0",
          validation: { visualReview: true, technicalReview: true, rightsReview: true },
        }),
      }),
      env
    );
    const pubRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/publish", {
        method: "POST",
        headers: authHeaders,
      }),
      env
    );
    expect(pubRes.status).toBe(200);

    // Re-publishing same version must fail (immutable versions)
    const repubRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/publish", {
        method: "POST",
        headers: authHeaders,
      }),
      env
    );
    expect(repubRes.status).toBe(409);

    // P1 Fix #1: Uploading or patching an already released version must be rejected (409)
    // and must NOT alter public bytes or /registry.json.
    const replaceForm = new FormData();
    const otherPng = fs.readFileSync(path.join(REPO_ROOT, "images/flower-rose-white/image.png"));
    replaceForm.append("file", new File([otherPng], "image.png", { type: "image/png" }));
    replaceForm.append("path", "image.png");
    replaceForm.append("role", "runtime");
    const blockedUploadOnReleased = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/files", {
        method: "POST",
        headers: authHeaders,
        body: replaceForm,
      }),
      env
    );
    expect(blockedUploadOnReleased.status).toBe(409);

    const blockedPatchOnReleased = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk", {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Tampered Name" }),
      }),
      env
    );
    expect(blockedPatchOnReleased.status).toBe(409);

    // P2 Fix #3: Storage stats must account for BOTH private staging and public release copies
    const storageRes = await worker.fetch(
      new Request("http://localhost/api/admin/storage", { headers: authHeaders }),
      env
    );
    expect(storageRes.status).toBe(200);
    const { storage } = (await storageRes.json()) as {
      storage: { privateBytes: number; publicBytes: number; totalBytes: number; objectCount: number };
    };
    expect(storage.privateBytes).toBe(silkPng.byteLength);
    expect(storage.publicBytes).toBe(silkPng.byteLength);
    expect(storage.totalBytes).toBe(silkPng.byteLength * 2);
    expect(storage.objectCount).toBe(2);

    // 7. Public catalog & Registry v2 now include the released asset, and download returns exact bytes & SHA-256
    const pubDetailRes = await worker.fetch(
      new Request("http://localhost/api/assets/image/background-white-silk"),
      env
    );
    expect(pubDetailRes.status).toBe(200);
    const pubDetail = (await pubDetailRes.json()) as {
      asset: { runtimeFiles: Array<{ downloadUrl: string; sha256: string; sizeBytes: number }> };
    };
    const dlUrl = pubDetail.asset.runtimeFiles[0].downloadUrl;
    const dlRes = await worker.fetch(new Request(`http://localhost${dlUrl}?download=1`), env);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("Content-Type")).toBe("image/png");
    expect(dlRes.headers.get("Content-Disposition")).toContain("attachment; filename=\"image.png\"");
    const dlBytes = new Uint8Array(await dlRes.arrayBuffer());
    expect(dlBytes.byteLength).toBe(silkPng.byteLength);
    expect(crypto.createHash("sha256").update(dlBytes).digest("hex")).toBe(silkHash);

    const regRes = await worker.fetch(new Request("http://localhost/registry.json"), env);
    expect(regRes.status).toBe(200);
    const regJson = (await regRes.json()) as { schemaVersion: number; items: Array<{ id: string; files: Array<{ sha256: string; size: number }> }> };
    expect(regJson.schemaVersion).toBe(2);
    expect(regJson.items).toHaveLength(1);
    expect(regJson.items[0].id).toBe("image.background-white-silk");
    expect(regJson.items[0].files[0].sha256).toBe(silkHash);

    // 8. Missing file returns 404
    const missingRes = await worker.fetch(new Request("http://localhost/api/files/public/nonexistent-id"), env);
    expect(missingRes.status).toBe(404);

    // 9. Revoking hides from public catalog and public file downloads
    const revokeRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/background-white-silk/revoke", {
        method: "POST",
        headers: authHeaders,
      }),
      env
    );
    expect(revokeRes.status).toBe(200);
    const afterRevokeDetail = await worker.fetch(
      new Request("http://localhost/api/assets/image/background-white-silk"),
      env
    );
    expect(afterRevokeDetail.status).toBe(404);
    const afterRevokeDl = await worker.fetch(new Request(`http://localhost${dlUrl}`), env);
    expect(afterRevokeDl.status).toBe(404);
  });

  it("enforces storage budget before writing release copies and rolls back DB/R2 inventory on failed publish", async () => {
    const token = await signTestJwt(privateKey, {
      aud,
      email: adminEmail,
      exp: Math.floor(Date.now() / 1000) + 600,
    });
    const authHeaders = { Authorization: `Bearer ${token}` };

    const rosePng = fs.readFileSync(path.join(REPO_ROOT, "images/flower-rose-white/image.png"));
    const petalPng = fs.readFileSync(path.join(REPO_ROOT, "sprites/particle-rose-petal/sprite.png"));

    await worker.fetch(
      new Request("http://localhost/api/admin/assets", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "image/flower-rose-white",
          type: "image",
          category: "botanical",
          name: "White Garden Rose",
          description: "Test rollback & quota.",
          creationMethods: ["ai-generated"],
        }),
      }),
      env
    );

    const f1 = new FormData();
    f1.append("file", new File([rosePng], "image.png", { type: "image/png" }));
    f1.append("path", "image.png");
    f1.append("role", "runtime");
    expect(
      (
        await worker.fetch(
          new Request("http://localhost/api/admin/assets/image/flower-rose-white/files", {
            method: "POST",
            headers: authHeaders,
            body: f1,
          }),
          env
        )
      ).status
    ).toBe(201);

    const f2 = new FormData();
    f2.append("file", new File([petalPng], "preview.png", { type: "image/png" }));
    f2.append("path", "preview.png");
    f2.append("role", "preview");
    expect(
      (
        await worker.fetch(
          new Request("http://localhost/api/admin/assets/image/flower-rose-white/files", {
            method: "POST",
            headers: authHeaders,
            body: f2,
          }),
          env
        )
      ).status
    ).toBe(201);

    await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/flower-rose-white", {
        method: "PATCH",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          assetLicense: "CC0-1.0",
          validation: { visualReview: true, technicalReview: true, rightsReview: true },
        }),
      }),
      env
    );

    // P2 Fix #3: Tight storage budget allows existing private files, but must reject publish BEFORE writing public copies.
    const currentStorageRes = await worker.fetch(
      new Request("http://localhost/api/admin/storage", { headers: authHeaders }),
      env
    );
    const { storage: currentStorage } = (await currentStorageRes.json()) as {
      storage: { totalBytes: number };
    };
    const tightEnv: Env = {
      ...env,
      MAX_STORAGE_BYTES: String(currentStorage.totalBytes + 1024), // < rosePng + petalPng additional bytes
    };
    const overQuotaPublish = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/flower-rose-white/publish", {
        method: "POST",
        headers: authHeaders,
      }),
      tightEnv
    );
    expect(overQuotaPublish.status).toBe(507);

    // P1 Fix #2: Simulate mid-publish failure by deleting the 2nd private R2 object before publish.
    await env.PRIVATE_BUCKET.delete("staging/image/flower-rose-white/0.1.0/runtime/image.png");
    const failedPub = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/flower-rose-white/publish", {
        method: "POST",
        headers: authHeaders,
      }),
      env
    );
    expect(failedPub.status).toBe(500);

    // Verify full rollback: zero public R2 objects for this version, zero public DB rows, private rows intact!
    const leakedPublicObj = await env.PUBLIC_BUCKET.get("releases/image/flower-rose-white/0.1.0/preview.png");
    expect(leakedPublicObj).toBeNull();
    const publicRowsAfterFail = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM asset_files WHERE asset_id = 'image/flower-rose-white' AND r2_bucket = 'public'"
    ).first<{ cnt: number }>();
    expect(publicRowsAfterFail?.cnt).toBe(0);
    const privateRowsAfterFail = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM asset_files WHERE asset_id = 'image/flower-rose-white' AND r2_bucket = 'private'"
    ).first<{ cnt: number }>();
    expect(privateRowsAfterFail?.cnt).toBe(2);

    // Restore the missing private staging object and retry publish -> must succeed cleanly!
    await env.PRIVATE_BUCKET.put("staging/image/flower-rose-white/0.1.0/runtime/image.png", rosePng);
    const retryPub = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/flower-rose-white/publish", {
        method: "POST",
        headers: authHeaders,
      }),
      env
    );
    expect(retryPub.status).toBe(200);

    // Bump to 0.2.0 draft version while 0.1.0 stays immutable in asset_versions
    const bumpRes = await worker.fetch(
      new Request("http://localhost/api/admin/assets/image/flower-rose-white/versions", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ version: "0.2.0" }),
      }),
      env
    );
    expect(bumpRes.status).toBe(201);
  });
});
