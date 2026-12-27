import type { Env } from "@/lib/platform/env";

declare global {
  /** Bindings returned by getCloudflareContext(). */
  // oxlint-disable-next-line typescript/no-empty-object-type
  interface CloudflareEnv extends Env {}
}
