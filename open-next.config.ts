import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages are rendered on request and public data has its own one-minute cache, so no Next.js cache storage is needed.
export default { ...defineCloudflareConfig(), buildCommand: "npx next build" };
