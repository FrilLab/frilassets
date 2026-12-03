#!/usr/bin/env node
/**
 * Import repository asset packages into local Wrangler D1 and R2 bindings.
 * Preserves draft status and exact SHA-256 checksums without auto-promoting licenses.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const MIME_BY_EXT = {
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".py": "text/x-python; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".blend": "application/octet-stream",
};

function mimeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function inspectPng(buf) {
  if (
    buf.length < 26 ||
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47
  ) {
    return { width: null, height: null, hasAlpha: null };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  return {
    width,
    height,
    hasAlpha: colorType === 4 || colorType === 6 ? 1 : 0,
  };
}

function deriveCreationMethods(manifest) {
  if (Array.isArray(manifest.creationMethods) && manifest.creationMethods.length > 0) {
    return manifest.creationMethods;
  }
  const methods = new Set();
  const prov = Array.isArray(manifest.provenance) ? manifest.provenance : [];
  if (prov.some((p) => String(p.type ?? p.role ?? "").includes("procedural"))) {
    methods.add("procedural");
  }
  if (manifest.aiAssisted) {
    methods.add("ai-assisted");
  }
  return Array.from(methods);
}

function collectFiles(manifest) {
  const files = manifest.files ?? {};
  const result = [];
  const push = (relPath, role) => {
    if (typeof relPath === "string" && relPath) {
      result.push({ relPath, role });
    }
  };

  if (manifest.type === "model") {
    push(files.glb, "runtime");
    push(files.preview, "preview");
    push(files.source, "source");
    push(files.generator, "creation_resource");
    push(files.runtimeController, "creation_resource");
    push(files.lightingHelper, "creation_resource");
    push(files.emblemVector, "creation_resource");
    push(files.materialPresets, "creation_resource");
    push(files.notes, "creation_resource");
  } else {
    const deliverables = Array.isArray(files.deliverables) ? files.deliverables : [];
    for (const d of deliverables) push(d, "runtime");
    const previews = Array.isArray(files.preview) ? files.preview : files.preview ? [files.preview] : [];
    for (const p of previews) push(p, "preview");
    const sources = Array.isArray(files.source) ? files.source : files.source ? [files.source] : [];
    for (const s of sources) push(s, "source");
    push(files.generator, "creation_resource");
    push(files.notes, "creation_resource");
  }
  return result;
}

async function main() {
  const catalogPath = path.join(REPO_ROOT, "registry", "assets.json");
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));

  const platform = await getPlatformProxy({
    configPath: path.join(WEB_ROOT, "wrangler.jsonc"),
    persist: { path: path.join(WEB_ROOT, ".wrangler", "state", "v3") },
  });

  const { DB, PRIVATE_BUCKET, PUBLIC_BUCKET } = platform.env;

  try {
    // Apply migration SQL idempotently if tables do not exist yet
    const migrationSql = fs.readFileSync(path.join(WEB_ROOT, "migrations", "0001_initial.sql"), "utf-8");
    const statements = migrationSql
      .split(/;\s*\n/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith("--"));
    for (const stmt of statements) {
      await DB.prepare(stmt).run();
    }

    const now = new Date().toISOString();

    for (const entry of catalog.assets) {
      const manifestPath = path.join(REPO_ROOT, entry.manifest);
      const pkgDir = path.dirname(manifestPath);
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      const slug = manifest.id.split("/")[1];
      const creationMethods = deriveCreationMethods(manifest);
      const isReleased = manifest.status === "released";

      const fileEntries = collectFiles(manifest);
      const generation = manifest.generation ?? (manifest.type === "model" ? { tool: manifest.provenance?.[0]?.tool ?? null } : null);
      const creationResources = manifest.creationResources ?? {
        publicPrompt: false,
        publicFiles: fileEntries.filter((f) => f.role === "creation_resource").map((f) => f.relPath),
        reviewed: false,
      };

      const specs = {
        ...(manifest.specifications ?? {}),
        ...(manifest.triangleCount ? { triangleCount: manifest.triangleCount } : {}),
        ...(manifest.dimensionsMeters ? { dimensionsMeters: manifest.dimensionsMeters } : {}),
      };

      await DB.prepare(
        `INSERT INTO assets (
          id, slug, type, category, name, description, current_version, status, is_public,
          asset_license, code_license, ai_assisted, creation_methods_json, generation_json,
          creation_resources_json, specifications_json, provenance_json, sourcing_json, validation_json,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          description = excluded.description,
          category = excluded.category,
          current_version = excluded.current_version,
          status = excluded.status,
          is_public = excluded.is_public,
          asset_license = excluded.asset_license,
          creation_methods_json = excluded.creation_methods_json,
          generation_json = excluded.generation_json,
          creation_resources_json = excluded.creation_resources_json,
          specifications_json = excluded.specifications_json,
          provenance_json = excluded.provenance_json,
          sourcing_json = excluded.sourcing_json,
          validation_json = excluded.validation_json,
          updated_at = excluded.updated_at`
      )
        .bind(
          manifest.id,
          slug,
          manifest.type,
          manifest.category,
          manifest.name,
          manifest.description ?? "",
          manifest.version,
          manifest.status,
          isReleased ? 1 : 0,
          manifest.assetLicense ?? null,
          manifest.codeLicense ?? "MIT",
          manifest.aiAssisted ? 1 : 0,
          JSON.stringify(creationMethods),
          generation ? JSON.stringify(generation) : null,
          JSON.stringify(creationResources),
          JSON.stringify(specs),
          JSON.stringify(manifest.provenance ?? []),
          manifest.sourcing ? JSON.stringify(manifest.sourcing) : null,
          JSON.stringify(manifest.validation ?? {}),
          now,
          now
        )
        .run();

      // Sync tags/themes/useCases/capabilities
      await DB.prepare("DELETE FROM asset_tags WHERE asset_id = ?").bind(manifest.id).run();
      for (const [facet, terms] of [
        ["tag", manifest.tags ?? []],
        ["theme", manifest.themes ?? []],
        ["use_case", manifest.useCases ?? []],
        ["capability", manifest.capabilities ?? []],
      ]) {
        for (const term of terms) {
          await DB.prepare("INSERT OR IGNORE INTO tags (tag) VALUES (?)").bind(term).run();
          await DB.prepare("INSERT OR IGNORE INTO asset_tags (asset_id, tag, facet) VALUES (?, ?, ?)")
            .bind(manifest.id, term, facet)
            .run();
        }
      }

      // Upload files to private staging R2 (and public R2 only if released)
      let previewFileId = null;
      for (const { relPath, role } of fileEntries) {
        const absPath = path.join(pkgDir, relPath);
        if (!fs.existsSync(absPath)) continue;
        const buf = fs.readFileSync(absPath);
        const digest = sha256(buf);
        const mimeType = mimeFor(relPath);
        const pngMeta = relPath.toLowerCase().endsWith(".png")
          ? inspectPng(buf)
          : { width: null, height: null, hasAlpha: null };
        const fileId = `${manifest.id.replace("/", ".")}__${manifest.version}__${role}__${relPath.replace(/\//g, "_")}`;
        const bucketName = isReleased && role !== "source" ? "public" : "private";
        const r2Key =
          bucketName === "public"
            ? `releases/${manifest.id}/${manifest.version}/${relPath}`
            : `staging/${manifest.id}/${manifest.version}/${role}/${relPath}`;
        const bucket = bucketName === "public" ? PUBLIC_BUCKET : PRIVATE_BUCKET;

        await bucket.put(r2Key, buf, {
          httpMetadata: { contentType: mimeType },
          customMetadata: { sha256: digest, assetId: manifest.id, version: manifest.version, role },
        });

        await DB.prepare(
          `INSERT INTO asset_files (
            id, asset_id, version, role, path, r2_bucket, r2_key, mime_type, size_bytes,
            sha256, width, height, has_alpha, is_public_download, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(asset_id, version, path, role, r2_bucket) DO UPDATE SET
            id = excluded.id,
            r2_bucket = excluded.r2_bucket,
            r2_key = excluded.r2_key,
            mime_type = excluded.mime_type,
            size_bytes = excluded.size_bytes,
            sha256 = excluded.sha256,
            width = excluded.width,
            height = excluded.height,
            has_alpha = excluded.has_alpha,
            is_public_download = excluded.is_public_download`
        )
          .bind(
            fileId,
            manifest.id,
            manifest.version,
            role,
            relPath,
            bucketName,
            r2Key,
            mimeType,
            buf.byteLength,
            digest,
            pngMeta.width,
            pngMeta.height,
            pngMeta.hasAlpha,
            isReleased && role !== "source" ? 1 : 0,
            now
          )
          .run();

        if (role === "preview" || (!previewFileId && role === "runtime" && /\.(png|webp|jpg|jpeg|svg)$/i.test(relPath))) {
          previewFileId = fileId;
        }
      }

      if (previewFileId) {
        await DB.prepare("UPDATE assets SET preview_file_id = ? WHERE id = ?")
          .bind(previewFileId, manifest.id)
          .run();
      }
      console.log(`Seeded ${manifest.id} (${manifest.status}, ${fileEntries.length} files)`);
    }

    // Seed collections
    for (const col of catalog.collections ?? []) {
      await DB.prepare(
        "INSERT INTO collections (id, name, description, is_public) VALUES (?, ?, ?, 0) ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description"
      )
        .bind(col.id, col.name, col.description ?? "")
        .run();
      for (const memberId of col.members ?? []) {
        await DB.prepare("INSERT OR IGNORE INTO collection_assets (collection_id, asset_id) VALUES (?, ?)")
          .bind(col.id, memberId)
          .run();
      }
    }
    console.log(`Seeded ${catalog.assets.length} assets into local D1 + R2.`);
  } finally {
    await platform.dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
