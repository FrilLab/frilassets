// Back up or restore the database and every stored object. A backup contains private sources, so keep it private.
//   FRILASSETS_TOKEN=... node scripts/backup.mjs save <directory> --url <origin> -- <wrangler target flags>
//   node scripts/backup.mjs restore <directory> -- <wrangler target flags>
// Wrangler flags choose the environment, for example: --local, or --remote --env production.
// Restore only writes to an empty database, so it can never overwrite a live one.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs, promisify } from "node:util";
import { createClient } from "./lib/api.mjs";

const WEB = path.resolve(import.meta.dirname, "..");
const CONCURRENCY = 4;
const separator = process.argv.indexOf("--");
const target = separator < 0 ? ["--local"] : process.argv.slice(separator + 1);
const { values, positionals: [command, directory] } = parseArgs({
  args: process.argv.slice(2, separator < 0 ? undefined : separator),
  allowPositionals: true,
  options: {
    url: { type: "string", default: "http://localhost:8787" },
    config: { type: "string", default: path.join(WEB, "wrangler.jsonc") },
  },
});
if (!["save", "restore"].includes(command) || !directory) throw new Error("Usage: backup.mjs save|restore <directory>");
const root = path.resolve(directory);
const inventoryFile = path.join(root, "inventory.json");
const databaseFile = path.join(root, "database.sql");
const objectFile = (blob) => path.join(root, "objects", blob.bucket, blob.sha256);

const wrangler = async (...args) =>
  (await promisify(execFile)(path.join(WEB, "node_modules/.bin/wrangler"), [...args, "--config", values.config, ...target], {
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, CI: "1" },
  })).stdout;

async function eachBlob(blobs, action) {
  const queue = [...blobs];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let blob = queue.shift(); blob; blob = queue.shift()) await action(blob);
  }));
}

function check(blob, bytes) {
  if (bytes.length !== blob.size || crypto.createHash("sha256").update(bytes).digest("hex") !== blob.sha256) {
    throw new Error(`Object ${blob.bucket}/${blob.sha256} is damaged`);
  }
}

if (command === "save") {
  if (fs.existsSync(inventoryFile)) throw new Error(`${root} already contains a backup`);
  const client = createClient(values.url, process.env.FRILASSETS_TOKEN);
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  await wrangler("d1", "export", "DB", "--output", databaseFile);
  // The exported database decides which objects are needed, so changes made during the backup cannot go unnoticed.
  const database = new DatabaseSync(":memory:");
  database.exec(fs.readFileSync(databaseFile, "utf8"));
  const needed = database.prepare(
    `SELECT bucket, sha256, size,
       EXISTS (SELECT 1 FROM asset_files f WHERE f.bucket = blobs.bucket AND f.sha256 = blobs.sha256)
       OR (bucket = 'public' AND EXISTS (SELECT 1 FROM registry_snapshots s WHERE s.id = blobs.sha256)) AS used
     FROM blobs`
  ).all();
  database.close();
  const blobs = [];
  await eachBlob(needed, async ({ used, ...blob }) => {
    const response = await client.request("GET", `blobs/${blob.bucket}/${blob.sha256}`);
    if (response.status === 404) {
      // An unfinished or replaced upload is not part of any asset.
      if (!used) return;
      throw new Error("The platform changed during the backup. Delete this directory and run the backup again.");
    }
    if (!response.ok) throw new Error(`Object ${blob.bucket}/${blob.sha256}: ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    check(blob, bytes);
    fs.mkdirSync(path.dirname(objectFile(blob)), { recursive: true });
    fs.writeFileSync(objectFile(blob), bytes);
    blobs.push(blob);
  });
  // Written last, so an incomplete backup is never mistaken for a finished one.
  fs.writeFileSync(inventoryFile, JSON.stringify(blobs, null, 2));
  console.log(`Saved the database and ${blobs.length} objects`);
} else {
  const blobs = JSON.parse(fs.readFileSync(inventoryFile, "utf8"));
  for (const blob of blobs) check(blob, fs.readFileSync(objectFile(blob)));
  const tables = JSON.parse(await wrangler("d1", "execute", "DB", "--json", "--command", "SELECT name FROM sqlite_schema WHERE name = 'assets'"));
  if (tables[0].results.length > 0) throw new Error("The target database is not empty");
  const config = JSON.parse(fs.readFileSync(values.config, "utf8").replace(/^\s*\/\/.*$/gm, ""));
  const environment = target.includes("--env") ? config.env[target[target.indexOf("--env") + 1]] : config;
  const buckets = Object.fromEntries(environment.r2_buckets.map((bucket) => [bucket.binding === "PUBLIC_BUCKET" ? "public" : "private", bucket.bucket_name]));
  for (const [name, bucket] of Object.entries(buckets)) {
    const objects = blobs.filter((blob) => blob.bucket === name).map((blob) => ({ key: `blobs/${blob.sha256}`, file: objectFile(blob) }));
    if (objects.length === 0) continue;
    const listFile = path.join(root, `restore-${name}.json`);
    fs.writeFileSync(listFile, JSON.stringify(objects));
    await wrangler("r2", "bulk", "put", bucket, "--filename", listFile, "--force");
    fs.rmSync(listFile);
  }
  // The site shows nothing until the database arrives, so restore it after the objects.
  await wrangler("d1", "execute", "DB", "--yes", "--file", databaseFile);
  console.log(`Restored the database and ${blobs.length} objects`);
}
