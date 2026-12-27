// @ts-expect-error Written by "npm run build".
import nextWorker from "./.open-next/worker.js";
import { createWorker, type PageRenderer } from "./src/lib/platform/worker";

export default createWorker((nextWorker as { fetch: PageRenderer }).fetch);
