import { afterAll, beforeAll, expect, it } from "vitest";
import { ADMIN, ORIGIN, PUBLIC_JWK, createHarness, token, workerFetch, type Harness } from "./harness";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.dispose());

const session = (jwt?: string) => h.fetch("/api/admin/session", jwt ? { headers: { Authorization: `Bearer ${jwt}` } } : {});

it("requires a valid token on every admin route", async () => {
  for (const [method, url] of [
    ["GET", "session"], ["GET", "assets"], ["POST", "assets"], ["GET", "assets/image/a"], ["PATCH", "assets/image/a"],
    ["DELETE", "assets/image/a"], ["PUT", "assets/image/a/files/x.png"], ["POST", "assets/image/a/publish"],
    ["POST", "assets/image/a/status"], ["GET", "files/image/a/1.0.0/x.png"], ["GET", `blobs/private/${"0".repeat(64)}`], ["POST", "reconcile"], ["GET", "unknown"],
  ]) {
    const response = await h.fetch(`/api/admin/${url}`, { method, headers: { Origin: ORIGIN } });
    expect(response.status, `${method} ${url}`).toBe(401);
  }
});

it("checks signature, algorithm, expiry, audience and identity", async () => {
  expect((await session(token())).status).toBe(200);
  const [header, , signature] = token().split(".");
  const forged = Buffer.from(JSON.stringify({ aud: "test-audience", email: ADMIN, exp: 9999999999 })).toString("base64url");
  expect((await session(`${header}.${forged}.${signature}`)).status).toBe(401);
  expect((await session(`${header}.${forged}.%%%`)).status).toBe(401);
  expect((await session(token({}, { alg: "none" }))).status).toBe(401);
  expect((await session(token({}, { kid: "other" }))).status).toBe(401);
  expect((await session(token({ exp: 1 }))).status).toBe(401);
  expect((await session(token({ nbf: 9999999999 }))).status).toBe(401);
  expect((await session(token({ aud: "other" }))).status).toBe(403);
  expect((await session(token({ email: "someone@example.test" }))).status).toBe(403);
});

it("rejects cross-site writes and cookie-only writes without an Origin", async () => {
  const post = (headers: Record<string, string>) => h.fetch("/api/admin/reconcile", { method: "POST", headers });
  expect((await post({ Origin: "https://evil.test", "Cf-Access-Jwt-Assertion": token() })).status).toBe(403);
  expect((await post({ Origin: "null", "Cf-Access-Jwt-Assertion": token() })).status).toBe(403);
  expect((await post({ "Cf-Access-Jwt-Assertion": token() })).status).toBe(403);
  expect((await post({ Origin: ORIGIN, "Cf-Access-Jwt-Assertion": token() })).status).toBe(200);
  expect((await post({ Authorization: `Bearer ${token()}` })).status).toBe(200);
});

it("never accepts the local key or cookie outside local development", async () => {
  for (const ENVIRONMENT of ["preview", "production"]) {
    const env = { ...h.env, ENVIRONMENT };
    const call = (headers: Record<string, string>) => workerFetch(new Request(`${ORIGIN}/api/admin/session`, { headers }), env);
    expect((await call({ Authorization: `Bearer ${token()}` })).status).toBe(401);
    expect((await call({ Cookie: `CF_Authorization=${token()}` })).status).toBe(401);
  }
  expect((await h.fetch("/api/admin/session", { headers: { Cookie: `a=b; CF_Authorization=${token()}` } })).status).toBe(200);
});

it("verifies the Access issuer and limits key refreshes", async () => {
  const env = { ...h.env, ENVIRONMENT: "production", CF_ACCESS_TEAM_DOMAIN: "team.example.test" };
  const real = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async (url) => {
    expect(String(url)).toBe("https://team.example.test/cdn-cgi/access/certs");
    requests += 1;
    return Response.json({ keys: [PUBLIC_JWK] });
  };
  try {
    const call = (jwt: string) => workerFetch(new Request(`${ORIGIN}/api/admin/session`, { headers: { "Cf-Access-Jwt-Assertion": jwt } }), env);
    expect((await call(token({ iss: "https://team.example.test" }))).status).toBe(200);
    expect((await call(token({ iss: "https://other.example.test" }))).status).toBe(403);
    expect((await call(token())).status).toBe(403);
    for (let index = 0; index < 5; index += 1) expect((await call(token({}, { kid: `random-${index}` }))).status).toBe(401);
    expect(requests).toBe(1);
  } finally {
    globalThis.fetch = real;
  }
});
