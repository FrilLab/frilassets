/** Admin API client for scripts. Hosted environments use an Access token from `cloudflared access token`. */
export function createClient(url, token) {
  const origin = new URL(url).origin;
  const { hostname } = new URL(origin);
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  if (!token) throw new Error("Set FRILASSETS_TOKEN to an admin token");
  if (!isLocal && !origin.startsWith("https://")) throw new Error("Use HTTPS for a hosted environment");
  // Access reads its own header. Authorization reaches the Worker and marks a request that no browser page can forge.
  const headers = { Authorization: `Bearer ${token}`, ...(isLocal ? {} : { "Cf-Access-Token": token }) };
  const request = async (method, path, { body, headers: extra } = {}) => {
    const response = await fetch(`${origin}/api/admin/${path}`, { method, body, headers: { ...headers, ...extra }, redirect: "error" });
    return response;
  };
  return {
    origin,
    request,
    async json(method, path, value) {
      const response = await request(method, path, value === undefined ? {} : { body: JSON.stringify(value) });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw Object.assign(new Error(`${method} ${path}: ${response.status} ${body?.error ?? ""}`), { status: response.status });
      return body;
    },
    async bytes(path) {
      const response = await request("GET", path);
      if (!response.ok) throw new Error(`GET ${path}: ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    },
  };
}
