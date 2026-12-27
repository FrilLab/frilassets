import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const config: NextConfig = {
  // worker.ts serves the API and files in production. "next dev" uses the route.dev.ts files instead.
  pageExtensions: isDev ? ["dev.ts", "tsx", "ts"] : ["tsx", "ts"],
  images: { unoptimized: true },
  poweredByHeader: false,
  // AGENTS.md is written by people. "next dev" would otherwise add its own text to it.
  agentRules: false,
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  // TypeScript 7 has no JavaScript API, so Next.js runs its command instead.
  experimental: { useTypeScriptCli: true, agentUpgrade: false },
};

// Local D1 and R2 storage for "next dev".
if (isDev) void initOpenNextCloudflareForDev();

export default config;
