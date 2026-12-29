#!/usr/bin/env node
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function printHelp() {
  console.log(`
Quire — Local-first context-stack & run-receipt studio

Usage:
  quire open [vault-path] [--port 4321] [--no-browser]
  quire --help

Options:
  --port <number>   Loopback port on 127.0.0.1 (default: 4321)
  --no-browser      Do not open the browser automatically
`);
}

function openBrowser(url) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help") || args.length === 0) {
  printHelp();
  process.exit(0);
}

const command = args[0];
if (command !== "open") {
  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

let vaultArg = ".";
let port = "4321";
let shouldOpenBrowser = true;

for (let i = 1; i < args.length; i++) {
  const a = args[i];
  if (a === "--no-browser") {
    shouldOpenBrowser = false;
  } else if (a === "--port" && args[i + 1]) {
    port = String(Number(args[++i]) || 4321);
  } else if (!a.startsWith("-")) {
    vaultArg = a;
  }
}

const vaultPath = path.resolve(process.cwd(), vaultArg);
const sessionToken = crypto.randomBytes(24).toString("hex");
const localUrl = `http://127.0.0.1:${port}/`;

const env = {
  ...process.env,
  QUIRE_MODE: "local",
  QUIRE_VAULT_PATH: vaultPath,
  QUIRE_SESSION_TOKEN: sessionToken,
  HOST: "127.0.0.1",
  PORT: port,
};

console.log(`Quire local studio`);
console.log(`  Vault:  ${vaultPath}`);
console.log(`  URL:    ${localUrl}`);
console.log(`  Bind:   127.0.0.1 (loopback only, session token enabled)`);

const builtEntry = path.join(repoRoot, "dist", "server", "entry.mjs");
let child;

if (fs.existsSync(builtEntry)) {
  child = spawn(process.execPath, [builtEntry], {
    cwd: repoRoot,
    env,
    stdio: "inherit",
  });
} else {
  const runner = path.join(repoRoot, "scripts", "run-mode.mjs");
  child = spawn(process.execPath, [runner, "local", "dev"], {
    cwd: repoRoot,
    env,
    stdio: "inherit",
  });
}

if (shouldOpenBrowser) {
  setTimeout(() => openBrowser(localUrl), 1200);
}

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
