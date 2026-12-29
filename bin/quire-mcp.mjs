#!/usr/bin/env node
/**
 * Quire Universal MCP Server (stdio JSON-RPC 2.0)
 * Connects Claude Code CLI, Codex, Antigravity (agy), and Cursor directly to your Quire vault.
 *
 * Usage:
 *   node bin/quire-mcp.mjs [vault-path]
 */
import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import YAML from "yaml";

const vaultRoot = path.resolve(
  process.argv[2] || process.env.QUIRE_VAULT_PATH || path.join(process.cwd(), ".quire-local-vault")
);

const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = { name: "quire", version: "0.1.0" };

const TOOLS = [
  {
    name: "list_library",
    description:
      "List all plain-file skills, standing rules, prompts, and stacks in the user's Quire library.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["all", "skill", "rule", "prompt", "stack"] },
      },
    },
  },
  {
    name: "get_entry",
    description:
      "Read a Quire skill, rule, or prompt by short name (for example 'strict-json-review') or vault path.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Skill, rule, or prompt name or path." },
      },
      required: ["query"],
    },
  },
  {
    name: "get_stack",
    description:
      "Load a full Quire stack (prompt + attached skills + active rules for your agent) with optional variable values.",
    inputSchema: {
      type: "object",
      properties: {
        stack: { type: "string", description: "Stack id or title (e.g. pr-review-strict)." },
        agent: { type: "string", enum: ["claude", "codex", "agy", "cursor"] },
        mode: { type: "string", enum: ["reference", "inline"] },
        variables: { type: "object", additionalProperties: { type: "string" } },
      },
      required: ["stack"],
    },
  },
  {
    name: "log_receipt",
    description: "Save a usage receipt recording whether a Quire skill or stack worked, was mixed, or broke.",
    inputSchema: {
      type: "object",
      properties: {
        stack: { type: "string" },
        entry: { type: "string" },
        agent: { type: "string", enum: ["claude", "codex", "agy", "cursor", "local"] },
        model_label: { type: "string" },
        outcome: { type: "string", enum: ["pass", "warning", "regression"] },
        note: { type: "string" },
      },
      required: ["agent", "outcome", "note"],
    },
  },
];

function parseFrontmatter(content) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!m) return { data: {}, body: content };
  let data = {};
  try {
    const parsed = YAML.parse(m[1]);
    if (parsed && typeof parsed === "object") data = parsed;
  } catch {
    data = {};
  }
  return { data, body: content.slice(m[0].length) };
}

function renderVars(text, vars = {}) {
  return text.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, name) => {
    const v = vars[name];
    return typeof v === "string" && v.length > 0 ? v : full;
  });
}

async function walkMarkdown(dir, results = []) {
  let list;
  try {
    list = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const ent of list) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      await walkMarkdown(full, results);
    } else if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
      results.push(path.relative(vaultRoot, full).replace(/\\/g, "/"));
    }
  }
  return results;
}

async function loadEntries() {
  const rels = [
    ...(await walkMarkdown(path.join(vaultRoot, "skills"))),
    ...(await walkMarkdown(path.join(vaultRoot, "rules"))),
    ...(await walkMarkdown(path.join(vaultRoot, "prompts"))),
  ];
  const entries = [];
  for (const rel of rels) {
    const content = await fs.readFile(path.join(vaultRoot, rel), "utf8");
    const kind = rel.startsWith("skills/") ? "skill" : rel.startsWith("rules/") ? "rule" : "prompt";
    const fm = parseFrontmatter(content);
    const title =
      kind === "skill"
        ? (typeof fm.data.name === "string" && fm.data.name.trim()) || rel.split("/")[1] || rel
        : rel.split("/").pop() || rel;
    const description = typeof fm.data.description === "string" ? fm.data.description.trim() : "";
    entries.push({ id: rel, title, kind, description, content, body: fm.body });
  }
  return entries;
}

async function loadRecipes() {
  const dir = path.join(vaultRoot, ".quire", "recipes");
  let files = [];
  try {
    files = (await fs.readdir(dir)).filter((f) => /\.ya?ml$/i.test(f));
  } catch {
    return [];
  }
  const out = [];
  for (const f of files) {
    try {
      const raw = await fs.readFile(path.join(dir, f), "utf8");
      const parsed = YAML.parse(raw);
      if (parsed && parsed.id) out.push(parsed);
    } catch {
      // skip invalid recipe
    }
  }
  return out;
}

async function renderStack(stackQuery, agentOverride, mode = "inline", vars = {}) {
  const [recipes, entries] = await Promise.all([loadRecipes(), loadEntries()]);
  const q = String(stackQuery || "").toLowerCase();
  const recipe =
    recipes.find((r) => r.id.toLowerCase() === q || (r.title || "").toLowerCase() === q) ||
    recipes.find((r) => r.id.toLowerCase().includes(q) || (r.title || "").toLowerCase().includes(q));
  if (!recipe) throw new Error(`Stack not found: ${stackQuery}`);

  const agent = agentOverride || recipe.default_agent || "claude";
  const promptEntry = entries.find((e) => e.id === recipe.prompt);
  if (!promptEntry) throw new Error(`Prompt missing: ${recipe.prompt}`);

  const skillEntries = (recipe.skills || [])
    .map((id) => entries.find((e) => e.id === id))
    .filter(Boolean);
  const ruleEntries = ((recipe.rules && recipe.rules[agent]) || [])
    .map((id) => entries.find((e) => e.id === id))
    .filter(Boolean);

  const sections = [];
  if (mode === "reference") {
    const refs = [];
    for (const s of skillEntries) refs.push(`- Skill \`${s.title}\` (${s.id})`);
    for (const r of ruleEntries) refs.push(`- Rule \`${r.id}\``);
    if (refs.length) sections.push(refs.join("\n"));
    sections.push(renderVars(promptEntry.body.trim(), vars));
  } else {
    for (const r of ruleEntries) {
      sections.push(`<!-- Rule: ${r.id} -->\n${r.body.trim()}`);
    }
    for (const s of skillEntries) {
      sections.push(`<skill name="${s.title}" source="${s.id}">\n${renderVars(s.body.trim(), vars)}\n</skill>`);
    }
    sections.push(renderVars(promptEntry.body.trim(), vars));
  }
  return { recipe, agent, text: sections.join("\n\n") };
}

async function handle(req) {
  if (req.id === undefined) return null;
  const id = req.id;
  const params = req.params || {};

  try {
    if (req.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, prompts: {}, resources: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }
    if (req.method === "ping") return { jsonrpc: "2.0", id, result: {} };
    if (req.method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };

    if (req.method === "prompts/list") {
      const [recipes, entries] = await Promise.all([loadRecipes(), loadEntries()]);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          prompts: [
            ...recipes.map((r) => ({
              name: r.id,
              description: r.description || `Quire Stack: ${r.title}`,
              arguments: [{ name: "agent", required: false }],
            })),
            ...entries
              .filter((e) => e.kind === "skill" || e.kind === "prompt")
              .map((e) => ({
                name: e.title.replace(/\.md$/i, ""),
                description: e.description || `Quire ${e.kind}`,
                arguments: [],
              })),
          ],
        },
      };
    }

    if (req.method === "prompts/get") {
      const name = String(params.name || "");
      const args = params.arguments || {};
      const recipes = await loadRecipes();
      if (recipes.some((r) => r.id.toLowerCase() === name.toLowerCase())) {
        const res = await renderStack(name, args.agent, "inline", args);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            description: res.recipe.title,
            messages: [{ role: "user", content: { type: "text", text: res.text } }],
          },
        };
      }
      const entries = await loadEntries();
      const match = entries.find(
        (e) =>
          e.title.toLowerCase() === name.toLowerCase() ||
          e.title.replace(/\.md$/i, "").toLowerCase() === name.toLowerCase() ||
          e.id.toLowerCase() === name.toLowerCase()
      );
      if (!match) {
        return { jsonrpc: "2.0", id, error: { code: -32602, message: `Not found: ${name}` } };
      }
      return {
        jsonrpc: "2.0",
        id,
        result: {
          description: match.title,
          messages: [{ role: "user", content: { type: "text", text: match.content } }],
        },
      };
    }

    if (req.method === "resources/list") {
      const entries = await loadEntries();
      return {
        jsonrpc: "2.0",
        id,
        result: {
          resources: entries.map((e) => ({
            uri: `quire://entry/${e.id}`,
            name: e.title,
            description: e.description || e.kind,
            mimeType: "text/markdown",
          })),
        },
      };
    }

    if (req.method === "resources/read") {
      const uri = String(params.uri || "");
      const entryId = uri.replace(/^quire:\/\/entry\//, "");
      if (!entryId || entryId.includes("..") || path.isAbsolute(entryId)) {
        return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid URI" } };
      }
      const text = await fs.readFile(path.join(vaultRoot, entryId), "utf8");
      return {
        jsonrpc: "2.0",
        id,
        result: { contents: [{ uri, mimeType: "text/markdown", text }] },
      };
    }

    if (req.method === "tools/call") {
      const name = String(params.name || "");
      const args = params.arguments || {};

      if (name === "list_library") {
        const kind = String(args.kind || "all");
        const [entries, recipes] = await Promise.all([loadEntries(), loadRecipes()]);
        const lines = [];
        if (kind === "all" || kind === "stack") {
          lines.push("## Stacks");
          for (const r of recipes) lines.push(`- ${r.id}: ${r.title}`);
        }
        const filtered =
          kind === "all" ? entries : kind === "stack" ? [] : entries.filter((e) => e.kind === kind);
        if (filtered.length) {
          lines.push("## Files");
          for (const e of filtered) {
            lines.push(`- [${e.kind}] ${e.title} (${e.id})${e.description ? `: ${e.description}` : ""}`);
          }
        }
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: lines.join("\n") }] } };
      }

      if (name === "get_entry") {
        const q = String(args.query || "").toLowerCase();
        const entries = await loadEntries();
        const match =
          entries.find(
            (e) =>
              e.id.toLowerCase() === q ||
              e.title.toLowerCase() === q ||
              e.title.replace(/\.md$/i, "").toLowerCase() === q
          ) || entries.find((e) => e.title.toLowerCase().includes(q) || e.id.toLowerCase().includes(q));
        if (!match) {
          return {
            jsonrpc: "2.0",
            id,
            result: { isError: true, content: [{ type: "text", text: `Entry not found: ${args.query}` }] },
          };
        }
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: match.content }] },
        };
      }

      if (name === "get_stack") {
        const res = await renderStack(args.stack, args.agent, args.mode || "inline", args.variables || {});
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: res.text }] },
        };
      }

      if (name === "log_receipt") {
        const created_at = new Date().toISOString();
        const recId = `${created_at.slice(0, 19).replace(/:/g, "-")}-${String(args.stack || args.entry || "run").replace(/[^a-z0-9-]+/gi, "-").toLowerCase()}`;
        const receipt = {
          id: recId,
          created_at,
          recipe_id: args.stack || undefined,
          agent: args.agent || "claude",
          model_label: args.model_label || undefined,
          prompt: { id: String(args.entry || args.stack || "mcp-run"), sha: "HEAD" },
          skills_used: [],
          rules_active: [],
          combined_tokens_est: 0,
          outcome: args.outcome || "pass",
          note: String(args.note || "Logged via Quire MCP"),
        };
        const dir = path.join(vaultRoot, ".quire", "receipts");
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(path.join(dir, `${recId}.yaml`), YAML.stringify(receipt), "utf8");
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Saved receipt ${recId}` }] },
        };
      }

      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } };
    }

    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${req.method}` } };
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message: err instanceof Error ? err.message : "Server error" },
    };
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    const res = await handle(req);
    if (res) {
      process.stdout.write(`${JSON.stringify(res)}\n`);
    }
  } catch {
    process.stdout.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`
    );
  }
});
