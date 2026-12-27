/** The edge cache of Cloudflare. Node.js, which runs `next dev` and the unit tests, has none. */
export const publicCache = (): Cache | undefined => (globalThis as { caches?: { default?: Cache } }).caches?.default;
