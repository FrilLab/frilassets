// End-to-end check of the built app in throwaway storage: import, review, publish, browse, install, back up, restore.
//   npm run build && npm run test:e2e
// FrilAdd installs from a downloaded copy of the registry, because it refuses the test certificate.
// Set FRILADD_BIN to a build that trusts SSL_CERT_FILE to install over HTTPS instead.
// Releases made here are TEST ONLY. They exist only in the temporary directory and approve nothing.
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { createClient } from "../../scripts/lib/api.mjs";
import { REPO } from "../../scripts/lib/paths.mjs";
import { createCertificates, freePort, migrate, startServer } from "../../scripts/lib/server.mjs";
import { createLocalIdentity } from "../../scripts/lib/token.mjs";
import { launchBrowser } from "./browser.mjs";

const run = promisify(execFile);
const SHOTS = path.join(REPO, ".work/e2e");
const ENVELOPE = "wedding/wedding-envelope";
const HOSTILE = "image/hostile-name";
const FRILADD = "friladd@0.2.4";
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
  fs.copyFileSync(path.join(REPO, "wrangler.jsonc"), path.join(directory, "wrangler.jsonc"));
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
  const { stdout } = await run(process.execPath, [path.join(REPO, "scripts/import-packages.mjs"), "--url", server.origin, "--json"], { env, maxBuffer: 1e7 });
  const report = JSON.parse(stdout);
  assert.ok(report.every((entry) => entry.state === "verified"));
  assert.deepEqual((await (await get("/api/assets")).json()).assets, [], "imported drafts must stay private");
  step(`Imported ${report.length} packages (${report.reduce((sum, entry) => sum + entry.bytes, 0)} bytes): bytes, roles and fields match, nothing public`);
}

/** Import approves nothing. A release needs a license and an approval of every review. */
async function checkEnvelopeGate() {
  const imported = await client.json("GET", `assets/${ENVELOPE}`);
  const approve = (revision, rights) => client.json("POST", `assets/${ENVELOPE}/publish`, { revision, visual: true, technical: true, rights, note: TEST_NOTE });
  assert.equal(imported.manifest.assetLicense, "CC0-1.0");
  await assert.rejects(approve(imported.revision, false), /4\d\d/, "every review must be approved");
  const asset = await client.json("PATCH", `assets/${ENVELOPE}`, { assetLicense: null });
  assert.deepEqual(asset.blockers, ["Choose a license."]);
  await assert.rejects(approve(asset.revision, true), /422/);
  assert.equal((await fetch(`${server.origin}/api/assets/${ENVELOPE}`)).status, 404);
  await client.json("PATCH", `assets/${ENVELOPE}`, { assetLicense: "CC0-1.0" });
  step("Release gate: an imported asset without a license or without approval is refused");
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
  assert.equal(await page.evaluate("document.querySelector('meta[name=robots]').content"), "noindex");
  await page.type("Local admin token", identity.token);
  await page.click("Sign in");
  await page.see("image/flower-rose-white");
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
  await page.waitFor("location.pathname === '/admin'");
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

/** Asset text is untrusted, so one published asset tries to break out of the page. */
async function publishHostileAsset() {
  await client.json("POST", "assets", {
    id: HOSTILE, type: "image", category: "botanical", name: 'White "Rose" </script><script>alert(1)</script>', description: "Ivory petals & $& stem.",
    version: "1.0.0", assetLicense: "CC0-1.0", creationMethods: ["handmade"], provenance: [{ type: "handmade", notes: "Test data" }], tags: ["rose"],
  });
  const bytes = fs.readFileSync(path.join(REPO, "images/flower-rose-white/image.png"));
  const upload = await client.request("PUT", `assets/${HOSTILE}/files/image.png?role=runtime`, { body: bytes, headers: { "X-Content-SHA256": sha256(bytes) } });
  const { revision } = await upload.json();
  await client.json("POST", `assets/${HOSTILE}/publish`, { revision, visual: true, technical: true, rights: true, note: TEST_NOTE });
}

/** What search engines and visitors without JavaScript receive. */
async function checkPages() {
  const open = async (url, headers = {}) => {
    const response = await fetch(`${server.origin}${url}`, { headers });
    return { response, status: response.status, html: await response.text() };
  };
  const { response, status, html } = await open(`/assets/${HOSTILE}`);
  assert.equal(status, 200);
  assert.ok(!html.includes("<script>alert(1)"), "asset text must stay text");
  assert.ok(html.includes(`<link rel="canonical" href="${server.origin}/assets/${HOSTILE}"`));
  assert.match(html, /<h1[^>]*>White &quot;Rose&quot; &lt;\/script&gt;/);
  assert.ok(html.includes("Ivory petals &amp; $&amp; stem."));
  assert.match(html, /<meta property="og:image" content="https:[^"]+\/files\/image\/hostile-name\/1\.0\.0\/image\.png"/);
  const data = JSON.parse(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(html)[1]);
  assert.equal(data["@type"], "ImageObject");
  assert.equal(data.version, "1.0.0");
  assert.equal(data.license, "https://creativecommons.org/publicdomain/zero/1.0/");
  const policy = response.headers.get("content-security-policy");
  const nonce = /'nonce-([^']+)'/.exec(policy)[1];
  assert.ok(policy.includes("default-src 'none'") && !/script-src[^;]*unsafe/.test(policy));
  const scripts = [...html.matchAll(/<script(?![^>]*ld\+json)[^>]*>/g)].map(([tag]) => tag);
  assert.ok(scripts.length > 0 && scripts.every((tag) => tag.includes(`nonce="${nonce}"`)), "every script carries the nonce of its response");

  const home = await open("/");
  assert.ok(home.html.includes(`href="/assets/${HOSTILE}"`) && home.html.includes('<html lang="en"'));
  const titles = new Set();
  for (const url of ["/", "/assets", "/collections", "/about", `/assets/${HOSTILE}`, `/assets/${ENVELOPE}`]) {
    const page = await open(url);
    titles.add(/<title>(.*?)<\/title>/.exec(page.html)[1]);
    assert.match(page.html, /<meta name="description" content="[^"]{20,}"/, url);
    assert.ok(page.html.includes('rel="canonical"') && !page.html.includes('content="noindex'), `${url} can be indexed`);
  }
  assert.equal(titles.size, 6, "every page has its own title");
  for (const url of ["/assets?q=rose", "/assets?sort=name", "/assets?pageSize=24", "/admin", "/nope"]) assert.match((await open(url)).html, /name="robots" content="noindex/, url);
  for (const url of ["/nope", "/assets/image/none", "/assets/icon/security-shield", "/assets/a/b/c", "/assets/image/none/", "/collections/none", `/assets/${HOSTILE}?version=9.9.9`, "/_next/image?url=%2Ffavicon.svg&w=64&q=75"]) {
    assert.equal((await fetch(`${server.origin}${url}`)).status, 404, url);
  }
  // A draft must not leak through the page data that Next.js sends to the browser either.
  const flight = await open("/assets/icon/security-shield", { RSC: "1" });
  assert.ok(!flight.html.includes("keyhole"), "draft details stay private");

  const list = await open("/assets?type=model&q=paper");
  assert.ok(list.html.includes(`href="/assets/${ENVELOPE}"`) && !list.html.includes(`href="/assets/${HOSTILE}"`));
  const korean = await open("/assets", { Cookie: "locale=ko" });
  assert.ok(korean.html.includes('<html lang="ko"') && korean.html.includes("에셋 둘러보기"));
  assert.ok((await open("/assets", { Cookie: "locale=xx" })).html.includes('<html lang="en"'));

  const asset = await (await get(`/api/assets/${ENVELOPE}`)).json();
  const model = asset.files.find((file) => file.path === "model.glb");
  const download = await get(`${model.url}?download`);
  assert.match(download.headers.get("content-disposition"), /^attachment; filename="model\.glb"$/);
  assert.equal(sha256(Buffer.from(await download.arrayBuffer())), sha256(fs.readFileSync(path.join(REPO, "assets", ENVELOPE, "model.glb"))));
  step("Pages: metadata, structured data, escaping, script nonces, 404s, languages and downloads are correct");
}

async function visitorFlow(browser) {
  const page = await browser.openPage();
  await page.cdp("Page.bringToFront");
  await page.viewport(1280, 900);
  await page.theme("light");
  await page.goto(`${server.origin}/`);
  await page.waitFor("[...document.images].length > 1 && [...document.images].every((image) => image.loading === 'lazy' || (image.complete && image.naturalWidth))");
  assert.ok(await page.evaluate("[...document.images].some((image) => image.getBoundingClientRect().top < innerHeight / 2)"), "assets are visible without scrolling");
  await checkAccessibility(page, "home");
  await page.screenshot(path.join(SHOTS, "home.png"));

  // Search from the home page, refine it, and open a result.
  await page.type("Search assets", "paper");
  await page.key("Enter");
  await page.waitFor("location.pathname === '/assets' && location.search === '?q=paper'");
  await page.type("Search assets", "paper envel");
  await page.waitFor("document.querySelectorAll('main li a h3').length === 1 && location.search === '?q=paper+envel'");
  await checkAccessibility(page, "catalog");
  await page.click("3D models");
  await page.waitFor("location.search === '?q=paper+envel&type=model' && document.querySelector('nav[aria-label=Type] a[aria-current]')?.textContent === '3D models'");
  await page.screenshot(path.join(SHOTS, "catalog.png"));
  const results = "[...document.querySelectorAll('main li a h3')].map((heading) => heading.textContent).join()";
  const before = await page.evaluate(results);
  await page.goto(`${server.origin}/assets?q=paper+envel&type=model`);
  assert.equal(await page.evaluate(results), before, "a shared link restores the same results");
  assert.equal(await page.evaluate("document.querySelector('input[type=search]').value"), "paper envel");

  await page.click("Wedding Envelope");
  await page.see("Install with FrilAdd");
  assert.ok(!page.requests.some((url) => url.endsWith(".glb")), "the model must not load before it is requested");
  await checkAccessibility(page, "asset");
  await page.screenshot(path.join(SHOTS, "asset.png"), true);
  const command = await page.evaluate("document.querySelector('code').textContent");
  assert.match(command, new RegExp(`^npx friladd add wedding\\.wedding-envelope --managed --registry ${server.origin}/registry\\.json$`));
  await page.cdp("Browser.grantPermissions", { origin: server.origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await page.click("Copy command");
  await page.waitFor("!!document.querySelector('button[aria-label=Copied]')");
  assert.equal(await page.evaluate("navigator.clipboard.readText()"), command);
  await page.click("View in 3D");
  await page.waitFor("!!document.querySelector('canvas') && document.body.innerText.includes('Reset view')");
  await new Promise((resolve) => setTimeout(resolve, 500));
  await page.screenshot(path.join(SHOTS, "asset-3d.png"));
  await page.evaluate("history.back()");
  await page.waitFor("location.search === '?q=paper+envel&type=model' && document.querySelector('input[type=search]')?.value === 'paper envel'");
  await page.waitFor("!document.querySelector('canvas')");

  await page.type("Search assets", "zzz");
  await page.see("No matching assets");
  await page.click("Clear filters");
  await page.waitFor("location.search === '?type=model' && document.querySelector('input[type=search]').value === '' && document.querySelectorAll('main li a h3').length === 1");
  assert.equal(await page.evaluate("document.body.innerText.includes('Clear filters')"), false, "the type is kept and nothing is left to clear");
  await page.evaluate("document.querySelector('nav[aria-label=Type] a').click()");
  await page.waitFor("location.search === '' && document.querySelectorAll('main li a h3').length > 1");

  // On a slow connection, visitors type before the page can react. That search must not be lost.
  await page.cdp("Network.setCacheDisabled", { cacheDisabled: true });
  await page.cdp("Network.emulateNetworkConditions", { offline: false, latency: 600, downloadThroughput: -1, uploadThroughput: -1 });
  await page.cdp("Page.navigate", { url: `${server.origin}/assets?q=paper` });
  await page.waitFor("location.search === '?q=paper' && !!document.querySelector('main input[type=search]')");
  await page.type("Search assets", "paper envel");
  assert.equal(await page.evaluate("Object.keys(document.querySelector('main input[type=search]')).some((key) => key.startsWith('__react'))"), false, "typed before the page is ready");
  await page.waitFor("location.search === '?q=paper+envel'");
  await page.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.cdp("Network.setCacheDisabled", { cacheDisabled: false });

  // Keyboard: the skip link comes first and moves focus past the header.
  await page.goto(`${server.origin}/about`);
  await page.key("Tab");
  assert.equal(await page.evaluate("document.activeElement.textContent"), "Skip to content");
  await page.key("Enter");
  assert.equal(await page.evaluate("location.hash"), "#main");
  await checkAccessibility(page, "about");
  await page.goto(`${server.origin}/collections`);
  await checkAccessibility(page, "collections");

  // Language: the address stays the same.
  await page.choose("Language", "ja");
  await page.see("コレクション");
  assert.equal(await page.evaluate("location.pathname + document.documentElement.lang"), "/collectionsja");
  await page.see("ウェディングと招待状");
  await page.goto(`${server.origin}/about`);
  await page.see("そのまま使えるデジタルアセット。");
  await checkAccessibility(page, "about in Japanese");
  await page.choose("言語", "en");
  await page.see("Digital assets you can simply use.");
  await page.goto(`${server.origin}/collections`);
  await page.see("Collections");

  await page.theme("dark");
  await page.viewport(360, 740, true);
  await page.goto(`${server.origin}/assets`);
  await checkAccessibility(page, "mobile catalog");
  await page.screenshot(path.join(SHOTS, "mobile-dark.png"));
  await page.click("Filters");
  await page.waitFor("!!document.querySelector('[role=dialog] select')");
  await page.screenshot(path.join(SHOTS, "mobile-filters.png"));
  await page.choose("Type", "model");
  await page.waitFor("location.search === '?type=model'");
  await page.key("Escape");
  await page.waitFor("!document.querySelector('[role=dialog]')");
  assert.ok(await page.evaluate("document.activeElement.textContent.includes('Filters')"), "focus returns to the button");
  await page.goto(`${server.origin}/assets/${ENVELOPE}`);
  await checkAccessibility(page, "mobile asset");
  await page.screenshot(path.join(SHOTS, "mobile-asset-dark.png"), true);
  assert.deepEqual(page.errors, []);

  // The page stays useful when the model cannot load.
  await page.cdp("Network.setBlockedURLs", { urls: ["*.glb"] });
  await page.click("View in 3D");
  await page.see("The 3D view could not open here");
  assert.equal(await page.evaluate("!!document.querySelector('main article img')"), true);

  // Both top-level and segment 404 pages keep a single page shell.
  await page.cdp("Network.setBlockedURLs", { urls: [] });
  for (const missing of ["/nope", "/assets/image/none", "/collections/none"]) {
    await page.goto(`${server.origin}${missing}`);
    await page.see("Page not found");
    assert.deepEqual(
      await page.evaluate("['header','main','footer','h1'].map((tag) => document.querySelectorAll(tag).length)"),
      [1, 1, 1, 1],
      `${missing}: single page shell`
    );
  }
  step(`Visitor pages: home search, filters, shared links, copy, 3D view, back, keyboard, languages, mobile, dark mode and viewer failure work (screenshots in ${path.relative(REPO, SHOTS)})`);
}

/** Enough published assets for several pages. A page must send only its own part. */
async function pagingFlow(browser) {
  const bytes = fs.readFileSync(path.join(REPO, "icons/security-shield/icon.svg"));
  for (let number = 1; number <= 23; number += 1) {
    const id = `icon/paging-${number}`;
    await client.json("POST", "assets", {
      id, type: "icon", category: "interface", name: `Paging ${number}`, description: "Test icon for paging.",
      version: "1.0.0", assetLicense: "CC0-1.0", creationMethods: ["handmade"], provenance: [{ type: "handmade", notes: "Test data" }],
    });
    const upload = await client.request("PUT", `assets/${id}/files/icon.svg?role=runtime`, { body: bytes, headers: { "X-Content-SHA256": sha256(bytes) } });
    const { revision } = await upload.json();
    await client.json("POST", `assets/${id}/publish`, { revision, visual: true, technical: true, rights: true, note: TEST_NOTE });
  }
  const page = await browser.openPage();
  await page.cdp("Page.bringToFront");
  await page.viewport(1280, 900);
  const names = "[...document.querySelectorAll('main li a h3')].map((heading) => heading.textContent)";
  await page.goto(`${server.origin}/assets?type=icon`);
  const first = await page.evaluate(names);
  assert.equal(first.length, 12);
  assert.ok(!(await (await get("/assets?type=icon")).text()).includes("Paging 1<"), "assets of other pages are not sent");
  await checkAccessibility(page, "catalog with pages");
  await page.evaluate("[...document.querySelectorAll('nav[aria-label=Pages] a')].find((link) => link.textContent === '2').click()");
  await page.waitFor("location.search === '?type=icon&page=2' && document.querySelector('nav[aria-label=Pages] [aria-current]')?.textContent === '2'");
  const second = await page.evaluate(names);
  assert.equal(new Set([...first, ...second]).size, 23, "two pages show every asset once");
  await page.choose("Items per page", "24");
  await page.waitFor("location.search === '?type=icon&pageSize=24' && document.querySelectorAll('main li a h3').length === 23 && !document.querySelector('nav[aria-label=Pages]')");
  await page.evaluate("history.back()");
  await page.waitFor("location.search === '?type=icon&page=2' && document.querySelectorAll('main li a h3').length === 11");
  await page.viewport(360, 740, true);
  await page.goto(`${server.origin}/assets?type=icon`);
  await page.see("Page 1 of 2");
  await checkAccessibility(page, "mobile catalog with pages");
  assert.deepEqual(page.errors, []);
  step("Paging: 12 assets a page, page numbers, page size, back button and mobile work");
}

/** Copy one immutable snapshot and its files, the way a maintainer would mirror a registry. */
async function mirrorRegistry(url) {
  const directory = fs.mkdtempSync(path.join(work, "mirror-"));
  const text = await (await get(url)).text();
  fs.writeFileSync(path.join(directory, "registry.json"), text);
  for (const { source } of JSON.parse(text).items.flatMap((item) => item.files)) {
    const target = path.join(directory, source);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, Buffer.from(await (await get(new URL(source, url))).arrayBuffer()));
  }
  return path.join(directory, "registry.json");
}

async function friladdFlow(firstUrl) {
  const isRemote = Boolean(process.env.FRILADD_BIN);
  let binary = process.env.FRILADD_BIN;
  if (!isRemote) {
    const tool = path.join(work, "tool");
    await run("npm", ["install", "--prefix", tool, "--no-audit", "--no-fund", FRILADD]);
    binary = path.join(tool, "node_modules/.bin/friladd");
  }
  const locate = (url) => (isRemote ? url : mirrorRegistry(url));
  const firstRegistry = await locate(firstUrl);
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
  if (isRemote) {
    // Since 0.2.4 a lock file alone is not enough to download from a custom registry.
    assert.match(cli(["restore"], 1), /--trust-source/);
    assert.ok(!fs.existsSync(model), "a refused restore must not write files");
    cli(["restore", "--trust-source", firstRegistry]);
  } else cli(["restore"]);
  assert.ok(fs.readFileSync(model).equals(glb), "restore must use the locked snapshot");
  const latestUrl = new URL((await fetch(`${server.origin}/registry.json`, { redirect: "manual" })).headers.get("location"), server.origin).href;
  assert.notEqual(latestUrl, firstUrl);
  // The page of an older version names the snapshot that still contains it.
  const older = await (await get(`/assets/${ENVELOPE}?version=0.1.0`)).text();
  const pinned = new RegExp(`--managed --registry (${server.origin}/registry/[0-9a-f]{64}/registry\\.json)<`).exec(older)?.[1];
  assert.ok(pinned, "an older version keeps an exact address");
  assert.equal((await (await get(pinned)).json()).items.find(({ id }) => id === item).version, "0.1.0");
  const latest = await locate(latestUrl);
  cli(["update", item, "--registry", latest]);
  assert.match(cli(["installed", "--json"]), /0\.1\.1/);
  cli(["status", "--check"]);

  // An unmanaged file in the way must not be overwritten.
  const image = path.join(project, "public/frilassets/image/test-rose/image.png");
  fs.mkdirSync(path.dirname(image), { recursive: true });
  fs.writeFileSync(image, "mine");
  cli(["add", "image.test-rose", "--registry", latest, "--managed"], 1);
  assert.equal(fs.readFileSync(image, "utf8"), "mine");
  // The short address leads to the newest snapshot, and the lock file records that exact snapshot.
  if (isRemote) {
    const short = `${server.origin}/registry.json`;
    cli(["registry", "verify", "--registry", short]);
    fs.rmSync(image);
    cli(["add", "image.test-rose", "--registry", short, "--managed"]);
    const locked = JSON.parse(fs.readFileSync(path.join(project, "friladd.lock.json"), "utf8")).items.find(({ itemId }) => itemId === "image.test-rose");
    assert.equal(locked.manifestSource, latestUrl);
  }
  step(`FrilAdd ${isRemote ? "over HTTPS" : "from a downloaded registry"}: verify, search, info, dry run, managed install, change detection, conflict protection, exact restore and update`);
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
  const script = path.join(REPO, "scripts/backup.mjs");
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
  await publishHostileAsset();
  // These only read published pages, so they can run together.
  await Promise.all([visitorFlow(browser), checkPages(), checkCache()]);
  await friladdFlow(first);
  await pagingFlow(browser);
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
