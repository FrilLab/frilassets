// Copy approved, small files from the asset packages to public/samples/, where the website serves them directly.
//   npm run samples              update the copies
//   npm run samples -- --check   fail if a copy is missing, changed or not approved
// The package manifest decides. A package without a rights review and a license is never copied.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { isRuntimeFormat, manifestFiles, parseManifest } from "../src/lib/assets/manifest.ts";
import { MAX_PREVIEW_BYTES, extension } from "../src/lib/assets/taxonomy.ts";
import { REPO } from "./lib/paths.mjs";

const ROOTS = { assets: "models", icons: "icons", images: "images", sprites: "sprites", textures: "textures" };
const MAX_SAMPLE_BYTES = 1024 * 1024;
const TEXT = [".md", ".txt"];
const sha256 = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

/** Every file that belongs in public/samples/, by path. */
export function planSamples(repo) {
  const planned = new Map();
  const index = [];
  for (const [root, target] of Object.entries(ROOTS)) {
    for (const file of fs.globSync(`${root}/**/manifest.json`, { cwd: repo }).sort()) {
      const source = JSON.parse(fs.readFileSync(path.join(repo, file), "utf8"));
      if (source.validation?.rightsReview !== true || !source.assetLicense) continue;
      const manifest = parseManifest(source);
      const directory = path.dirname(file);
      const cleared = new Set(source.assetLicenseFiles ?? []);
      const present = fs.readdirSync(path.join(repo, directory), { recursive: true }).map((entry) => entry.split(path.sep).join("/"));
      const files = manifestFiles(manifest, present).filter(({ role }) => role === "runtime" || role === "preview");
      const read = files.map((entry) => ({ ...entry, bytes: fs.readFileSync(path.join(repo, directory, entry.path)) }));
      const isAllowed = read.every(
        ({ path: name, role, bytes }) =>
          cleared.has(name) &&
          (role === "preview"
            ? bytes.length <= MAX_PREVIEW_BYTES
            : bytes.length <= MAX_SAMPLE_BYTES && (isRuntimeFormat(manifest.type, extension(name)) || TEXT.includes(extension(name))))
      );
      if (!isAllowed) continue;
      const base = `${target}/${manifest.id.split("/")[1]}`;
      for (const { path: name, bytes } of read) planned.set(`${base}/${name}`, bytes);
      index.push({
        id: manifest.id, version: manifest.version, license: manifest.assetLicense, source: directory, path: base,
        files: Object.fromEntries(read.map(({ path: name, bytes }) => [name, sha256(bytes)])),
      });
    }
  }
  if (index.length > 0) planned.set("index.json", Buffer.from(`${JSON.stringify({ samples: index }, null, 2)}\n`));
  return planned;
}

/** Differences between public/samples/ and the approved files. */
export function compareSamples(repo) {
  const planned = planSamples(repo);
  const directory = path.join(repo, "public/samples");
  const present = fs.existsSync(directory)
    ? fs.readdirSync(directory, { recursive: true, withFileTypes: true }).filter((entry) => !entry.isDirectory())
        .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    : [];
  return [
    ...present.filter((name) => !planned.has(name)).map((name) => `not approved: ${name}`),
    ...[...planned].filter(([name, bytes]) => !present.includes(name) || !fs.readFileSync(path.join(directory, name)).equals(bytes))
      .map(([name]) => `missing or changed: ${name}`),
  ];
}

if (process.argv[1] === import.meta.filename) {
  const { values } = parseArgs({ options: { check: { type: "boolean", default: false } } });
  if (!values.check) {
    const directory = path.join(REPO, "public/samples");
    const planned = planSamples(REPO);
    for (const [name, bytes] of planned) {
      fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
      fs.writeFileSync(path.join(directory, name), bytes);
    }
    console.log(planned.size > 0 ? `${planned.size} files in public/samples/` : "No package has a rights review and a license yet, so there are no samples.");
  }
  const problems = compareSamples(REPO);
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  }
}
