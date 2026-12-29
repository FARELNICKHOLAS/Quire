import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import YAML from "yaml";
import { buildAgentConnectors } from "../src/core/connectors";
import { handleMcpRequest, MCP_TOOLS } from "../src/server/mcp-core";

function getText(res: Awaited<ReturnType<typeof handleMcpRequest>>): string {
  const result = res?.result as { content?: Array<{ text: string }> } | undefined;
  return result?.content?.[0]?.text ?? "";
}

describe("Quire universal full-control MCP connector", () => {
  let tmpVault: string;
  let tmpProject: string;

  beforeAll(async () => {
    tmpVault = await fs.mkdtemp(path.join(os.tmpdir(), "quire-mcp-"));
    tmpProject = await fs.mkdtemp(path.join(os.tmpdir(), "quire-proj-"));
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
    await fs.rm(tmpVault, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    await fs.rm(tmpProject, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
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

  it("supports full read + write agent workflows over MCP (create, edit, snapshot, proof, notes, cases, stacks, receipts, sync, audit)", async () => {
    const init = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
    });
    const initRes = init?.result as {
      serverInfo: { name: string };
      instructions?: string;
    };
    expect(initRes.serverInfo.name).toBe("quire");
    expect(initRes.instructions).toContain("read AND update");

    const toolsList = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
    });
    const listedTools = (toolsList?.result as { tools: Array<{ name: string }> }).tools;
    expect(listedTools.length).toBe(MCP_TOOLS.length);
    expect(listedTools.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        "create_entry",
        "update_entry",
        "save_snapshot",
        "list_revisions",
        "add_proof",
        "list_proof",
        "add_note",
        "save_test_case",
        "get_sidecar",
        "save_stack",
        "list_receipts",
        "sync_target",
        "run_health_audit",
      ])
    );

    // 1. Create a brand-new skill + initial Git snapshot
    const created = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "create_entry",
        arguments: {
          kind: "skill",
          slug: "sql-safe-migration",
          content:
            "---\nname: sql-safe-migration\ndescription: Verify Postgres migrations for table locks.\n---\nCheck {{migration_file}} for blocking ALTER TABLE calls.\n",
          snapshot_message: "quire(sql-safe-migration): initial skill",
        },
      },
    });
    const createdObj = JSON.parse(getText(created));
    expect(createdObj.created).toBe(true);
    expect(createdObj.id).toBe("skills/sql-safe-migration/SKILL.md");
    expect(createdObj.snapshotSha).toBeTruthy();

    // 2. Surgically edit existing skill via find/replace + forward Git snapshot
    const updated = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "update_entry",
        arguments: {
          query: "sql-safe-migration",
          find: "blocking ALTER TABLE calls.",
          replace: "blocking ALTER TABLE calls and missing CONCURRENTLY indexes.",
          snapshot_message: "quire(sql-safe-migration): also catch non-concurrent indexes",
        },
      },
    });
    const updatedObj = JSON.parse(getText(updated));
    expect(updatedObj.updated).toBe(true);
    expect(updatedObj.snapshotSha).toBeTruthy();

    // 3. List revisions & read updated entry
    const revsRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: { name: "list_revisions", arguments: { query: "sql-safe-migration" } },
    });
    const revsObj = JSON.parse(getText(revsRes));
    expect(revsObj.revisions.length).toBeGreaterThanOrEqual(2);

    // 4. Attach Before/After Proof directly via MCP
    const proofRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "add_proof",
        arguments: {
          query: "sql-safe-migration",
          title: "Caught missing CONCURRENTLY index",
          agent: "claude",
          before_content: "Looks good! Index looks fine.",
          after_content: "Warning: CREATE INDEX without CONCURRENTLY locks writes.",
          caption: "Added explicit CONCURRENTLY check to skill body.",
        },
      },
    });
    const proofObj = JSON.parse(getText(proofRes));
    expect(proofObj.saved).toBe(true);

    const listProofRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 7,
      method: "tools/call",
      params: { name: "list_proof", arguments: { query: "sql-safe-migration" } },
    });
    expect(JSON.parse(getText(listProofRes)).items).toHaveLength(1);

    // 5. Pin a commit note + save a {{variable}} test case + read sidecar
    const noteRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 8,
      method: "tools/call",
      params: {
        name: "add_note",
        arguments: {
          query: "sql-safe-migration",
          agent: "claude",
          outcome: "pass",
          text: "Caught locking index on first pass.",
        },
      },
    });
    expect(JSON.parse(getText(noteRes)).pinned).toBe(true);

    const caseRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 9,
      method: "tools/call",
      params: {
        name: "save_test_case",
        arguments: {
          query: "sql-safe-migration",
          name: "Orders index migration",
          values: { migration_file: "0042_add_orders_idx.sql" },
        },
      },
    });
    expect(JSON.parse(getText(caseRes)).saved).toBe(true);

    const sidecarRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "get_sidecar", arguments: { query: "sql-safe-migration" } },
    });
    const sidecar = JSON.parse(getText(sidecarRes));
    expect(sidecar.notes).toHaveLength(1);
    expect(sidecar.cases[0].values.migration_file).toBe("0042_add_orders_idx.sql");

    // 6. Compose and save a brand-new Stack using short names
    const saveStackRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: {
        name: "save_stack",
        arguments: {
          id: "db-review-stack",
          title: "DB Migration Review Stack",
          default_agent: "claude",
          prompt: "pr-review-strict",
          skills: ["sql-safe-migration"],
          rules: { claude: ["CLAUDE.md"] },
          dispatch_mode: "inline",
        },
      },
    });
    const savedStack = JSON.parse(getText(saveStackRes));
    expect(savedStack.stack.prompt).toBe("prompts/pr-review-strict.md");
    expect(savedStack.stack.skills).toEqual(["skills/sql-safe-migration/SKILL.md"]);

    const stackRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "get_stack",
        arguments: {
          stack: "db-review-stack",
          agent: "claude",
          mode: "inline",
          variables: {
            pr_ref: "PR #120",
            migration_file: "0042_add_orders_idx.sql",
          },
        },
      },
    });
    const stackText = getText(stackRes);
    expect(stackText).toContain("Review PR #120 carefully.");
    expect(stackText).toContain("CONCURRENTLY");

    // 7. Log receipt & list receipts
    const receiptRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: {
        name: "log_receipt",
        arguments: {
          stack: "db-review-stack",
          agent: "claude",
          outcome: "pass",
          note: "Worked directly from Claude CLI via MCP",
        },
      },
    });
    expect(getText(receiptRes)).toContain("Saved Quire receipt");

    const listReceiptsRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: { name: "list_receipts", arguments: { stack: "db-review-stack" } },
    });
    expect(JSON.parse(getText(listReceiptsRes)).count).toBe(1);

    // 8. Sync skill directly into a project folder via MCP
    const syncRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: {
        name: "sync_target",
        arguments: {
          query: "sql-safe-migration",
          action: "sync",
          target: "claude",
          scope: "project",
          strategy: "copy",
          project_dir: tmpProject,
        },
      },
    });
    const syncObj = JSON.parse(getText(syncRes));
    expect(syncObj.results[0].state).toBe("linked");
    const syncedFile = await fs.readFile(
      path.join(tmpProject, ".claude", "skills", "sql-safe-migration", "SKILL.md"),
      "utf8"
    );
    expect(syncedFile).toContain("CONCURRENTLY");

    // 8b. Scan project folder via MCP to inspect installed skills & Markdown docs
    await fs.writeFile(path.join(tmpProject, "README.md"), "# Demo Project\n", "utf8");
    const scanRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 155,
      method: "tools/call",
      params: { name: "scan_project", arguments: { project_dir: tmpProject } },
    });
    const scanObj = JSON.parse(getText(scanRes));
    expect(scanObj.counts.skills).toBe(1);
    expect(scanObj.counts.docs).toBe(1);
    expect(scanObj.files.some((f: { title: string }) => f.title === "sql-safe-migration")).toBe(true);
    expect(scanObj.files.some((f: { title: string }) => f.title === "README.md")).toBe(true);

    // 9. Run deterministic health audit via MCP
    const auditRes = await handleMcpRequest(tmpVault, {
      jsonrpc: "2.0",
      id: 16,
      method: "tools/call",
      params: { name: "run_health_audit", arguments: {} },
    });
    const auditObj = JSON.parse(getText(auditRes));
    expect(auditObj.alwaysOnTokens.claude).toBeGreaterThan(0);
  }, 15000);

  it("runs the bundled bin/quire-mcp.mjs binary cleanly over stdio JSON-RPC", async () => {
    const binPath = path.resolve(process.cwd(), "bin", "quire-mcp.mjs");
    const child = spawn(process.execPath, [binPath, tmpVault], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses: Array<Record<string, unknown>> = [];
    const done = new Promise<void>((resolve, reject) => {
      let buf = "";
      child.stdout.on("data", (chunk: Buffer) => {
        buf += chunk.toString("utf8");
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          responses.push(JSON.parse(line));
          if (responses.length >= 2) {
            child.kill();
            resolve();
          }
        }
      });
      child.on("error", reject);
      setTimeout(() => {
        child.kill();
        reject(new Error("Timed out waiting for bin/quire-mcp.mjs stdio response"));
      }, 6000);
    });

    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" })}\n`
    );
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`
    );

    await done;
    expect((responses[0].result as { serverInfo: { version: string } }).serverInfo.version).toBe("0.2.0");
    expect((responses[1].result as { tools: unknown[] }).tools.length).toBe(MCP_TOOLS.length);
  });
});
