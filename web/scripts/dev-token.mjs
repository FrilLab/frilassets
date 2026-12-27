// Create a local admin identity: writes its public key to .dev.vars (ignored by Git) and prints the token.
import fs from "node:fs";
import path from "node:path";
import { createLocalIdentity, formatVars } from "./lib/token.mjs";

const file = path.resolve(import.meta.dirname, "../.dev.vars");
const { token, vars } = createLocalIdentity();
const kept = fs.existsSync(file)
  ? fs.readFileSync(file, "utf8").split("\n").filter((line) => line && !Object.keys(vars).some((key) => line.startsWith(`${key}=`)))
  : [];
fs.writeFileSync(file, `${kept.map((line) => `${line}\n`).join("")}${formatVars(vars)}`, { mode: 0o600 });
console.log(token);
