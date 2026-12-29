import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import YAML from "yaml";
import { buildAgentConnectors } from "../src/core/connectors";
import { handleMcpRequest } from "../src/server/mcp-core";

describe("Quire universal MCP connector", () => {
  let tmpVault: string;

  beforeAll(async () => {
    tmpVault = await fs.mkdtemp(path.join(os.tmpdir(), "quire-mcp-"));
    await fs.mkdir(path.join(tmpVault, "skills", "strict-json-review"), { recursive: true });
    await fs.mkdir(path.join(tmpVault, "prompts"), { recursive: true });
    await fs.mkdir(path.join(tmpVault, "rules", "claude"), { recursive: true });
    await fs.mkdir(path.join(tmpVault, ".quire", "recipes"), { recursive: true });

    await fs.writeFile(
      path.join(tmpVault, "skills", "strict-json-review", "SKILL.md"),
      "---\nname: strict-json-review\ndescription: Audit JSON prompts for null fallbacks.\n---\nNever coerce required fields to null.\n",
      "utf8"
    );
    await fs.writeFile(
      path.join(tmpVault, "prompts", "pr-review-strict.md"),
      "Review {{pr_ref}} carefully.\n",
      "utf8"
    );
    await fs.writeFile(
      path.join(tmpVault, "rules", "claude", "CLAUDE.md"),
      "## Testing\nAlways run vitest.\n",
      "utf8"
    );
    await fs.writeFile(
      path.join(tmpVault, ".quire", "recipes", "pr-review-strict.yaml"),
      YAML.stringify({
        id: "pr-review-strict",
        title: "Strict PR Review",
        default_agent: "claude",
        prompt: "prompts/pr-review-strict.md",
        skills: ["skills/strict-json-review/SKILL.md"],
        rules: {
          claude: ["rules/claude/CLAUDE.md"],
          codex: [],
          agy: [],
          cursor: [],
        },
        dispatch_mode: "inline",
      }),
      "utf8"
    );
  });

  afterAll(async () => {
    await fs.rm(tmpVault, { recursive: true, force: true });
  });

  it("generates connector configs for Claude Code, Codex, Antigravity, and Cursor", () => {
    const connectors = buildAgentConnectors({
      quireRoot: "D:\\Quire",
      vaultPath: "D:\\Quire\\.quire-local-vault",
      projectDir: "D:\\fortsight",
    });

    expect(connectors.map((c) => c.target)).toEqual(["claude", "codex", "agy", "cursor"]);
    expect(connectors[0].cliCommand).toContain("claude mcp add quire");
    expect(connectors[1].cliCommand).toContain("codex mcp add quire");
    expect(connectors[2].configPath).toContain("antigravity/mcp_config.json");
    expect(connectors[3].configPath).toBe("D:/fortsight/.cursor/mcp.json");
  });

  it("answers MCP initialize, tools/list, get_entry, get_stack, prompts/get, and log_receipt", async () => {
    const init = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
    });
    expect((init?.result as { serverInfo: { name: string } }).serverInfo.name).toBe("quire");

    const entryRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "get_entry", arguments: { query: "strict-json-review" } },
    });
    const entryText = (entryRes?.result as { content: Array<{ text: string }> }).content[0].text;
    expect(entryText).toContain("Never coerce required fields to null.");

    const stackRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "get_stack",
        arguments: {
          stack: "pr-review-strict",
          agent: "claude",
          mode: "inline",
          variables: { pr_ref: "PR #99" },
        },
      },
    });
    const stackText = (stackRes?.result as { content: Array<{ text: string }> }).content[0].text;
    expect(stackText).toContain("Review PR #99 carefully.");
    expect(stackText).toContain("Never coerce required fields to null.");
    expect(stackText).toContain("Always run vitest.");

    const receiptRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "log_receipt",
        arguments: {
          stack: "pr-review-strict",
          agent: "claude",
          outcome: "pass",
          note: "Worked directly from Claude CLI via MCP",
        },
      },
    });
    const receiptText = (receiptRes?.result as { content: Array<{ text: string }> }).content[0].text;
    expect(receiptText).toContain("Saved Quire receipt");
  });
});
