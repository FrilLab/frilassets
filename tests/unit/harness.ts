import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPlatformProxy } from "wrangler";
import type { AdminAsset } from "../../src/types/assets";
import type { Env } from "../../src/lib/platform/env";
import { publicDetail } from "../../src/lib/platform/catalog";
import { bufferedBucket } from "../../src/lib/platform/dev-bindings";
import { createWorker, type PageRenderer } from "../../src/lib/platform/worker";

export const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
export const ORIGIN = "http://localhost";
export const ADMIN = "maintainer@example.test";
export const AUD = "test-audience";

const base64url = (value: string | Uint8Array) => Buffer.from(value).toString("base64url");
export const sha256 = (bytes: Uint8Array | string) => crypto.createHash("sha256").update(bytes).digest("hex");

const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
export const PUBLIC_JWK = { ...keys.publicKey.export({ format: "jwk" }), kid: "test-key" };

export function token(claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}): string {
  const now = Math.floor(Date.now() / 1000);
  const input = [
    base64url(JSON.stringify({ alg: "RS256", kid: "test-key", ...header })),
    base64url(JSON.stringify({ aud: AUD, email: ADMIN, exp: now + 300, ...claims })),
  ].join(".");
  return `${input}.${base64url(crypto.sign("RSA-SHA256", Buffer.from(input), keys.privateKey))}`;
}

/** 1×1 transparent PNG with an optional trailing text chunk, to get distinct valid files. */
export function png(label = ""): Buffer {
  const base = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64"
  );
  if (!label) return base;
  const data = Buffer.from(`Comment\0${label}`);
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write("tEXt", 4, "ascii");
  data.copy(chunk, 8);
  return Buffer.concat([base.subarray(0, -12), chunk, base.subarray(-12)]);
}

/** Node has no edge cache. The end-to-end check covers it with the real runtime. */
Object.assign(globalThis, { caches: { default: { match: async () => undefined, put: async () => undefined } } });
/**
 * Pages need the Next.js build, so the end-to-end check covers their content. This stand-in keeps the received
 * request and decides whether an asset page exists with the same lookup as src/app.
 */
export const pageRequests: Request[] = [];
const renderPage: PageRenderer = async (request, env) => {
  pageRequests.push(request);
  const id = /^\/assets\/([^/]+\/[^/]+)$/.exec(new URL(request.url).pathname)?.[1];
  const exists = !id || (await publicDetail(env, id)) !== null;
  return new Response("page", { status: exists ? 200 : 404, headers: { "Content-Type": "text/html" } });
};
const worker = createWorker(renderPage);
export const workerFetch = (request: Request, env: Env) =>
  worker.fetch(request, env, { waitUntil: () => undefined, passThroughOnException: () => undefined } as unknown as ExecutionContext);

export interface Harness {
  env: Env;
  dispose: () => Promise<void>;
  /** Raw request against the Worker. */
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** Authenticated admin call. Throws unless the status matches. */
  admin: <T = AdminAsset>(method: string, url: string, body?: unknown, status?: number) => Promise<T>;
  upload: (id: string, file: string, bytes: Uint8Array, query?: string, status?: number) => Promise<AdminAsset>;
  draft: (id: string, fields?: Record<string, unknown>) => Promise<AdminAsset>;
  publish: (id: string, status?: number) => Promise<AdminAsset>;
}

export async function createHarness(overrides: Partial<Env> = {}): Promise<Harness> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "frilassets-test-"));
  const platform = await getPlatformProxy({ configPath: path.join(REPO_ROOT, "wrangler.jsonc"), persist: { path: directory } });
  const bindings = platform.env as unknown as Env;
  const env: Env = {
    ...bindings,
    PRIVATE_BUCKET: bufferedBucket(bindings.PRIVATE_BUCKET),
    PUBLIC_BUCKET: bufferedBucket(bindings.PUBLIC_BUCKET),
    ENVIRONMENT: "local-dev",
    MAX_STORAGE_BYTES: String(1024 * 1024 * 1024),
    CF_ACCESS_AUD: AUD,
    ADMIN_EMAILS: ADMIN,
    LOCAL_ACCESS_JWK: JSON.stringify(PUBLIC_JWK),
    ...overrides,
  };
  const migrations = path.join(REPO_ROOT, "migrations");
  const migration = fs.readdirSync(migrations).sort().map((name) => fs.readFileSync(path.join(migrations, name), "utf8")).join("\n").replace(/^\s*--.*$/gm, "");
  await env.DB.batch(migration.split(";").filter((sql) => sql.trim()).map((sql) => env.DB.prepare(sql)));
  const call = (url: string, init?: RequestInit) => workerFetch(new Request(ORIGIN + url, init), env);
  const expectStatus = async (response: Response, status: number, label: string) => {
    if (response.status !== status) throw new Error(`${label}: ${response.status} ${await response.text()}`);
    return response.json();
  };
  const admin: Harness["admin"] = async (method, url, body, status = 200) =>
    (await expectStatus(
      await call(`/api/admin/${url}`, {
        method,
        headers: { Authorization: `Bearer ${token()}` },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      status,
      `${method} ${url}`
    )) as never;
  const upload: Harness["upload"] = async (id, file, bytes, query = "", status = 200) =>
    (await expectStatus(
      await call(`/api/admin/assets/${id}/files/${file}?${query}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token()}`, "X-Content-SHA256": sha256(bytes), "Content-Length": String(bytes.length) },
        body: new Uint8Array(bytes),
      }),
      status,
      `upload ${file}`
    )) as AdminAsset;
  const draft: Harness["draft"] = (id, fields = {}) =>
    admin("POST", "assets", {
      id, type: "image", category: "botanical", name: `Test ${id}`, description: "A test asset.", version: "1.0.0",
      assetLicense: "CC0-1.0", creationMethods: ["handmade"], provenance: [{ type: "handmade", notes: "Test data" }], ...fields,
    }, 201);
  const publish: Harness["publish"] = async (id, status = 200) => {
    const { revision } = await admin("GET", `assets/${id}`);
    return admin("POST", `assets/${id}/publish`, { revision, visual: true, technical: true, rights: true, note: "Test evidence" }, status);
  };
  return {
    env, fetch: call, admin, upload, draft, publish,
    dispose: async () => {
      await platform.dispose();
      fs.rmSync(directory, { recursive: true, force: true });
    },
  };
}
