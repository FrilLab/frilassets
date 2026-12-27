// Copy repository packages into the platform as private drafts and verify every byte and field.
//   node scripts/import-packages.mjs --dry-run
//   FRILASSETS_TOKEN=... node scripts/import-packages.mjs --url http://localhost:8787 [asset-id...]
// Repository files are only read. Running it again resumes an incomplete import.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { FACETS } from "../src/shared/taxonomy.ts";
import { manifestFiles, parseManifest } from "../src/shared/manifest.ts";
import { createClient } from "./lib/api.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const ROOTS = ["assets", "icons", "images", "sprites", "textures"];
const CONCURRENCY = 4;
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { url: { type: "string", default: "http://localhost:8787" }, "dry-run": { type: "boolean", default: false }, json: { type: "boolean", default: false } },
});

function readPackage(file) {
  const directory = path.dirname(file);
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  const present = fs.readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
  const parsed = parseManifest(manifest);
  const files = manifestFiles(parsed, present).map((entry) => {
    const bytes = fs.readFileSync(path.join(directory, entry.path));
    return { ...entry, size: bytes.length, sha256: sha256(bytes) };
  });
  const declared = new Set(["manifest.json", ...files.map((entry) => entry.path)]);
  return { directory, manifest, parsed, files, undeclared: present.filter((entry) => !declared.has(entry)) };
}

/** Compare the stored draft with the repository. Returns a list of differences. */
async function verify(client, source) {
  const { id } = source.parsed;
  const stored = await client.json("GET", `assets/${id}`);
  const problems = [];
  for (const file of source.files) {
    const match = stored.files.find((entry) => entry.path === file.path);
    if (!match || match.sha256 !== file.sha256 || match.size !== file.size || match.role !== file.role) problems.push(`${file.path} differs`);
    else if (sha256(await client.bytes(match.url.replace("/api/admin/", ""))) !== file.sha256) problems.push(`${file.path} is stored with other bytes`);
  }
  if (stored.files.length !== source.files.length) problems.push("the file list differs");
  for (const [key, value] of Object.entries(source.manifest)) {
    const facet = key in FACETS;
    const expected = facet ? [...new Set(value)].sort() : value;
    const actual = facet ? (stored.manifest[key] ?? []) : (stored.manifest[key] ?? null);
    if (!isDeepStrictEqual(actual, expected)) problems.push(`the field ${key} differs`);
  }
  return problems;
}

async function importPackage(client, source) {
  const { id } = source.parsed;
  let stored = await client.json("GET", `assets/${id}`).catch((error) => {
    if (error.status === 404) return null;
    throw error;
  });
  if (stored && (stored.preview.status !== "draft" || stored.manifest.version !== source.parsed.version)) {
    return { state: "skipped", problems: [`the platform already has ${stored.manifest.version} (${stored.preview.status})`] };
  }
  stored ??= await client.json("POST", "assets", source.manifest);
  for (const file of source.files) {
    if (stored.files.some((entry) => entry.path === file.path && entry.sha256 === file.sha256)) continue;
    const response = await client.request("PUT", `assets/${id}/files/${file.path}?role=${file.role}&public=${file.isPublic ? 1 : 0}`, {
      body: fs.readFileSync(path.join(source.directory, file.path)),
      headers: { "X-Content-SHA256": file.sha256 },
    });
    if (!response.ok) throw new Error(`${id}/${file.path}: ${response.status} ${(await response.json()).error}`);
  }
  const problems = await verify(client, source);
  return { state: problems.length > 0 ? "different" : "verified", problems };
}

const sources = ROOTS.flatMap((root) => fs.globSync(`${root}/**/manifest.json`, { cwd: REPO }))
  .map((file) => readPackage(path.join(REPO, file)))
  .filter((source) => positionals.length === 0 || positionals.includes(source.parsed.id))
  .sort((a, b) => a.parsed.id.localeCompare(b.parsed.id));
const missing = positionals.filter((id) => !sources.some((source) => source.parsed.id === id));
if (missing.length > 0) throw new Error(`Unknown package: ${missing.join(", ")}`);

const report = sources.map((source) => ({
  id: source.parsed.id,
  version: source.parsed.version,
  status: source.manifest.status,
  files: source.files.length,
  bytes: source.files.reduce((total, file) => total + file.size, 0),
  undeclared: source.undeclared,
  state: "planned",
  problems: [],
}));

if (!options["dry-run"]) {
  const client = createClient(options.url, process.env.FRILASSETS_TOKEN);
  const queue = sources.map((source, index) => [source, index]);
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [source, index] = next;
      Object.assign(report[index], await importPackage(client, source).catch((error) => ({ state: "failed", problems: [error.message] })));
    }
  }));
  const membership = new Map();
  for (const file of fs.globSync("collections/*.json", { cwd: REPO })) {
    const { members, ...collection } = JSON.parse(fs.readFileSync(path.join(REPO, file), "utf8"));
    await client.json("POST", "collections", collection);
    for (const member of members) membership.set(member, [...(membership.get(member) ?? []), collection.id]);
  }
  for (const entry of report) {
    if (entry.state !== "verified") continue;
    const { preview } = await client.json("GET", `assets/${entry.id}`);
    const collections = [...new Set([...preview.collections.map((collection) => collection.id), ...(membership.get(entry.id) ?? [])])];
    if (collections.length > preview.collections.length) await client.json("PUT", `assets/${entry.id}/collections`, { collections });
  }
}

if (options.json) console.log(JSON.stringify(report, null, 2));
else {
  for (const entry of report) {
    console.log(`${entry.state.padEnd(9)} ${entry.id} ${entry.version} (${entry.files} files, ${entry.bytes} bytes)`);
    for (const problem of entry.problems) console.log(`          ${problem}`);
    if (entry.undeclared.length > 0) console.log(`          not declared in the manifest, not imported: ${entry.undeclared.join(", ")}`);
  }
  console.log(`${report.length} packages, ${report.reduce((total, entry) => total + entry.bytes, 0)} bytes`);
}
if (report.some((entry) => entry.state === "failed" || entry.state === "different")) process.exitCode = 1;
