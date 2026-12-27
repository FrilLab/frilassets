// Fill the local site with the repository packages, so pages can be developed with real files.
//   npm run dev     (in another terminal)
//   npm run seed
// This releases nothing. It works only on this computer, and an asset without a license gets a test notice.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { AUTO_PREVIEW_BYTES } from "../src/lib/assets/taxonomy.ts";
import { createClient } from "./lib/api.mjs";
import { LOCAL_URL, REPO, TOKEN_FILE } from "./lib/paths.mjs";

const url = process.argv[2] ?? LOCAL_URL;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Test data belongs on this computer only");
const token = process.env.FRILASSETS_TOKEN ?? fs.readFileSync(TOKEN_FILE, "utf8");
const client = createClient(url, token);
const { environment } = await client.json("GET", "session");
if (environment !== "local-dev") throw new Error(`Refusing to write test data to ${environment}`);

const NOTICE = Buffer.from("Local test data. The rights of this asset are not reviewed and no license is granted.\n");
const NOTE = "TEST ONLY: local development data, not a rights approval";

const report = JSON.parse(
  execFileSync(process.execPath, [path.join(REPO, "scripts/import-packages.mjs"), "--url", url, "--json"], {
    env: { ...process.env, FRILASSETS_TOKEN: token },
    maxBuffer: 1e7,
    encoding: "utf8",
  })
);
let published = 0;
async function upload(id, name, role, bytes) {
  const response = await client.request("PUT", `assets/${id}/files/${name}?role=${role}`, {
    body: bytes,
    headers: { "X-Content-SHA256": crypto.createHash("sha256").update(bytes).digest("hex") },
  });
  if (!response.ok) throw new Error(`${id}/${name}: ${response.status} ${await response.text()}`);
  return response.json();
}

for (const { id, state } of report) {
  if (state !== "verified") continue;
  const { files, manifest } = await client.json("GET", `assets/${id}`);
  // A package without a license gets a test notice, so its page can still be developed.
  const hasLicense = Boolean(manifest.assetLicense);
  if (!hasLicense) await upload(id, "TEST-LICENSE.txt", "runtime", NOTICE);
  // Large images need a small preview. The admin page makes one in the browser in the same way.
  const image = files.find((file) => file.role === "runtime" && file.mime.startsWith("image/"));
  if (image && image.size > AUTO_PREVIEW_BYTES && !files.some((file) => file.role === "preview")) {
    const original = await client.bytes(image.url.replace("/api/admin/", ""));
    await upload(id, "preview.webp", "preview", await sharp(original).resize(960, 960, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer());
  }
  const draft = await client.json("PATCH", `assets/${id}`, {
    ...(hasLicense ? {} : { assetLicense: "LicenseRef-Local-Test", licenseNotice: "TEST-LICENSE.txt" }),
    // Older packages do not record how they were made. They stay that way in the repository.
    ...(manifest.creationMethods?.length ? {} : { creationMethods: ["procedural"] }),
  });
  if (draft.blockers.length > 0) {
    console.log(`Left as a draft: ${id}. ${draft.blockers.join(" ")}`);
    continue;
  }
  await client.json("POST", `assets/${id}/publish`, { revision: draft.revision, visual: true, technical: true, rights: true, note: NOTE });
  published += 1;
}
console.log(`${published} assets on the local site, ${report.length - published} left as they were.`);
