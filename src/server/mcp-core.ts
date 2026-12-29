import {
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type DispatchMode,
  type EntryKind,
  type EvidenceKind,
  type ReceiptAgent,
  type ReceiptOutcome,
  type Recipe,
} from "../adapters/types";
import { composeContextStack, formatReceiptSha, getRecipeRuleIds } from "../core/recipes";
import { extractVariables } from "../core/variables";
import {
  appendEntryEvidence,
  appendVaultReceipt,
  commitEntrySnapshot,
  createVaultEntry,
  getEnrichedRevisions,
  getFileAtRevision,
  inspectEntryTargets,
  listEntryEvidence,
  listVaultEntries,
  listVaultEntryRefs,
  listVaultReceipts,
  listVaultRecipes,
  readConfig,
  readEntrySidecar,
  readVaultEntry,
  runLocalAudit,
  saveVaultRecipe,
  scanProjectDirectory,
  setActiveProjectDirectory,
  syncEntryTarget,
  unlinkEntryTarget,
  writeEntrySidecar,
  writeVaultEntry,
  type VaultEntryRef,
} from "./fs-ops";

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

const SERVER_INFO = {
  name: "quire",
  version: "1.0.0",
};

const PROTOCOL_VERSION = "2024-11-05";

const SERVER_INSTRUCTIONS =
  "Quire is the user's local-first Markdown library for AI skills (SKILL.md), standing rules (CLAUDE.md, AGENTS.md, agy rules, Cursor .mdc), prompts, composed stacks, before/after proofs, pinned notes, saved variable cases, and SHA-pinned run receipts. Use these tools to read AND update anything inside Quire directly — creating or editing skills/rules/prompts, saving Git snapshots, attaching before/after proof, pinning commit notes, saving variable test cases, composing stacks, logging receipts, syncing files into project/global agent folders, and running deterministic health audits.";

export const MCP_TOOLS = [
  {
    name: "list_library",
    description:
      "List all plain-file skills, standing rules, prompts, and composed stacks in the user's Quire vault.",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["all", "skill", "rule", "prompt", "stack"],
          description: "Optional filter by entry type.",
        },
      },
    },
  },
  {
    name: "get_entry",
    description:
      "Read a Quire skill, rule, or prompt by short name (e.g. 'strict-json-review' or 'CLAUDE.md') or vault path, including head SHA, variables, and counts.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the skill, rule, or prompt.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "list_revisions",
    description:
      "List Git revision history for a Quire entry (with pinned note agents and proof IDs), or fetch historical content at a specific commit SHA.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the entry.",
        },
        sha: {
          type: "string",
          description: "Optional commit SHA to read the full historical Markdown content at that revision.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "create_entry",
    description:
      "Create a new pure Markdown skill (skills/<slug>/SKILL.md), standing rule (rules/<agent>/<slug>.md|.mdc), or prompt (prompts/<slug>.md) in Quire.",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["skill", "rule", "prompt"],
          description: "Type of vault entry to create.",
        },
        slug: {
          type: "string",
          description: "Short kebab-case name (e.g. 'nextjs-route-guard' or 'sql-review').",
        },
        content: {
          type: "string",
          description: "Full pure Markdown content (with YAML frontmatter for SKILL.md / .mdc).",
        },
        agent_owner: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Required when kind is 'rule' — which agent owns this standing rule file.",
        },
        snapshot_message: {
          type: "string",
          description: "Optional Git snapshot commit message to commit the new file immediately.",
        },
      },
      required: ["kind", "slug"],
    },
  },
  {
    name: "update_entry",
    description:
      "Edit an existing Quire skill, rule, or prompt on disk. Pass full 'content' to replace the file, OR pass 'find' + 'replace' for a surgical text edit. Optionally commits a forward Git snapshot.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the entry to edit.",
        },
        content: {
          type: "string",
          description: "Full replacement Markdown content (mutually exclusive with find/replace).",
        },
        find: {
          type: "string",
          description: "Exact substring to replace (use with 'replace').",
        },
        replace: {
          type: "string",
          description: "Replacement text for 'find'.",
        },
        replace_all: {
          type: "boolean",
          description: "Replace every occurrence of 'find' (default false: requires unique match).",
        },
        snapshot_message: {
          type: "string",
          description: "Optional Git commit message to save a forward snapshot right after editing.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "save_snapshot",
    description:
      "Save a safe forward Git snapshot commit (never rewrites history) for an entry in Quire.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the entry.",
        },
        message: {
          type: "string",
          description: "Short one-line snapshot note (e.g. 'Tighten JSON null-fallback trigger').",
        },
      },
      required: ["query", "message"],
    },
  },
  {
    name: "add_proof",
    description:
      "Attach a Before/After Evidence proof pair to an entry in .quire/evidence/ so the Quire Revision Scrubber displays side-by-side proof that an edit improved agent output.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path this proof belongs to.",
        },
        title: {
          type: "string",
          description: "Short proof headline (e.g. 'Stopped coercing missing fields to null').",
        },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Which AI agent produced this before/after result.",
        },
        before_content: {
          type: "string",
          description: "Output, diff, or terminal snippet before the edit.",
        },
        after_content: {
          type: "string",
          description: "Output, diff, or terminal snippet after the edit.",
        },
        caption: {
          type: "string",
          description: "Concise explanation of what changed and why it worked.",
        },
        before_sha: {
          type: "string",
          description: "Optional commit SHA before the edit (defaults to previous revision or 'before').",
        },
        after_sha: {
          type: "string",
          description: "Optional commit SHA after the edit (defaults to current HEAD SHA).",
        },
        before_label: {
          type: "string",
          description: "Optional label for the before pane (e.g. 'Before · v1').",
        },
        after_label: {
          type: "string",
          description: "Optional label for the after pane (e.g. 'After · v2').",
        },
        kind: {
          type: "string",
          enum: ["text", "diff"],
          description: "Format for both panes (default 'text').",
        },
      },
      required: ["query", "title", "agent", "before_content", "after_content", "caption"],
    },
  },
  {
    name: "list_proof",
    description: "List all Before/After Evidence proof items attached to a Quire entry.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "add_note",
    description:
      "Pin an agent-colored note onto a revision of a Quire entry (stored in .quire/notes/).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path.",
        },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
        },
        text: {
          type: "string",
          description: "Short observation or reminder pinned to this commit.",
        },
        outcome: {
          type: "string",
          enum: ["pass", "warning", "regression"],
          description: "Result signal for this note (default 'pass').",
        },
        sha: {
          type: "string",
          description: "Optional commit SHA to pin to (defaults to current head SHA).",
        },
      },
      required: ["query", "agent", "text"],
    },
  },
  {
    name: "save_test_case",
    description:
      "Save or update a named {{variable}} test case preset in .quire/cases/ for an entry.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path containing {{variables}}.",
        },
        name: {
          type: "string",
          description: "Preset name (e.g. 'Null fallback regression').",
        },
        values: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Map of variable name -> filled string value.",
        },
      },
      required: ["query", "name", "values"],
    },
  },
  {
    name: "get_sidecar",
    description:
      "Read an entry's pinned commit notes (.quire/notes/) and saved {{variable}} test cases (.quire/cases/).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_stack",
    description:
      "Render a complete Quire context stack (prompt + attached skills + active rules for the target agent) with variables filled in.",
    inputSchema: {
      type: "object",
      properties: {
        stack: {
          type: "string",
          description: "Stack/recipe id or title (e.g. 'pr-review-strict').",
        },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Target AI agent (defaults to stack default_agent).",
        },
        mode: {
          type: "string",
          enum: ["reference", "inline"],
          description: "Use 'inline' to embed full skill and rule bodies directly.",
        },
        variables: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Optional key-value map for {{variable}} placeholders.",
        },
      },
      required: ["stack"],
    },
  },
  {
    name: "save_stack",
    description:
      "Create or update a composed Quire Stack/Recipe in .quire/recipes/<id>.yaml combining a base prompt, attached skills, and per-agent standing rules.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Kebab-case stack id (e.g. 'nextjs-pr-review').",
        },
        title: {
          type: "string",
          description: "Human-readable stack title.",
        },
        description: {
          type: "string",
          description: "Optional short description of when to use this stack.",
        },
        default_agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Default target agent (default 'claude').",
        },
        prompt: {
          type: "string",
          description: "Base prompt short name or vault path.",
        },
        skills: {
          type: "array",
          items: { type: "string" },
          description: "List of skill short names or vault paths to attach.",
        },
        rules: {
          type: "object",
          properties: {
            claude: { type: "array", items: { type: "string" } },
            codex: { type: "array", items: { type: "string" } },
            agy: { type: "array", items: { type: "string" } },
            cursor: { type: "array", items: { type: "string" } },
          },
          description: "Optional per-agent rule file names or vault paths.",
        },
        dispatch_mode: {
          type: "string",
          enum: ["reference", "inline"],
          description: "Default dispatch mode (default 'inline').",
        },
      },
      required: ["id", "title", "prompt"],
    },
  },
  {
    name: "log_receipt",
    description:
      "Save an immutable SHA-pinned usage receipt in .quire/receipts/ recording whether a stack or skill worked, was mixed, or broke.",
    inputSchema: {
      type: "object",
      properties: {
        stack: { type: "string", description: "Optional recipe/stack id." },
        entry: { type: "string", description: "Prompt or skill name/id used." },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor", "local"],
        },
        model_label: { type: "string" },
        outcome: {
          type: "string",
          enum: ["pass", "warning", "regression"],
        },
        note: { type: "string" },
      },
      required: ["agent", "outcome", "note"],
    },
  },
  {
    name: "list_receipts",
    description:
      "List recent SHA-pinned Usage Receipts from .quire/receipts/ to see what worked or regressed.",
    inputSchema: {
      type: "object",
      properties: {
        stack: { type: "string", description: "Optional stack/recipe id filter." },
        entry: { type: "string", description: "Optional entry name or path filter." },
        limit: { type: "number", description: "Max receipts to return (default 20)." },
      },
    },
  },
  {
    name: "sync_target",
    description:
      "Inspect, sync (copy or symlink), or unlink a Quire skill, rule, or prompt into Claude Code, Codex, Antigravity (agy), or Cursor (project folder or global scope).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or vault path to inspect or sync.",
        },
        action: {
          type: "string",
          enum: ["sync", "inspect", "unlink"],
          description: "Action to perform (default 'sync').",
        },
        target: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor", "all"],
          description: "Target agent tool (or 'all' to apply across all 4 tools).",
        },
        scope: {
          type: "string",
          enum: ["project", "global"],
          description: "Save inside the active project folder (default) or global agent home dir.",
        },
        strategy: {
          type: "string",
          enum: ["copy", "symlink"],
          description: "Write a clean portable copy (default) or create a symlink.",
        },
        project_dir: {
          type: "string",
          description: "Optional project folder path to set as Quire's active project folder before syncing.",
        },
        confirm_backup: {
          type: "boolean",
          description: "Set true to back up and replace an existing differing file at the destination.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "scan_project",
    description:
      "Scan a project directory to see every installed AI skill (SKILL.md), standing rule (CLAUDE.md, AGENTS.md, GEMINI.md, .cursor/rules/*.mdc), reusable prompt, and root Markdown file.",
    inputSchema: {
      type: "object",
      properties: {
        project_dir: {
          type: "string",
          description: "Optional project directory path (defaults to Quire's active project folder).",
        },
        include_content: {
          type: "boolean",
          description: "Include full file contents in the response (default false: returns metadata + paths).",
        },
      },
    },
  },
  {
    name: "run_health_audit",
    description:
      "Run Quire's deterministic audit: always-on token weight per agent, overlapping skill trigger descriptions, and missing cross-agent rules.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

function okText(text: string) {
  return {
    content: [{ type: "text", text }],
  };
}

function errText(text: string) {
  return {
    isError: true,
    content: [{ type: "text", text }],
  };
}

function findEntryMatch<T extends Pick<VaultEntryRef, "id" | "title">>(
  entries: T[],
  query: string
): T | undefined {
  const q = query.trim().toLowerCase().replace(/\\/g, "/");
  if (!q) return undefined;
  return (
    entries.find(
      (e) =>
        e.id.toLowerCase() === q ||
        e.title.toLowerCase() === q ||
        e.title.replace(/\.(md|mdc)$/i, "").toLowerCase() === q
    ) ??
    entries.find(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q)
    )
  );
}

/**
 * Pure JSON-RPC 2.0 MCP request handler backed directly by a local Quire vault on disk.
 * Works identically over stdio (Claude Code, Codex, Antigravity, Cursor) and in unit tests.
 */
export async function handleMcpRequest(
  vaultRoot: string,
  req: JsonRpcRequest
): Promise<JsonRpcResponse | null> {
  // Notifications carry no id and expect no reply
  if (req.id === undefined) {
    return null;
  }

  const id = req.id;
  const params = req.params ?? {};

  try {
    switch (req.method) {
      case "initialize": {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {
              tools: {},
              prompts: {},
              resources: {},
            },
            serverInfo: SERVER_INFO,
            instructions: SERVER_INSTRUCTIONS,
          },
        };
      }

      case "ping": {
        return { jsonrpc: "2.0", id, result: {} };
      }

      case "tools/list": {
        return {
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS },
        };
      }

      case "prompts/list": {
        const [recipes, entries] = await Promise.all([
          listVaultRecipes(vaultRoot),
          listVaultEntryRefs(vaultRoot),
        ]);

        const prompts = [
          ...recipes.map((r) => ({
            name: r.id,
            description: r.description ?? `Quire Stack: ${r.title}`,
            arguments: [
              {
                name: "agent",
                description: "Target agent (claude, codex, agy, cursor)",
                required: false,
              },
            ],
          })),
          ...entries
            .filter((e) => e.kind === "skill" || e.kind === "prompt")
            .map((e) => ({
              name: e.title.replace(/\.md$/i, ""),
              description: e.description ?? `Quire ${e.kind}: ${e.id}`,
              arguments: [],
            })),
        ];

        return { jsonrpc: "2.0", id, result: { prompts } };
      }

      case "prompts/get": {
        const name = String(params.name ?? "").trim();
        const promptArgs = (params.arguments as Record<string, string> | undefined) ?? {};
        if (!name) {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: "Missing prompt name" },
          };
        }

        const recipes = await listVaultRecipes(vaultRoot);
        const matchedRecipe = recipes.find(
          (r) => r.id.toLowerCase() === name.toLowerCase()
        );

        if (matchedRecipe) {
          const agent = (promptArgs.agent as AgentTarget) || matchedRecipe.default_agent;
          const rendered = await renderRecipeForMcp(
            vaultRoot,
            matchedRecipe.id,
            agent,
            "inline",
            promptArgs
          );
          return {
            jsonrpc: "2.0",
            id,
            result: {
              description: matchedRecipe.title,
              messages: [
                {
                  role: "user",
                  content: { type: "text", text: rendered.renderedText },
                },
              ],
            },
          };
        }

        const entries = await listVaultEntryRefs(vaultRoot);
        const match = findEntryMatch(entries, name);
        if (!match) {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: `Prompt or skill not found: ${name}` },
          };
        }
        const doc = await readVaultEntry(vaultRoot, match.id);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            description: match.title,
            messages: [
              {
                role: "user",
                content: { type: "text", text: doc.content },
              },
            ],
          },
        };
      }

      case "resources/list": {
        const [entries, recipes] = await Promise.all([
          listVaultEntryRefs(vaultRoot),
          listVaultRecipes(vaultRoot),
        ]);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            resources: [
              ...entries.map((e) => ({
                uri: `quire://entry/${e.id}`,
                name: e.title,
                description: e.description ?? `${e.kind} (${e.tokensTotal} est. tok)`,
                mimeType: "text/markdown",
              })),
              ...recipes.map((r) => ({
                uri: `quire://stack/${r.id}`,
                name: r.title,
                description: r.description ?? `Composed stack (${r.skills.length} skills)`,
                mimeType: "text/markdown",
              })),
            ],
          },
        };
      }

      case "resources/read": {
        const uri = String(params.uri ?? "");
        if (uri.startsWith("quire://entry/")) {
          const entryId = uri.slice("quire://entry/".length);
          const doc = await readVaultEntry(vaultRoot, entryId);
          return {
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: "text/markdown",
                  text: doc.content,
                },
              ],
            },
          };
        }
        if (uri.startsWith("quire://stack/")) {
          const stackId = uri.slice("quire://stack/".length);
          const rendered = await renderRecipeForMcp(vaultRoot, stackId, undefined, "inline", {});
          return {
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: "text/markdown",
                  text: rendered.renderedText,
                },
              ],
            },
          };
        }
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unsupported resource URI: ${uri}` },
        };
      }

      case "tools/call": {
        const toolName = String(params.name ?? "");
        const args = (params.arguments as Record<string, unknown> | undefined) ?? {};

        if (toolName === "list_library") {
          const kind = String(args.kind ?? "all");
          const [entries, recipes] = await Promise.all([
            listVaultEntries(vaultRoot),
            listVaultRecipes(vaultRoot),
          ]);

          const lines: string[] = [];
          if (kind === "all" || kind === "stack") {
            lines.push("## Stacks");
            if (recipes.length === 0) {
              lines.push("- (none)");
            } else {
              for (const r of recipes) {
                lines.push(
                  `- ${r.id}: ${r.title} (${r.skills.length} skills, default ${r.default_agent}, prompt ${r.prompt})`
                );
              }
            }
          }
          const filtered =
            kind === "all"
              ? entries
              : kind === "stack"
              ? []
              : entries.filter((e) => e.kind === kind);

          if (filtered.length > 0) {
            lines.push("## Files");
            for (const e of filtered) {
              const status = `${formatReceiptSha(e.headSha, e.dirty)}, ${e.tokensTotal} tok, ${e.evidenceCount} proofs, ${e.noteCount} notes`;
              lines.push(
                `- [${e.kind}] ${e.title} (${e.id} | ${status})${
                  e.description ? `: ${e.description}` : ""
                }`
              );
            }
          }
          return { jsonrpc: "2.0", id, result: okText(lines.join("\n")) };
        }

        if (toolName === "get_entry") {
          const query = String(args.query ?? "").trim();
          if (!query) {
            return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing query" } };
          }
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const [doc, revs, sidecar, proofs] = await Promise.all([
            readVaultEntry(vaultRoot, match.id),
            getEnrichedRevisions(vaultRoot, match.id),
            readEntrySidecar(vaultRoot, match.id),
            listEntryEvidence(vaultRoot, match.id),
          ]);
          const vars = extractVariables(doc.content);
          const metaHeader = [
            `<!-- Quire ${match.kind}: ${match.id} @ ${formatReceiptSha(doc.headSha, doc.dirty)}`,
            `tokens: ${match.tokensTotal} (desc ${match.tokensDescription}, body ${match.tokensBody})`,
            `revisions: ${revs.length} | notes: ${sidecar.notes.length} | proofs: ${proofs.length}`,
            vars.length > 0 ? `variables: ${vars.map((v) => `{{${v}}}`).join(", ")}` : `variables: none`,
            `-->`,
          ].join(" | ");
          return {
            jsonrpc: "2.0",
            id,
            result: okText(`${metaHeader}\n\n${doc.content}`),
          };
        }

        if (toolName === "list_revisions") {
          const query = String(args.query ?? "").trim();
          const sha = args.sha ? String(args.sha).trim() : undefined;
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          if (sha) {
            const historical = await getFileAtRevision(vaultRoot, match.id, sha);
            return {
              jsonrpc: "2.0",
              id,
              result: okText(`<!-- ${match.id} @ ${sha} -->\n\n${historical}`),
            };
          }
          const revs = await getEnrichedRevisions(vaultRoot, match.id);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ entryId: match.id, revisions: revs }, null, 2)),
          };
        }

        if (toolName === "create_entry") {
          const kind = String(args.kind ?? "") as EntryKind;
          const slug = String(args.slug ?? "").trim();
          const content = typeof args.content === "string" ? args.content : undefined;
          const agentOwner = args.agent_owner as AgentTarget | undefined;
          const snapshotMsg =
            typeof args.snapshot_message === "string" ? args.snapshot_message.trim() : "";

          if (!["skill", "rule", "prompt"].includes(kind) || !slug) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "create_entry requires kind ('skill'|'rule'|'prompt') and slug." },
            };
          }

          const created = await createVaultEntry(vaultRoot, {
            kind,
            slug,
            agentOwner,
            content,
          });

          let snapSha: string | undefined;
          if (snapshotMsg) {
            const rev = await commitEntrySnapshot(vaultRoot, created.id, snapshotMsg);
            snapSha = rev.shortSha;
          }

          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  created: true,
                  id: created.id,
                  title: created.title,
                  kind: created.kind,
                  tokensTotal: created.tokensTotal,
                  snapshotSha: snapSha ?? null,
                },
                null,
                2
              )
            ),
          };
        }

        if (toolName === "update_entry") {
          const query = String(args.query ?? "").trim();
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }

          const doc = await readVaultEntry(vaultRoot, match.id);
          let nextContent: string;

          if (typeof args.content === "string") {
            nextContent = args.content;
          } else if (typeof args.find === "string" && typeof args.replace === "string") {
            const findStr = args.find;
            if (!findStr) {
              return { jsonrpc: "2.0", id, result: errText("'find' must not be empty.") };
            }
            const occurrences = doc.content.split(findStr).length - 1;
            if (occurrences === 0) {
              return {
                jsonrpc: "2.0",
                id,
                result: errText(`Could not find exact text in ${match.id}. Read the entry first with get_entry.`),
              };
            }
            const replaceAll = Boolean(args.replace_all);
            if (!replaceAll && occurrences > 1) {
              return {
                jsonrpc: "2.0",
                id,
                result: errText(
                  `Found ${occurrences} occurrences in ${match.id}. Provide more context in 'find' or set replace_all: true.`
                ),
              };
            }
            nextContent = replaceAll
              ? doc.content.split(findStr).join(args.replace)
              : doc.content.replace(findStr, args.replace);
          } else {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: "update_entry requires either 'content' or both 'find' and 'replace'.",
              },
            };
          }

          const updated = await writeVaultEntry(vaultRoot, match.id, nextContent, doc.mtimeMs);

          const snapshotMsg =
            typeof args.snapshot_message === "string" ? args.snapshot_message.trim() : "";
          let snapSha: string | undefined;
          if (snapshotMsg) {
            const rev = await commitEntrySnapshot(vaultRoot, match.id, snapshotMsg);
            snapSha = rev.shortSha;
          }

          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  updated: true,
                  id: updated.id,
                  headSha: snapSha ?? updated.headSha,
                  dirty: snapSha ? false : updated.dirty,
                  snapshotSha: snapSha ?? null,
                },
                null,
                2
              )
            ),
          };
        }

        if (toolName === "save_snapshot") {
          const query = String(args.query ?? "").trim();
          const message = String(args.message ?? "").trim();
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const rev = await commitEntrySnapshot(
            vaultRoot,
            match.id,
            message || `quire(${match.id}): update content`
          );
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  committed: true,
                  entryId: match.id,
                  sha: rev.sha,
                  shortSha: rev.shortSha,
                  message: rev.message,
                },
                null,
                2
              )
            ),
          };
        }

        if (toolName === "add_proof") {
          const query = String(args.query ?? "").trim();
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const revs = await getEnrichedRevisions(vaultRoot, match.id);
          const afterSha =
            typeof args.after_sha === "string" && args.after_sha.trim()
              ? args.after_sha.trim()
              : revs[0]?.sha ?? "HEAD";
          const beforeSha =
            typeof args.before_sha === "string" && args.before_sha.trim()
              ? args.before_sha.trim()
              : revs[1]?.sha ?? revs[0]?.sha ?? "before";
          const kind = (args.kind === "diff" ? "diff" : "text") as EvidenceKind;

          const created = await appendEntryEvidence(vaultRoot, {
            entryId: match.id,
            title: String(args.title ?? "").trim(),
            agent: (args.agent as AgentTarget) ?? "claude",
            before_sha: beforeSha,
            before_label:
              typeof args.before_label === "string" ? args.before_label : `Before (${beforeSha.slice(0, 7)})`,
            before_content: String(args.before_content ?? ""),
            before_kind: kind,
            after_sha: afterSha,
            after_label:
              typeof args.after_label === "string" ? args.after_label : `After (${afterSha.slice(0, 7)})`,
            after_content: String(args.after_content ?? ""),
            after_kind: kind,
            caption: String(args.caption ?? "").trim(),
          });

          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  saved: true,
                  proofId: created.id,
                  entryId: created.entryId,
                  title: created.title,
                  agent: created.agent,
                  before_sha: created.before_sha,
                  after_sha: created.after_sha,
                },
                null,
                2
              )
            ),
          };
        }

        if (toolName === "list_proof") {
          const query = String(args.query ?? "").trim();
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const items = await listEntryEvidence(vaultRoot, match.id);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ entryId: match.id, items }, null, 2)),
          };
        }

        if (toolName === "add_note") {
          const query = String(args.query ?? "").trim();
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const [sidecar, doc] = await Promise.all([
            readEntrySidecar(vaultRoot, match.id),
            readVaultEntry(vaultRoot, match.id),
          ]);
          const noteId = `note-${Date.now().toString(36)}`;
          const sha =
            typeof args.sha === "string" && args.sha.trim()
              ? args.sha.trim()
              : doc.headSha;
          const outcome =
            args.outcome === "warning" || args.outcome === "regression" ? args.outcome : "pass";
          const newNote = {
            id: noteId,
            sha,
            agent: (args.agent as AgentTarget) ?? "claude",
            outcome: outcome as "pass" | "warning" | "regression",
            text: String(args.text ?? "").trim(),
            createdAt: new Date().toISOString(),
          };
          await writeEntrySidecar(vaultRoot, match.id, {
            ...sidecar,
            notes: [newNote, ...sidecar.notes],
          });
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  pinned: true,
                  entryId: match.id,
                  note: newNote,
                },
                null,
                2
              )
            ),
          };
        }

        if (toolName === "save_test_case") {
          const query = String(args.query ?? "").trim();
          const name = String(args.name ?? "").trim();
          const rawValues = (args.values as Record<string, unknown> | undefined) ?? {};
          const values: Record<string, string> = {};
          for (const [k, v] of Object.entries(rawValues)) {
            values[k] = String(v ?? "");
          }
          if (!name) {
            return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing test case name" } };
          }
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const sidecar = await readEntrySidecar(vaultRoot, match.id);
          const now = new Date().toISOString();
          const existingIdx = sidecar.cases.findIndex(
            (c) => c.name.toLowerCase() === name.toLowerCase()
          );
          let savedCase;
          const nextCases = [...sidecar.cases];
          if (existingIdx >= 0) {
            savedCase = { ...nextCases[existingIdx], name, values, updatedAt: now };
            nextCases[existingIdx] = savedCase;
          } else {
            savedCase = {
              id: `case-${Date.now().toString(36)}`,
              name,
              values,
              updatedAt: now,
            };
            nextCases.unshift(savedCase);
          }
          await writeEntrySidecar(vaultRoot, match.id, { ...sidecar, cases: nextCases });
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify({ saved: true, entryId: match.id, testCase: savedCase }, null, 2)
            ),
          };
        }

        if (toolName === "get_sidecar") {
          const query = String(args.query ?? "").trim();
          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }
          const sidecar = await readEntrySidecar(vaultRoot, match.id);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify(sidecar, null, 2)),
          };
        }

        if (toolName === "get_stack") {
          const stackQuery = String(args.stack ?? "").trim();
          const agent = args.agent as AgentTarget | undefined;
          const mode = (args.mode as DispatchMode | undefined) ?? "inline";
          const variables = (args.variables as Record<string, string> | undefined) ?? {};

          const rendered = await renderRecipeForMcp(
            vaultRoot,
            stackQuery,
            agent,
            mode,
            variables
          );
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              `${rendered.renderedText}\n\n<!-- Quire Stack: ${rendered.recipeId} | ${rendered.combinedTokens} est. tok | agent: ${rendered.agent} -->`
            ),
          };
        }

        if (toolName === "save_stack") {
          const stackId = String(args.id ?? "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9-_]+/g, "-")
            .replace(/^-+|-+$/g, "");
          const title = String(args.title ?? "").trim();
          const promptQuery = String(args.prompt ?? "").trim();
          if (!stackId || !title || !promptQuery) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "save_stack requires id, title, and prompt." },
            };
          }

          const entries = await listVaultEntryRefs(vaultRoot);
          const resolveId = (q: string) => findEntryMatch(entries, q)?.id ?? q;

          const promptId = resolveId(promptQuery);
          const skills = Array.isArray(args.skills)
            ? args.skills.map((s) => resolveId(String(s)))
            : [];
          const rawRules = (args.rules as Partial<Record<AgentTarget, string[]>> | undefined) ?? {};
          const rules: Recipe["rules"] = {
            claude: (rawRules.claude ?? []).map((r) => resolveId(String(r))),
            codex: (rawRules.codex ?? []).map((r) => resolveId(String(r))),
            agy: (rawRules.agy ?? []).map((r) => resolveId(String(r))),
            cursor: (rawRules.cursor ?? []).map((r) => resolveId(String(r))),
          };

          const saved = await saveVaultRecipe(vaultRoot, {
            id: stackId,
            title,
            description: typeof args.description === "string" ? args.description : undefined,
            default_agent: (args.default_agent as AgentTarget) ?? "claude",
            prompt: promptId,
            skills,
            rules,
            dispatch_mode: (args.dispatch_mode as DispatchMode) ?? "inline",
          });

          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ saved: true, stack: saved }, null, 2)),
          };
        }

        if (toolName === "log_receipt") {
          const agent = (args.agent as ReceiptAgent) ?? "claude";
          const outcome = (args.outcome as ReceiptOutcome) ?? "pass";
          const note = String(args.note ?? "").trim() || "Logged via MCP.";
          const model_label = args.model_label ? String(args.model_label) : undefined;
          const stackId = args.stack ? String(args.stack) : undefined;
          const entryQuery = args.entry ? String(args.entry) : undefined;

          const [entries, recipes] = await Promise.all([
            listVaultEntries(vaultRoot),
            listVaultRecipes(vaultRoot),
          ]);
          const recipe = stackId
            ? recipes.find((r) => r.id.toLowerCase() === stackId.toLowerCase())
            : undefined;
          const promptEntry =
            (recipe && entries.find((e) => e.id === recipe.prompt)) ??
            (entryQuery ? findEntryMatch(entries, entryQuery) : undefined) ??
            entries[0];

          const skillsUsed = recipe
            ? entries
                .filter((e) => recipe.skills.includes(e.id))
                .map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) }))
            : [];
          const rulesActive =
            recipe && agent !== "local"
              ? entries
                  .filter((e) => getRecipeRuleIds(recipe, agent).includes(e.id))
                  .map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) }))
              : [];

          const combinedTokens =
            (promptEntry?.tokensTotal ?? 0) +
            entries
              .filter(
                (e) =>
                  skillsUsed.some((s) => s.id === e.id) ||
                  rulesActive.some((r) => r.id === e.id)
              )
              .reduce((acc, e) => acc + e.tokensTotal, 0);

          const created = await appendVaultReceipt(vaultRoot, {
            recipe_id: recipe?.id,
            agent,
            model_label,
            prompt: {
              id: promptEntry?.id ?? "unknown",
              sha: promptEntry ? formatReceiptSha(promptEntry.headSha, promptEntry.dirty) : "HEAD",
            },
            skills_used: skillsUsed,
            rules_active: rulesActive,
            combined_tokens_est: combinedTokens,
            outcome,
            note,
          });

          const totalCount = (await listVaultReceipts(vaultRoot)).length;
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              `Saved Quire receipt ${created.id} (${created.outcome} on ${created.agent}, ${created.combined_tokens_est} est. tok). Total receipts: ${totalCount}.`
            ),
          };
        }

        if (toolName === "list_receipts") {
          const stack = args.stack ? String(args.stack).trim() : undefined;
          let entryId: string | undefined;
          if (args.entry) {
            const entries = await listVaultEntryRefs(vaultRoot);
            entryId = findEntryMatch(entries, String(args.entry))?.id ?? String(args.entry);
          }
          const limit =
            typeof args.limit === "number" && args.limit > 0 ? Math.min(args.limit, 100) : 20;
          const receipts = (
            await listVaultReceipts(vaultRoot, { recipeId: stack, entryId })
          ).slice(0, limit);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ count: receipts.length, receipts }, null, 2)),
          };
        }

        if (toolName === "sync_target") {
          const query = String(args.query ?? "").trim();
          const action = String(args.action ?? "sync") as "sync" | "inspect" | "unlink";
          const targetArg = String(args.target ?? "all") as AgentTarget | "all";
          const scope = (args.scope === "global" ? "global" : "project") as "global" | "project";
          const strategy = (args.strategy === "symlink" ? "symlink" : "copy") as "copy" | "symlink";
          const confirmBackup = Boolean(args.confirm_backup);

          if (typeof args.project_dir === "string" && args.project_dir.trim()) {
            await setActiveProjectDirectory(vaultRoot, args.project_dir);
          }

          const entries = await listVaultEntryRefs(vaultRoot);
          const match = findEntryMatch(entries, query);
          if (!match) {
            return { jsonrpc: "2.0", id, result: errText(`No Quire entry matching "${query}".`) };
          }

          const config = await readConfig(vaultRoot);
          if (action === "inspect") {
            const statuses = await inspectEntryTargets(
              vaultRoot,
              match.id,
              match.kind,
              config,
              scope
            );
            const filtered =
              targetArg === "all" ? statuses : statuses.filter((s) => s.target === targetArg);
            return {
              jsonrpc: "2.0",
              id,
              result: okText(
                JSON.stringify(
                  {
                    entryId: match.id,
                    activeProjectDir: config.active_project_dir,
                    targets: filtered,
                  },
                  null,
                  2
                )
              ),
            };
          }

          const targetsToRun: readonly AgentTarget[] =
            targetArg === "all" ? ALL_AGENT_TARGETS : [targetArg];
          const results = [];
          for (const t of targetsToRun) {
            if (action === "unlink") {
              results.push(await unlinkEntryTarget(vaultRoot, match.id, t, scope));
            } else {
              results.push(
                await syncEntryTarget(vaultRoot, match.id, t, confirmBackup, scope, strategy)
              );
            }
          }

          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  action,
                  entryId: match.id,
                  scope,
                  strategy,
                  activeProjectDir: config.active_project_dir,
                  results,
                },
                null,
                2
              )
            ),
          };
        }

        if (toolName === "scan_project") {
          const projectDir =
            typeof args.project_dir === "string" ? args.project_dir : undefined;
          const includeContent = Boolean(args.include_content);
          const scan = await scanProjectDirectory(vaultRoot, projectDir);
          const payload = {
            ...scan,
            files: scan.files.map((f) =>
              includeContent
                ? f
                : {
                    relPath: f.relPath,
                    title: f.title,
                    kind: f.kind,
                    tool: f.tool,
                    description: f.description,
                    tokensTotal: f.tokensTotal,
                    inVault: f.inVault,
                  }
            ),
          };
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify(payload, null, 2)),
          };
        }

        if (toolName === "run_health_audit") {
          const audit = await runLocalAudit(vaultRoot);
          const summary = {
            totalAlerts: audit.totalAlerts,
            alwaysOnTokens: {
              claude: audit.byAgent.claude.totalAlwaysOnTokens,
              codex: audit.byAgent.codex.totalAlwaysOnTokens,
              agy: audit.byAgent.agy.totalAlwaysOnTokens,
              cursor: audit.byAgent.cursor.totalAlwaysOnTokens,
            },
            collisions: audit.collisions.map((c) => ({
              pair: `${c.skillATitle} <-> ${c.skillBTitle}`,
              similarity: c.similarity,
              sharedTerms: c.sharedTerms,
            })),
            missingRuleSections: audit.ruleParity
              .filter((s) => s.status === "partial")
              .map((s) => ({
                heading: s.heading,
                missingIn: s.missingIn,
              })),
          };
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify(summary, null, 2)),
          };
        }

        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        };
      }

      default:
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${req.method}` },
        };
    }
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: -32000,
        message: err instanceof Error ? err.message : "MCP server error",
      },
    };
  }
}

async function renderRecipeForMcp(
  vaultRoot: string,
  stackQuery: string,
  agentOverride: AgentTarget | undefined,
  mode: DispatchMode,
  variables: Record<string, string>
) {
  const [recipes, entries] = await Promise.all([
    listVaultRecipes(vaultRoot),
    listVaultEntryRefs(vaultRoot),
  ]);
  const q = stackQuery.toLowerCase();
  const recipe =
    recipes.find((r) => r.id.toLowerCase() === q || r.title.toLowerCase() === q) ??
    recipes.find((r) => r.id.toLowerCase().includes(q) || r.title.toLowerCase().includes(q));

  if (!recipe) {
    throw new Error(`No Quire stack matching "${stackQuery}"`);
  }

  const agent = agentOverride ?? recipe.default_agent;
  const promptEntry = entries.find((e) => e.id === recipe.prompt);
  if (!promptEntry) {
    throw new Error(`Stack prompt not found: ${recipe.prompt}`);
  }

  const readBundleDoc = async (id: string) => {
    const meta = entries.find((e) => e.id === id);
    const doc = await readVaultEntry(vaultRoot, id);
    return {
      id,
      title: meta?.title ?? id,
      content: doc.content,
      sha: doc.headSha,
      dirty: doc.dirty,
    };
  };

  const promptDoc = await readBundleDoc(promptEntry.id);
  const skillDocs = await Promise.all(
    recipe.skills
      .filter((sid) => entries.some((e) => e.id === sid))
      .map(readBundleDoc)
  );
  const ruleDocs = await Promise.all(
    getRecipeRuleIds(recipe, agent)
      .filter((rid) => entries.some((e) => e.id === rid))
      .map(readBundleDoc)
  );

  const composed = composeContextStack({
    agent,
    dispatchMode: mode,
    promptDoc,
    skillDocs,
    ruleDocs,
    variables,
  });

  return {
    recipeId: recipe.id,
    agent,
    renderedText: composed.renderedText,
    combinedTokens: composed.combinedTokens,
  };
}
