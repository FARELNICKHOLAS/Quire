import type { AgentTarget, DispatchMode, ReceiptAgent, ReceiptOutcome } from "../adapters/types";
import { composeContextStack, formatReceiptSha, getRecipeRuleIds } from "../core/recipes";
import {
  appendVaultReceipt,
  listVaultEntries,
  listVaultReceipts,
  listVaultRecipes,
  readVaultEntry,
  runLocalAudit,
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
  version: "0.1.0",
};

const PROTOCOL_VERSION = "2024-11-05";

const MCP_TOOLS = [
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
      "Read a Quire skill, rule, or prompt by short name (e.g. 'strict-json-review') or vault path.",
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
          listVaultEntries(vaultRoot),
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

        const entries = await listVaultEntries(vaultRoot);
        const match = entries.find(
          (e) =>
            e.id.toLowerCase() === name.toLowerCase() ||
            e.title.toLowerCase() === name.toLowerCase() ||
            e.title.replace(/\.md$/i, "").toLowerCase() === name.toLowerCase()
        );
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
        const entries = await listVaultEntries(vaultRoot);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            resources: entries.map((e) => ({
              uri: `quire://entry/${e.id}`,
              name: e.title,
              description: e.description ?? `${e.kind} (${e.tokensTotal} est. tok)`,
              mimeType: "text/markdown",
            })),
          },
        };
      }

      case "resources/read": {
        const uri = String(params.uri ?? "");
        const prefix = "quire://entry/";
        if (!uri.startsWith(prefix)) {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: `Unsupported resource URI: ${uri}` },
          };
        }
        const entryId = uri.slice(prefix.length);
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
            for (const r of recipes) {
              lines.push(`- ${r.id}: ${r.title} (${r.skills.length} skills, default ${r.default_agent})`);
            }
          }
          const filtered =
            kind === "all" || kind === "stack"
              ? kind === "stack"
                ? []
                : entries
              : entries.filter((e) => e.kind === kind);

          if (filtered.length > 0) {
            lines.push("## Files");
            for (const e of filtered) {
              lines.push(
                `- [${e.kind}] ${e.title} (${e.id}, ${e.tokensTotal} est. tok)${
                  e.description ? `: ${e.description}` : ""
                }`
              );
            }
          }
          return { jsonrpc: "2.0", id, result: okText(lines.join("\n")) };
        }

        if (toolName === "get_entry") {
          const query = String(args.query ?? "").trim().toLowerCase();
          if (!query) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "Missing query" },
            };
          }
          const entries = await listVaultEntries(vaultRoot);
          const match =
            entries.find(
              (e) =>
                e.id.toLowerCase() === query ||
                e.title.toLowerCase() === query ||
                e.title.replace(/\.md$/i, "").toLowerCase() === query
            ) ??
            entries.find(
              (e) =>
                e.title.toLowerCase().includes(query) ||
                e.id.toLowerCase().includes(query)
            );

          if (!match) {
            return {
              jsonrpc: "2.0",
              id,
              result: {
                isError: true,
                content: [{ type: "text", text: `No Quire entry matching "${query}".` }],
              },
            };
          }
          const doc = await readVaultEntry(vaultRoot, match.id);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              `<!-- Quire ${match.kind}: ${match.id} @ ${formatReceiptSha(doc.headSha, doc.dirty)} -->\n\n${doc.content}`
            ),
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
            (entryQuery
              ? entries.find(
                  (e) =>
                    e.id.toLowerCase() === entryQuery.toLowerCase() ||
                    e.title.toLowerCase() === entryQuery.toLowerCase()
                )
              : undefined) ??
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
            combined_tokens_est: promptEntry?.tokensTotal ?? 0,
            outcome,
            note,
          });

          const totalCount = (await listVaultReceipts(vaultRoot)).length;
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              `Saved Quire receipt ${created.id} (${created.outcome} on ${created.agent}). Total receipts: ${totalCount}.`
            ),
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
    listVaultEntries(vaultRoot),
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
