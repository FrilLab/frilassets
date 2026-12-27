import crypto from "node:crypto";

export const LOCAL_ADMIN = "maintainer@localhost.test";
const AUDIENCE = "frilassets-local";

/** Signed test identity for local development. The Worker ignores this key in every deployed environment. */
export function createLocalIdentity(hours = 12) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { aud: AUDIENCE, email: LOCAL_ADMIN, exp: Math.floor(Date.now() / 1000) + hours * 3600 };
  const input = `${encode({ alg: "RS256", kid: "local" })}.${encode(claims)}`;
  return {
    token: `${input}.${crypto.sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url")}`,
    vars: {
      LOCAL_ACCESS_JWK: JSON.stringify({ ...publicKey.export({ format: "jwk" }), kid: "local" }),
      CF_ACCESS_AUD: AUDIENCE,
      ADMIN_EMAILS: LOCAL_ADMIN,
    },
  };
}

export const formatVars = (vars) => Object.entries(vars).map(([key, value]) => `${key}='${value}'\n`).join("");
