import type { Env } from "./env";
import { handlePlatform } from "./handler";
import { HttpError, errorResponse } from "./http";

export type PageRenderer = (request: Request, env: Env, context: ExecutionContext) => Promise<Response>;

/** Carries the real origin to page code. The Worker always overwrites it, so visitors cannot set it. */
export const ORIGIN_HEADER = "X-Site-Origin";

const contentSecurityPolicy = (nonce: string) =>
  [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "connect-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

async function servePage(request: Request, env: Env, context: ExecutionContext, renderPage: PageRenderer): Promise<Response> {
  const { origin, pathname } = new URL(request.url);
  // Image resizing is a paid service. Previews are already small, so its address stays closed.
  if (pathname === "/_next/image" || pathname.startsWith("/cdn-cgi/")) throw new HttpError(404, "Not found");
  const policy = contentSecurityPolicy(btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))));
  const headers = new Headers(request.headers);
  // Next.js reads the nonce from this request header and adds it to its own scripts.
  headers.set("Content-Security-Policy", policy);
  headers.set(ORIGIN_HEADER, origin);
  const page = await renderPage(new Request(request, { headers }), env, context);
  const response = new Response(page.body, page);
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

/** One Worker: the platform answers API, file and registry requests, and Next.js renders everything else. */
export const createWorker = (renderPage: PageRenderer) =>
  ({
    async fetch(request: Request, env: Env, context: ExecutionContext): Promise<Response> {
      try {
        return (await handlePlatform(request, env, context)) ?? (await servePage(request, env, context, renderPage));
      } catch (error) {
        return errorResponse(error);
      }
    },
  }) satisfies ExportedHandler<Env>;
