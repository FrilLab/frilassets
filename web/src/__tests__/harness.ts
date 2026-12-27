import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPlatformProxy } from "wrangler";
import type { AdminAsset } from "../shared/types";
import type { Env } from "../worker/env";
import worker from "../worker/index";

export const WEB_ROOT = path.resolve(import.meta.dirname, "../..");
export const REPO_ROOT = path.resolve(WEB_ROOT, "..");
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

/** The Node proxy cannot tell R2 the length of a stream, which a deployed Worker can. */
const wrapBucket = (bucket: R2Bucket) =>
  ({
    head: (key: string) => bucket.head(key),
    get: (key: string, options?: R2GetOptions) => bucket.get(key, options),
    list: (options?: R2ListOptions) => bucket.list(options),
    delete: (keys: string | string[]) => bucket.delete(keys),
    put: async (key: string, value: ReadableStream | string, options?: R2PutOptions) =>
      bucket.put(key, typeof value === "string" ? value : await new Response(value).arrayBuffer(), options),
  }) as unknown as R2Bucket;

export async function createHarness(overrides: Partial<Env> = {}): Promise<Harness> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "frilassets-test-"));
  const platform = await getPlatformProxy({ configPath: path.join(WEB_ROOT, "wrangler.jsonc"), persist: { path: directory } });
  const shell = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
  const bindings = platform.env as unknown as Env;
  const env: Env = {
    ...bindings,
    PRIVATE_BUCKET: wrapBucket(bindings.PRIVATE_BUCKET),
    PUBLIC_BUCKET: wrapBucket(bindings.PUBLIC_BUCKET),
    ASSETS: { fetch: async () => new Response(shell) } as unknown as Fetcher,
    ENVIRONMENT: "local-dev",
    MAX_STORAGE_BYTES: String(1024 * 1024 * 1024),
    CF_ACCESS_AUD: AUD,
    ADMIN_EMAILS: ADMIN,
    LOCAL_ACCESS_JWK: JSON.stringify(PUBLIC_JWK),
    ...overrides,
  };
  const migration = fs.readFileSync(path.join(WEB_ROOT, "migrations/0001_initial.sql"), "utf8").replace(/^\s*--.*$/gm, "");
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
