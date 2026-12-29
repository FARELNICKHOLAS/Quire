/**
 * Bundles src/server/mcp-cli.ts -> bin/quire-mcp.mjs using the esbuild instance
 * already shipped inside Astro/Vite so the stdio MCP binary stays 100% synced
 * with src/server/mcp-core.ts, fs-ops.ts, git-ops.ts, security.ts, and audit.ts.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const reqLocal = createRequire(import.meta.url);
const reqAstro = createRequire(reqLocal.resolve("astro"));
const reqVite = createRequire(reqAstro.resolve("vite"));
const esbuild = reqVite("esbuild");

await esbuild.build({
  entryPoints: [path.join(rootDir, "src", "server", "mcp-cli.ts")],
  outfile: path.join(rootDir, "bin", "quire-mcp.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  external: ["yaml", "zod", "diff"],
  banner: {
    js: "#!/usr/bin/env node\n// Generated from src/server/mcp-cli.ts via scripts/build-mcp.mjs — do not edit by hand.",
  },
});

console.log("Built bin/quire-mcp.mjs from src/server/mcp-cli.ts");
