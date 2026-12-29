import type { AgentTarget } from "../adapters/types";

export interface AgentMcpConnector {
  target: AgentTarget;
  label: string;
  method: "cli" | "json";
  configPath: string;
  /** Ready-to-run shell command for CLI-based agents (Claude Code, Codex) */
  cliCommand?: string;
  /** Ready-to-paste JSON snippet for config-based agents (Antigravity, Cursor, project .mcp.json) */
  jsonSnippet: string;
  /** Example natural prompt users can type right after connecting */
  examplePrompt: string;
}

function normalizeDisplayPath(p: string): string {
  return p.replace(/\\/g, "/");
}

/**
 * Generates exact, copy-ready MCP connector instructions for Claude Code CLI,
 * Codex, Antigravity (agy), and Cursor pointing at the user's Quire vault.
 */
export function buildAgentConnectors(params: {
  quireRoot: string;
  vaultPath: string;
  projectDir?: string;
}): AgentMcpConnector[] {
  const mcpBin = `${normalizeDisplayPath(params.quireRoot).replace(/\/+$/, "")}/bin/quire-mcp.mjs`;
  const vault = normalizeDisplayPath(params.vaultPath);
  const project = params.projectDir
    ? normalizeDisplayPath(params.projectDir).replace(/\/+$/, "")
    : ".";

  const serverEntry = {
    command: "node",
    args: [mcpBin, vault],
  };

  const standardJson = JSON.stringify(
    {
      mcpServers: {
        quire: serverEntry,
      },
    },
    null,
    2
  );

  return [
    {
      target: "claude",
      label: "Claude Code",
      method: "cli",
      configPath: `${project}/.mcp.json`,
      cliCommand: `claude mcp add quire -- node "${mcpBin}" "${vault}"`,
      jsonSnippet: standardJson,
      examplePrompt: `Use my strict-json-review skill from Quire on this file`,
    },
    {
      target: "codex",
      label: "Codex",
      method: "cli",
      configPath: "~/.codex/config.toml",
      cliCommand: `codex mcp add quire -- node "${mcpBin}" "${vault}"`,
      jsonSnippet: `[mcp_servers.quire]\ncommand = "node"\nargs = ["${mcpBin}", "${vault}"]`,
      examplePrompt: `Run my pr-review-strict stack from Quire`,
    },
    {
      target: "agy",
      label: "Antigravity",
      method: "json",
      configPath: "~/.gemini/antigravity/mcp_config.json",
      jsonSnippet: standardJson,
      examplePrompt: `Read my strict-json-review skill from Quire and check this output`,
    },
    {
      target: "cursor",
      label: "Cursor",
      method: "json",
      configPath: `${project}/.cursor/mcp.json`,
      jsonSnippet: standardJson,
      examplePrompt: `Use the Quire pr-review-strict stack on this diff`,
    },
  ];
}
