/**
 * Quire Universal MCP Server stdio CLI entrypoint.
 * Bundled to bin/quire-mcp.mjs so Claude Code, Codex, Antigravity (agy), and Cursor
 * share the exact same full-control read/write MCP engine as Quire's local backend.
 */
import path from "node:path";
import readline from "node:readline";
import { getVaultRoot } from "./fs-ops";
import { handleMcpRequest, type JsonRpcRequest } from "./mcp-core";

const explicitArg = process.argv[2];
if (explicitArg) {
  process.env.QUIRE_VAULT_PATH = path.resolve(explicitArg);
}

const vaultRootPromise = getVaultRoot();

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed) as JsonRpcRequest;
    const vaultRoot = await vaultRootPromise;
    const res = await handleMcpRequest(vaultRoot, req);
    if (res) {
      process.stdout.write(`${JSON.stringify(res)}\n`);
    }
  } catch {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      })}\n`
    );
  }
});
