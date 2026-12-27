// End-to-end check of the built app in throwaway storage: import, review, publish, browse, install, back up, restore.
//   npm run build && npm run test:e2e
// FRILADD_BIN enables the FrilAdd checks. It must trust SSL_CERT_FILE, because the test certificate is not public.
// Releases made here are TEST ONLY. They exist only in the temporary directory and approve nothing.
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { launchBrowser } from "./lib/browser.mjs";
import { createClient } from "./lib/api.mjs";
import { WEB, createCertificates, freePort, migrate, startServer } from "./lib/server.mjs";
import { createLocalIdentity } from "./lib/token.mjs";

const run = promisify(execFile);
const REPO = path.resolve(WEB, "..");
const SHOTS = path.join(REPO, ".work/e2e");
const ENVELOPE = "wedding/wedding-envelope";
const TEST_NOTE = "TEST ONLY: automated local check, not a rights approval";

// Node reads extra certificate authorities only at startup, so the checks run in a child process.
if (!process.env.FRILASSETS_E2E_WORK) {
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "frilassets-e2e-")));
  const { ca } = createCertificates(path.join(directory, "tls"));
  const { status } = spawnSync(process.execPath, [import.meta.filename], {
    stdio: "inherit",
    env: { ...process.env, FRILASSETS_E2E_WORK: directory, NODE_EXTRA_CA_CERTS: ca },
  });
  fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  process.exit(status ?? 1);
}

const work = process.env.FRILASSETS_E2E_WORK;
const tls = (name) => path.join(work, "tls", name);
const certificates = { ca: tls("ca.pem"), cert: tls("leaf.pem"), key: tls("leaf.key") };
const identity = createLocalIdentity(1);
const env = { ...process.env, FRILASSETS_TOKEN: identity.token, SSL_CERT_FILE: certificates.ca };
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const started = Date.now();
const step = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(5)}s  ${text}`);
const start = async (state) => startServer({ state, vars: identity.vars, certificates, port: await freePort(), inspectorPort: await freePort() });
fs.mkdirSync(SHOTS, { recursive: true });

/** Storage location Wrangler uses for a configuration file in its own directory. */
function createEnvironment(name) {
  const directory = path.join(work, name);
  fs.mkdirSync(path.join(directory, ".wrangler"), { recursive: true });
  fs.copyFileSync(path.join(WEB, "wrangler.jsonc"), path.join(directory, "wrangler.jsonc"));
  return { config: path.join(directory, "wrangler.jsonc"), state: path.join(directory, ".wrangler/state") };
}

const original = createEnvironment("original");
migrate(original.state);
const server = await start(original.state);
const client = createClient(server.origin, identity.token);
const get = async (url) => {
  const response = await fetch(new URL(url, server.origin));
  assert.equal(response.status, 200, url);
  return response;
};

async function importEverything() {
  const { stdout } = await run(process.execPath, [path.join(WEB, "scripts/import-packages.mjs"), "--url", server.origin, "--json"], { env, maxBuffer: 1e7 });
  const report = JSON.parse(stdout);
  assert.ok(report.every((entry) => entry.state === "verified"));
  assert.deepEqual((await (await get("/api/assets")).json()).assets, [], "imported drafts must stay private");
  step(`Imported ${report.length} packages (${report.reduce((sum, entry) => sum + entry.bytes, 0)} bytes): bytes, roles and fields match, nothing public`);
}

/** The repository envelope has no license decision, so the platform must refuse it. */
async function checkEnvelopeGate() {
  const asset = await client.json("GET", `assets/${ENVELOPE}`);
  const approval = { revision: asset.revision, visual: true, technical: true, rights: true, note: TEST_NOTE };
  await assert.rejects(client.json("POST", `assets/${ENVELOPE}/publish`, approval), /422/);
  assert.equal((await fetch(`${server.origin}/api/assets/${ENVELOPE}`)).status, 404);
  step(`Wedding Envelope is blocked as imported: ${asset.blockers.join(" ")}`);
  await client.json("PATCH", `assets/${ENVELOPE}`, { assetLicense: "CC0-1.0" });
}

async function checkAccessibility(page, name) {
  const { nodes } = await page.cdp("Accessibility.getFullAXTree");
  const unnamed = nodes.filter((node) => !node.ignored && ["button", "link", "textbox", "combobox", "checkbox", "searchbox", "image"].includes(node.role?.value) && !node.name?.value);
  assert.deepEqual(unnamed.map((node) => node.role.value), [], `${name}: every control needs a name`);
  assert.equal(await page.evaluate("document.querySelectorAll('h1').length"), 1, `${name}: one main heading`);
  assert.equal(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), true, `${name}: no horizontal scrolling`);
}

async function maintainerFlow(browser) {
  const page = await browser.openPage();
  await page.viewport(1280, 900);
  await page.theme("light");
  await page.goto(`${server.origin}/admin`);
  await page.see("Maintainer sign-in");
  page.errors.length = 0; // The rejected first session check is expected.
  await page.type("Local admin token", identity.token);
  await page.click("Sign in");
  await page.see("Assets");
  await page.screenshot(path.join(SHOTS, "admin-list.png"));

  // Publish the envelope through the interface, the way a maintainer would.
  await page.type("Search assets", "envelope");
  await page.click("Wedding Envelope");
  await page.see("I inspected the preview");
  await checkAccessibility(page, "editor");
  await page.screenshot(path.join(SHOTS, "admin-editor.png"), true);
  for (const text of ["I inspected", "I tested", "FrilLab may publish"]) await page.click(text);
  await page.type("Evidence for the rights review", TEST_NOTE);
  await page.click("Publish 0.1.0");
  await page.see("Version 0.1.0 is public");

  // Register a new asset from a file.
  await page.click("All assets");
  await page.click("New asset");
  await page.type("Name", "Test Rose");
  await page.type("Description", "A white rose used only by this test.");
  await page.choose("Category", "botanical");
  await page.click("Create draft");
  await page.see("image/test-rose");
  await page.attach("input[type=file][multiple]", [path.join(REPO, "images/flower-rose-white/image.png")]);
  await page.waitFor("document.body.innerText.includes('Choose a license.') && document.body.innerText.includes('image.png')");
  await page.choose("License", "CC0-1.0");
  await page.click("AI generated");
  await page.type("Where it came from", "Test copy");
  await page.type("Tags", "rose, white");
  await page.click("Save details");
  await page.see("I inspected the preview");
  for (const text of ["I inspected", "I tested", "FrilLab may publish"]) await page.click(text);
  await page.type("Evidence for the rights review", TEST_NOTE);
  await page.click("Publish 0.1.0");
  await page.see("Version 0.1.0 is public");
  await checkAccessibility(page, "released editor");
  assert.deepEqual(page.errors, []);
  step("Admin interface: signed in, published the envelope, created and published a new image");
}

async function visitorFlow(browser) {
  const page = await browser.openPage();
  await page.viewport(1280, 900);
  await page.theme("light");
  await page.goto(`${server.origin}/`);
  await page.waitFor("[...document.images].length > 1 && [...document.images].every((image) => image.complete && image.naturalWidth)");
  await checkAccessibility(page, "catalog");
  await page.screenshot(path.join(SHOTS, "catalog.png"));
  await page.type("Search assets", "paper envel");
  await page.waitFor("document.querySelectorAll('main a h2').length === 1 && location.search === '?q=paper+envel'");
  await page.click("Wedding Envelope");
  await page.see("Install with FrilAdd");
  assert.ok(!page.requests.some((url) => url.endsWith(".glb")), "the model must not load before it is requested");
  await checkAccessibility(page, "asset");
  await page.screenshot(path.join(SHOTS, "asset.png"), true);
  await page.click("View in 3D");
  await page.waitFor("!!document.querySelector('canvas') && document.body.innerText.includes('Reset view')");
  await new Promise((resolve) => setTimeout(resolve, 500));
  await page.screenshot(path.join(SHOTS, "asset-3d.png"));
  await page.evaluate("history.back()");
  await page.waitFor("location.search === '?q=paper+envel' && document.querySelector('input[type=search]').value === 'paper envel'");
  await page.waitFor("!document.querySelector('canvas')");

  await page.type("Search assets", "zzz");
  await page.see("No matching assets");
  await page.theme("dark");
  await page.viewport(360, 740, true);
  await page.goto(`${server.origin}/`);
  await checkAccessibility(page, "mobile catalog");
  await page.screenshot(path.join(SHOTS, "mobile-dark.png"));
  await page.goto(`${server.origin}/assets/${ENVELOPE}`);
  await checkAccessibility(page, "mobile asset");
  await page.screenshot(path.join(SHOTS, "mobile-asset-dark.png"), true);
  assert.deepEqual(page.errors, []);

  // The page stays useful when the model cannot load.
  await page.cdp("Network.setBlockedURLs", { urls: ["*.glb"] });
  await page.click("View in 3D");
  await page.see("The 3D view could not open here");
  assert.equal(await page.evaluate("!!document.querySelector('main article img')"), true);
  step(`Visitor pages: search, 3D view, back, mobile, dark mode and viewer failure work (screenshots in ${path.relative(REPO, SHOTS)})`);
}

async function friladdFlow(firstRegistry) {
  const binary = process.env.FRILADD_BIN;
  if (!binary) return step("SKIPPED FrilAdd checks: set FRILADD_BIN");
  const project = path.join(work, "consumer");
  const home = path.join(work, "home");
  for (const directory of [project, home]) fs.mkdirSync(directory);
  const cli = (args, expected = 0) => {
    const result = spawnSync(binary, args, { cwd: project, encoding: "utf8", env: { PATH: process.env.PATH, HOME: home, SSL_CERT_FILE: certificates.ca } });
    assert.equal(result.status === 0, expected === 0, `friladd ${args.join(" ")}
${result.stdout}${result.stderr}`);
    return result.stdout + result.stderr;
  };
  const item = ENVELOPE.replace("/", ".");
  const registry = ["--registry", firstRegistry];
  const model = path.join(project, "public/frilassets", ENVELOPE, "model.glb");
  const glb = fs.readFileSync(path.join(REPO, "assets", ENVELOPE, "model.glb"));

  step(cli(["--version"]).trim());
  cli(["registry", "verify", "--registry", firstRegistry]);
  assert.match(cli(["search", "envelope", ...registry]), /wedding\.wedding-envelope/);
  assert.match(cli(["info", item, ...registry]), /CC0-1\.0/);
  JSON.parse(cli(["info", item, ...registry, "--json"]));
  cli(["add", item, ...registry, "--dry-run"]);
  assert.ok(!fs.existsSync(model), "a dry run must not write files");
  cli(["add", item, ...registry, "--managed"]);
  assert.ok(fs.readFileSync(model).equals(glb), "installed bytes must equal the repository GLB");
  cli(["status", "--check"]);
  fs.appendFileSync(model, "changed");
  cli(["status", "--check"], 1);
  cli(["remove", item], 1);
  assert.ok(fs.existsSync(model), "a modified file must be kept");
  fs.rmSync(model);

  // Publish a new version, then restore the old one from its own snapshot.
  await client.json("POST", `assets/${ENVELOPE}/versions`, { version: "0.1.1" });
  const draft = await client.json("PATCH", `assets/${ENVELOPE}`, { description: "Second test version." });
  await client.json("POST", `assets/${ENVELOPE}/publish`, { revision: draft.revision, visual: true, technical: true, rights: true, note: TEST_NOTE });
  cli(["restore"]);
  assert.ok(fs.readFileSync(model).equals(glb), "restore must use the locked snapshot");
  const latest = new URL((await fetch(`${server.origin}/registry.json`, { redirect: "manual" })).headers.get("location"), server.origin).href;
  assert.notEqual(latest, firstRegistry);
  cli(["update", item, "--registry", latest]);
  assert.match(cli(["installed", "--json"]), /0\.1\.1/);
  cli(["status", "--check"]);

  // An unmanaged file in the way must not be overwritten.
  const image = path.join(project, "public/frilassets/image/test-rose/image.png");
  fs.mkdirSync(path.dirname(image), { recursive: true });
  fs.writeFileSync(image, "mine");
  cli(["add", "image.test-rose", "--registry", latest, "--managed"], 1);
  assert.equal(fs.readFileSync(image, "utf8"), "mine");
  // The moving address redirects within the same origin.
  cli(["registry", "verify", "--registry", `${server.origin}/registry.json`]);
  step("FrilAdd over HTTPS: verify, search, info, dry run, managed install, change detection, conflict protection, exact restore and update");
}

/** The edge cache must serve repeated reads and must never store private or missing pages. */
async function checkCache() {
  const url = `/api/assets?q=cache-${Date.now()}`;
  const first = await get(url);
  await first.text();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal((await get(url)).headers.get("cf-cache-status"), "HIT");
  const admin = () => client.request("GET", "session");
  await (await admin()).text();
  assert.equal((await admin()).headers.get("cf-cache-status"), null);
  step("Edge cache: repeated public search served from cache, admin responses never stored");
}

async function recoveryDrill() {
  const backup = path.join(work, "backup");
  const script = path.join(WEB, "scripts/backup.mjs");
  await run(process.execPath, [script, "save", backup, "--url", server.origin, "--config", original.config], { env });
  const second = createEnvironment("restored");
  const { stdout } = await run(process.execPath, [script, "restore", backup, "--config", second.config], { env });
  await assert.rejects(run(process.execPath, [script, "restore", backup, "--config", second.config], { env }), /not empty/);
  const restored = await start(second.state);
  try {
    const registry = await (await get("/registry.json")).text();
    assert.equal(await (await fetch(`${restored.origin}/registry.json`)).text(), registry);
    const files = JSON.parse(registry).items.flatMap((item) => item.files);
    for (const file of files) {
      const response = await fetch(`${restored.origin}/${file.source}`);
      assert.equal(sha256(Buffer.from(await response.arrayBuffer())), file.sha256, file.source);
    }
    const list = (origin) => createClient(origin, identity.token).json("GET", "assets");
    assert.deepEqual(await list(restored.origin), await list(server.origin));
    step(`Recovery drill: ${stdout.trim()}; registry, ${files.length} published files and all drafts match the original`);
  } finally {
    restored.stop();
  }
  // Same situation as a change between the export and the downloads: an older database, and an object that is gone.
  await client.json("DELETE", "assets/sprite/particle-rose-petal/files/source/original.jpg");
  const incomplete = path.join(work, "incomplete");
  await assert.rejects(
    run(process.execPath, [script, "save", incomplete, "--url", server.origin, "--config", second.config], { env }),
    /changed during the backup/
  );
  assert.ok(!fs.existsSync(path.join(incomplete, "inventory.json")), "a failed backup must not look complete");
  await assert.rejects(run(process.execPath, [script, "restore", incomplete, "--config", second.config], { env }));
  step("Backup refuses to finish when a needed object disappeared meanwhile");
}

let failed = false;
const browser = await launchBrowser(path.join(work, "chrome"));
try {
  await importEverything();
  await checkEnvelopeGate();
  await maintainerFlow(browser);
  const first = new URL((await fetch(`${server.origin}/registry.json`, { redirect: "manual" })).headers.get("location"), server.origin).href;
  await visitorFlow(browser);
  await friladdFlow(first);
  await checkCache();
  await recoveryDrill();
  step("All checks passed");
} catch (error) {
  failed = true;
  console.error(error, server.log().split("\n").filter((line) => /error/i.test(line)).slice(-10).join("\n"));
} finally {
  await browser.close();
  server.stop();
}
process.exit(failed ? 1 : 0);
