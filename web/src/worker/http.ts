import { ManifestError } from "../shared/manifest";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Keeps every row below the 100 KB SQL statement limit of D1, so an exported database can be restored. */
export const MAX_JSON_BYTES = 64 * 1024;

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_JSON_BYTES) throw new HttpError(413, "Request is too large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_JSON_BYTES) throw new HttpError(413, "Request is too large");
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Reported below.
  }
  throw new HttpError(400, "Expected a JSON object");
}

export function json(value: unknown, init: { status?: number; cache?: string } = {}): Response {
  return Response.json(value, {
    status: init.status ?? 200,
    headers: { "Cache-Control": init.cache ?? "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, { status: error.status });
  if (error instanceof ManifestError) return json({ error: error.message }, { status: 400 });
  console.error(error);
  return json({ error: "Something went wrong. Try again." }, { status: 500 });
}

export const isConstraintError = (error: unknown) => error instanceof Error && error.message.includes("constraint failed");
