import type { Env } from "./env";

export interface AuthContext {
  email: string;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface JwtClaims {
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nbf?: number;
  email?: string;
}

const jwksCache = new Map<string, { fetchedAt: number; keys: JsonWebKey[] }>();
const JWKS_TTL_MS = 5 * 60 * 1000;

function decodeBase64UrlBytes(segment: string): Uint8Array<ArrayBuffer> {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((segment.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart<T>(segment: string): T {
  const bytes = decodeBase64UrlBytes(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

function parseAdminEmails(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
}

/** Key IDs come from unverified tokens, so an unknown one may refresh the key set at most once a minute. */
const JWKS_MIN_REFRESH_MS = 60 * 1000;

async function resolveSigningKeys(env: Env, kid?: string): Promise<JsonWebKey[]> {
  // Local test keys work only in local development, never in a deployed environment.
  if (env.ENVIRONMENT === "local-dev" && env.LOCAL_ACCESS_JWK) {
    const parsed = JSON.parse(env.LOCAL_ACCESS_JWK) as JsonWebKey | { keys: JsonWebKey[] };
    const list = "keys" in parsed && Array.isArray(parsed.keys) ? parsed.keys : [parsed as JsonWebKey];
    return kid ? list.filter((k) => !("kid" in k) || (k as JsonWebKey & { kid?: string }).kid === kid) : list;
  }

  const domain = env.CF_ACCESS_TEAM_DOMAIN?.trim().replace(/\/+$/, "");
  if (!domain) {
    return [];
  }
  const jwksUrl = domain.startsWith("http") ? `${domain}/cdn-cgi/access/certs` : `https://${domain}/cdn-cgi/access/certs`;
  const cached = jwksCache.get(jwksUrl);
  const now = Date.now();
  let keys: JsonWebKey[];
  const hasKey = cached?.keys.some((k) => (k as JsonWebKey & { kid?: string }).kid === kid);
  if (cached && now - cached.fetchedAt < (hasKey ? JWKS_TTL_MS : JWKS_MIN_REFRESH_MS)) {
    keys = cached.keys;
  } else {
    const response = await fetch(jwksUrl, { headers: { accept: "application/json" } });
    if (!response.ok) {
      throw new Error(`Failed to fetch Access JWKS (${response.status})`);
    }
    const payload = (await response.json()) as { keys?: JsonWebKey[] };
    keys = Array.isArray(payload.keys) ? payload.keys : [];
    jwksCache.set(jwksUrl, { fetchedAt: now, keys });
  }
  return kid ? keys.filter((k) => (k as JsonWebKey & { kid?: string }).kid === kid) : keys;
}

function extractJwt(request: Request, env: Env): string | null {
  const cfHeader = request.headers.get("Cf-Access-Jwt-Assertion");
  if (cfHeader && cfHeader.trim()) {
    return cfHeader.trim();
  }
  const authHeader = request.headers.get("Authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    return token || null;
  }
  // Stands in for Cloudflare Access, which turns this cookie into the header above.
  if (env.ENVIRONMENT === "local-dev") {
    return /(?:^|;\s*)CF_Authorization=([\w.-]+)/.exec(request.headers.get("Cookie") ?? "")?.[1] ?? null;
  }
  return null;
}

export async function verifyAdminRequest(request: Request, env: Env): Promise<AuthContext | Response> {
  // Access attaches its header from a cookie, so browsers must prove the request came from this
  // site. Command-line clients send their own credential header instead of an Origin.
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("Origin");
    if (origin ? origin !== new URL(request.url).origin : !request.headers.has("Authorization")) {
      return Response.json({ error: "Cross-origin request rejected" }, { status: 403 });
    }
  }

  const token = extractJwt(request, env);
  if (!token) {
    return Response.json({ error: "Authentication required" }, { status: 401 });
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return Response.json({ error: "Malformed JWT" }, { status: 401 });
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  let header: JwtHeader;
  let claims: JwtClaims;
  try {
    header = decodeJwtPart<JwtHeader>(encodedHeader);
    claims = decodeJwtPart<JwtClaims>(encodedPayload);
  } catch {
    return Response.json({ error: "Invalid JWT encoding" }, { status: 401 });
  }

  if (header.alg !== "RS256") {
    return Response.json({ error: "Unsupported JWT algorithm" }, { status: 401 });
  }

  const expectedAud = env.CF_ACCESS_AUD?.trim();
  if (!expectedAud) {
    return Response.json({ error: "Access audience not configured" }, { status: 503 });
  }

  const allowedAdmins = parseAdminEmails(env.ADMIN_EMAILS);
  if (allowedAdmins.size === 0) {
    return Response.json({ error: "Admin identity allowlist not configured" }, { status: 503 });
  }

  let candidateKeys: JsonWebKey[];
  try {
    candidateKeys = await resolveSigningKeys(env, header.kid);
  } catch {
    return Response.json({ error: "Unable to verify signing keys" }, { status: 503 });
  }
  if (candidateKeys.length === 0) {
    return Response.json({ error: "No matching signing key" }, { status: 401 });
  }

  const signingInput = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
  let signature: Uint8Array<ArrayBuffer>;
  try {
    signature = decodeBase64UrlBytes(encodedSignature);
  } catch {
    return Response.json({ error: "Invalid JWT encoding" }, { status: 401 });
  }
  let signatureValid = false;
  for (const jwk of candidateKeys) {
    try {
      const key = await crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );
      const verified = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signingInput);
      if (verified) {
        signatureValid = true;
        break;
      }
    } catch {
      // Try next key.
    }
  }

  if (!signatureValid) {
    return Response.json({ error: "Invalid JWT signature" }, { status: 401 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp <= nowSec) {
    return Response.json({ error: "JWT expired" }, { status: 401 });
  }
  if (typeof claims.nbf === "number" && claims.nbf > nowSec + 30) {
    return Response.json({ error: "JWT not yet valid" }, { status: 401 });
  }

  const audiences = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : [];
  if (!audiences.includes(expectedAud)) {
    return Response.json({ error: "Invalid JWT audience" }, { status: 403 });
  }

  const domain = env.CF_ACCESS_TEAM_DOMAIN?.trim().replace(/\/+$/, "");
  if (domain) {
    const expectedIssuer = domain.startsWith("http") ? domain : `https://${domain}`;
    if (claims.iss !== expectedIssuer) {
      return Response.json({ error: "Invalid JWT issuer" }, { status: 403 });
    }
  } else if (env.ENVIRONMENT !== "local-dev") {
    return Response.json({ error: "Access issuer not configured" }, { status: 503 });
  }

  const email = claims.email?.trim().toLowerCase();
  if (!email || !allowedAdmins.has(email)) {
    return Response.json({ error: "Forbidden admin identity" }, { status: 403 });
  }

  return { email };
}
