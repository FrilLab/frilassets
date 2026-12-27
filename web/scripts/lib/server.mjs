import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { formatVars } from "./token.mjs";

export const WEB = path.resolve(import.meta.dirname, "../..");
export const WRANGLER = path.join(WEB, "node_modules/.bin/wrangler");
const CONFIG = ["--config", path.join(WEB, "wrangler.jsonc")];

export const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer().once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Throwaway certificate authority and localhost certificate. Nothing is added to the system trust store. */
export function createCertificates(directory) {
  fs.mkdirSync(directory, { recursive: true });
  const file = (name) => path.join(directory, name);
  const openssl = (...args) => execFileSync("openssl", args, { stdio: "pipe" });
  fs.writeFileSync(file("ca.cnf"), "[req]\ndistinguished_name=dn\nx509_extensions=ca\nprompt=no\n[dn]\nCN=FrilAssets test CA\n[ca]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\n");
  fs.writeFileSync(file("leaf.ext"), "basicConstraints=CA:FALSE\nsubjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\nkeyUsage=digitalSignature,keyEncipherment\n");
  openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-config", file("ca.cnf"), "-keyout", file("ca.key"), "-out", file("ca.pem"));
  openssl("req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=localhost", "-keyout", file("leaf.key"), "-out", file("leaf.csr"));
  openssl("x509", "-req", "-in", file("leaf.csr"), "-CA", file("ca.pem"), "-CAkey", file("ca.key"), "-CAcreateserial", "-days", "2", "-extfile", file("leaf.ext"), "-out", file("leaf.pem"));
  return { ca: file("ca.pem"), cert: file("leaf.pem"), key: file("leaf.key") };
}

export const migrate = (state) =>
  execFileSync(WRANGLER, ["d1", "migrations", "apply", "DB", "--local", "--persist-to", state, ...CONFIG], { stdio: "pipe", env: { ...process.env, CI: "1" } });

/** Start the built app with isolated storage. */
export async function startServer({ state, vars, certificates, port, inspectorPort }) {
  const envFile = `${state}.vars`;
  fs.writeFileSync(envFile, formatVars(vars), { mode: 0o600 });
  const child = spawn(WRANGLER, [
    "dev", ...CONFIG, "--port", String(port), "--inspector-port", String(inspectorPort), "--persist-to", state, "--env-file", envFile,
    "--local-protocol", "https", "--https-key-path", certificates.key, "--https-cert-path", certificates.cert,
  ], { stdio: "pipe", detached: true, env: { ...process.env, CI: "1" } });
  let log = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (log += data));
  const stop = () => {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // Already stopped.
    }
  };
  process.once("exit", stop);
  const origin = `https://localhost:${port}`;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (child.exitCode !== null) break;
    const response = await fetch(`${origin}/api/health`).catch(() => null);
    if (response?.ok) return { origin, stop, log: () => log };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  stop();
  throw new Error(`The server did not start:\n${log}`);
}
