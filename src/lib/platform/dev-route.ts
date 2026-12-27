import { getCloudflareContext } from "@opennextjs/cloudflare";
import { bufferedBucket } from "./dev-bindings";
import { handlePlatform } from "./handler";
import { errorResponse } from "./http";

/**
 * `next dev` does not run worker.ts, so the route.dev.ts files send platform addresses here.
 * next.config.ts leaves those files out of production builds.
 */
export async function platformRoute(request: Request): Promise<Response> {
  const { env, ctx } = await getCloudflareContext({ async: true });
  try {
    const bindings = { ...env, PRIVATE_BUCKET: bufferedBucket(env.PRIVATE_BUCKET), PUBLIC_BUCKET: bufferedBucket(env.PUBLIC_BUCKET) };
    return (await handlePlatform(request, bindings, ctx as ExecutionContext)) ?? new Response("Not found", { status: 404 });
  } catch (error) {
    return errorResponse(error);
  }
}
