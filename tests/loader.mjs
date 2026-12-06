import { statSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXTS = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"];

function isFile(p) {
  try { return statSync(p).isFile(); } catch { return false; }
}

function tryFile(base) {
  for (const ext of EXTS) {
    const p = base + ext;
    if (isFile(p)) return pathToFileURL(p).href;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server" || specifier === "next/headers") {
      return nextResolve(specifier + ".js", context);
    }
    if (specifier.startsWith("@/")) {
      const url = tryFile(resolve(root, specifier.slice(2)));
      if (url) return { url, shortCircuit: true };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
      const url = tryFile(base);
      if (url) return { url, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
