// Prepare local development: a test admin identity and the local database. Runs before "npm run dev".
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { REPO, TOKEN_FILE } from "./lib/paths.mjs";
import { createLocalIdentity, formatVars } from "./lib/token.mjs";

const VARS = path.join(REPO, ".dev.vars");
const RENEW_SECONDS = 60 * 60;

function expiresIn(file) {
  if (!fs.existsSync(file) || !fs.existsSync(VARS)) return 0;
  const [, claims] = fs.readFileSync(file, "utf8").split(".");
  return JSON.parse(Buffer.from(claims, "base64url").toString()).exp - Date.now() / 1000;
}

if (expiresIn(TOKEN_FILE) < RENEW_SECONDS) {
  const { token, vars } = createLocalIdentity();
  const kept = fs.existsSync(VARS)
    ? fs.readFileSync(VARS, "utf8").split("\n").filter((line) => line && !Object.keys(vars).some((key) => line.startsWith(`${key}=`)))
    : [];
  fs.writeFileSync(VARS, `${kept.map((line) => `${line}\n`).join("")}${formatVars(vars)}`, { mode: 0o600 });
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
}
execFileSync(path.join(REPO, "node_modules/.bin/wrangler"), ["d1", "migrations", "apply", "DB", "--local"], {
  cwd: REPO,
  stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, CI: "1" },
});
console.log(`Local admin: open /admin and paste the token from ${path.relative(REPO, TOKEN_FILE)}`);
