import path from "node:path";

export const REPO = path.resolve(import.meta.dirname, "../..");
export const LOCAL_URL = "http://localhost:3000";
/** Local admin token written by prepare-dev.mjs. Git ignores the directory. */
export const TOKEN_FILE = path.join(REPO, ".wrangler/admin-token");
