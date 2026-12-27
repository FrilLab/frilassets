import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
// @ts-expect-error Plain JavaScript tool.
import { compareSamples, planSamples } from "../../scripts/sync-samples.mjs";
import { REPO_ROOT, png } from "./harness";

let repo: string;
beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "frilassets-samples-"));
});
afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

function addPackage(slug: string, fields: Record<string, unknown> = {}, image: Uint8Array = png(slug)) {
  const directory = path.join(repo, "images", slug);
  fs.mkdirSync(path.join(directory, "source"), { recursive: true });
  fs.writeFileSync(path.join(directory, "image.png"), image);
  fs.writeFileSync(path.join(directory, "source/original.jpg"), "private original");
  fs.writeFileSync(path.join(directory, "manifest.json"), JSON.stringify({
    id: `image/${slug}`, type: "image", category: "other", name: slug, description: "Test", version: "1.0.0", status: "draft",
    assetLicense: "CC0-1.0", assetLicenseFiles: ["image.png"], validation: { rightsReview: true },
    files: { deliverables: ["image.png"], source: ["source/original.jpg"] }, provenance: [], ...fields,
  }));
}

it("selects only small runtime files with a rights review, a license and a matching scope", () => {
  addPackage("approved");
  addPackage("unreviewed", { validation: { rightsReview: false } });
  addPackage("unlicensed", { assetLicense: null });
  addPackage("out-of-scope", { assetLicenseFiles: [] });
  addPackage("large", {}, Buffer.concat([png(), Buffer.alloc(1024 * 1024)]));
  expect([...planSamples(repo).keys()]).toEqual(["images/approved/image.png", "index.json"]);
});

it("reports files that are missing, changed or not approved", () => {
  addPackage("approved");
  const target = path.join(repo, "public/samples");
  expect(compareSamples(repo)).toEqual(["missing or changed: images/approved/image.png", "missing or changed: index.json"]);
  for (const [name, bytes] of planSamples(repo) as Map<string, Uint8Array>) {
    fs.mkdirSync(path.dirname(path.join(target, name)), { recursive: true });
    fs.writeFileSync(path.join(target, name), bytes);
  }
  expect(compareSamples(repo)).toEqual([]);
  fs.writeFileSync(path.join(target, "secret.txt"), "x");
  fs.appendFileSync(path.join(target, "images/approved/image.png"), "x");
  expect(compareSamples(repo)).toEqual(["not approved: secret.txt", "missing or changed: images/approved/image.png"]);
});

it("keeps the samples of this repository approved and identical to their packages", () => {
  expect(compareSamples(REPO_ROOT)).toEqual([]);
});
