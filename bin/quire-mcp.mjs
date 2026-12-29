#!/usr/bin/env node
// Generated from src/server/mcp-cli.ts via scripts/build-mcp.mjs — do not edit by hand.

// src/server/mcp-cli.ts
import path3 from "node:path";
import readline from "node:readline";

// src/server/fs-ops.ts
import fs2 from "node:fs/promises";
import os from "node:os";
import path2 from "node:path";
import YAML2 from "yaml";

// src/adapters/types.ts
import { z } from "zod";
var AgentTargetSchema = z.enum(["claude", "codex", "agy", "cursor"]);
var ALL_AGENT_TARGETS = [
  "claude",
  "codex",
  "agy",
  "cursor"
];
var EntryKindSchema = z.enum(["skill", "rule", "prompt"]);
var LinkStateSchema = z.enum(["linked", "copied-drifted", "unlinked", "conflict"]);
var TargetLinkStatusSchema = z.object({
  entryId: z.string(),
  target: AgentTargetSchema,
  scope: z.enum(["global", "project"]),
  state: LinkStateSchema,
  sourcePath: z.string(),
  destinationPath: z.string(),
  driftReason: z.string().optional()
});
var TargetStatesSchema = z.object({
  claude: LinkStateSchema,
  codex: LinkStateSchema,
  agy: LinkStateSchema,
  cursor: LinkStateSchema
});
var VaultEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: EntryKindSchema,
  path: z.string(),
  /** For rule files, which agent owns this file */
  agentOwner: AgentTargetSchema.optional(),
  description: z.string().optional(),
  headSha: z.string(),
  dirty: z.boolean(),
  updatedAt: z.string(),
  revisionCount: z.number().int().nonnegative(),
  evidenceCount: z.number().int().nonnegative(),
  noteCount: z.number().int().nonnegative(),
  tokensTotal: z.number().int().nonnegative(),
  tokensDescription: z.number().int().nonnegative(),
  tokensBody: z.number().int().nonnegative(),
  targetStates: TargetStatesSchema
});
var EntryDocumentSchema = z.object({
  id: z.string(),
  kind: EntryKindSchema,
  content: z.string(),
  mtimeMs: z.number(),
  headSha: z.string(),
  dirty: z.boolean()
});
var RevisionSchema = z.object({
  sha: z.string(),
  shortSha: z.string(),
  date: z.string(),
  author: z.string(),
  message: z.string(),
  noteAgents: z.array(AgentTargetSchema).default([]),
  evidenceIds: z.array(z.string()).default([])
});
var PinnedNoteSchema = z.object({
  id: z.string(),
  sha: z.string(),
  agent: AgentTargetSchema,
  outcome: z.enum(["pass", "warning", "regression"]).default("pass"),
  text: z.string(),
  createdAt: z.string()
});
var SavedVariableCaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  values: z.record(z.string(), z.string()),
  updatedAt: z.string()
});
var EntrySidecarSchema = z.object({
  entryId: z.string(),
  notes: z.array(PinnedNoteSchema),
  cases: z.array(SavedVariableCaseSchema)
});
var DispatchModeSchema = z.enum(["reference", "inline"]);
var RecipeSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  default_agent: AgentTargetSchema,
  prompt: z.string(),
  skills: z.array(z.string()),
  rules: z.object({
    claude: z.array(z.string()),
    codex: z.array(z.string()),
    agy: z.array(z.string()),
    cursor: z.array(z.string())
  }),
  dispatch_mode: DispatchModeSchema
});
var ReceiptComponentRefSchema = z.object({
  id: z.string(),
  sha: z.string()
});
var ReceiptOutcomeSchema = z.enum(["pass", "warning", "regression"]);
var ReceiptAgentSchema = z.enum(["claude", "codex", "agy", "cursor", "local"]);
var UsageReceiptSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  recipe_id: z.string().optional(),
  agent: ReceiptAgentSchema,
  model_label: z.string().optional(),
  prompt: ReceiptComponentRefSchema,
  skills_used: z.array(ReceiptComponentRefSchema),
  rules_active: z.array(ReceiptComponentRefSchema),
  combined_tokens_est: z.number().int().nonnegative(),
  outcome: ReceiptOutcomeSchema,
  note: z.string()
});
var EvidenceKindSchema = z.enum(["text", "diff", "image"]);
var EvidenceItemSchema = z.object({
  id: z.string(),
  entryId: z.string(),
  title: z.string(),
  agent: AgentTargetSchema,
  before_sha: z.string(),
  before_label: z.string().optional(),
  before_content: z.string(),
  before_kind: EvidenceKindSchema,
  after_sha: z.string(),
  after_label: z.string().optional(),
  after_content: z.string(),
  after_kind: EvidenceKindSchema,
  caption: z.string(),
  created_at: z.string()
});
var EvidenceUploadSchema = EvidenceItemSchema.omit({ id: true, created_at: true });
var TargetConfigSchema = z.object({
  label: z.string(),
  skills_dir: z.string(),
  rules_file: z.string().optional(),
  rules_dir: z.string().optional()
});
var BudgetsConfigSchema = z.object({
  always_on_rules_warn: z.number().int().positive().default(2e3),
  skill_description_warn: z.number().int().positive().default(80),
  skill_body_warn: z.number().int().positive().default(1500),
  collision_similarity_warn: z.number().min(0).max(1).default(0.45)
});
var QuireConfigSchema = z.object({
  server: z.object({
    host: z.string().default("127.0.0.1"),
    port: z.number().int().positive().default(4321)
  }).default({ host: "127.0.0.1", port: 4321 }),
  active_project_dir: z.string().default(""),
  project_dirs: z.array(z.string()).default([]),
  targets: z.object({
    claude: TargetConfigSchema,
    codex: TargetConfigSchema,
    agy: TargetConfigSchema,
    cursor: TargetConfigSchema
  }),
  budgets: BudgetsConfigSchema,
  local_runner: z.object({
    enabled: z.boolean().default(false),
    presets: z.array(
      z.object({
        label: z.string(),
        base_url: z.string()
      })
    ).default([
      { label: "LM Studio", base_url: "http://localhost:1234/v1" },
      { label: "Ollama", base_url: "http://localhost:11434/v1" }
    ])
  }).default({ enabled: false, presets: [] })
});

// src/core/frontmatter.ts
import YAML from "yaml";
var FRONTMATTER_REGEX = /^---(\r?\n)([\s\S]*?)\r?\n---(?:\r?\n|$)/;
function parseFrontmatter(content) {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const emptyMatch = /^---(\r?\n)---(?:\r?\n|$)/.exec(content);
  if (emptyMatch) {
    return {
      hasFrontmatter: true,
      rawFrontmatter: "",
      data: {},
      body: content.slice(emptyMatch[0].length),
      eol
    };
  }
  const match = FRONTMATTER_REGEX.exec(content);
  if (!match) {
    return {
      hasFrontmatter: false,
      rawFrontmatter: "",
      data: {},
      body: content,
      eol
    };
  }
  const rawFrontmatter = match[2];
  const body = content.slice(match[0].length);
  let data = {};
  try {
    const parsed = YAML.parse(rawFrontmatter);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed;
    }
  } catch {
    data = {};
  }
  return {
    hasFrontmatter: true,
    rawFrontmatter,
    data,
    body,
    eol
  };
}
function getFrontmatterString(data, key) {
  const val = data[key];
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : void 0;
  }
  return void 0;
}

// src/core/targets.ts
var DEFAULT_BUDGETS = {
  always_on_rules_warn: 2e3,
  skill_description_warn: 80,
  skill_body_warn: 1500,
  collision_similarity_warn: 0.45
};
var DEFAULT_QUIRE_CONFIG = {
  server: {
    host: "127.0.0.1",
    port: 4321
  },
  active_project_dir: "D:/Quire",
  project_dirs: ["D:/Quire", "D:/fortsight", "C:/Personal Project/newest_portfolio"],
  targets: {
    claude: {
      label: "Claude Code",
      skills_dir: "~/.claude/skills",
      rules_file: "./CLAUDE.md"
    },
    codex: {
      label: "Codex",
      skills_dir: "~/.agents/skills",
      rules_file: "./AGENTS.md"
    },
    agy: {
      label: "Antigravity",
      skills_dir: "~/.agents/skills",
      rules_file: "./GEMINI.md"
    },
    cursor: {
      label: "Cursor",
      skills_dir: "~/.cursor/skills",
      rules_dir: "./.cursor/rules"
    }
  },
  budgets: DEFAULT_BUDGETS,
  local_runner: {
    enabled: false,
    presets: [
      { label: "LM Studio", base_url: "http://localhost:1234/v1" },
      { label: "Ollama", base_url: "http://localhost:11434/v1" }
    ]
  }
};
var PROJECT_SKILLS_SUBDIR = {
  claude: ".claude/skills",
  codex: ".agents/skills",
  agy: ".agents/skills",
  cursor: ".cursor/skills"
};
var PROJECT_PROMPTS_SUBDIR = {
  claude: ".claude/commands",
  codex: ".agents/prompts",
  agy: ".agents/prompts",
  cursor: ".cursor/prompts"
};
function joinPosix(base, rel) {
  const cleanBase = base.replace(/\\/g, "/").replace(/\/+$/, "");
  const cleanRel = rel.replace(/\\/g, "/").replace(/^\/+/, "").replace(/^\.\//, "");
  return cleanBase ? `${cleanBase}/${cleanRel}` : `./${cleanRel}`;
}
function resolveTargetDestination(entryId, kind, target, config = DEFAULT_QUIRE_CONFIG, preferredScope) {
  const targetCfg = config.targets[target];
  const projectBase = config.active_project_dir?.trim() || "";
  const useProject = preferredScope === "project" || preferredScope === void 0 && kind !== "skill";
  if (kind === "skill") {
    const parts = entryId.split("/");
    const skillFolder = parts.length >= 2 ? parts[1] : entryId.replace(/\.md$/, "");
    if (useProject) {
      return {
        scope: "project",
        destinationPath: joinPosix(
          projectBase,
          `${PROJECT_SKILLS_SUBDIR[target]}/${skillFolder}/SKILL.md`
        )
      };
    }
    const base = targetCfg.skills_dir || `~/.${target}/skills`;
    return {
      scope: base.startsWith("~") ? "global" : "project",
      destinationPath: `${base.replace(/\/$/, "")}/${skillFolder}/SKILL.md`
    };
  }
  if (kind === "rule") {
    if (targetCfg.rules_dir) {
      const fileName2 = entryId.split("/").pop() ?? "rule.mdc";
      return {
        scope: "project",
        destinationPath: joinPosix(
          projectBase,
          `${targetCfg.rules_dir.replace(/^\.\//, "")}/${fileName2}`
        )
      };
    }
    const rulesFile = targetCfg.rules_file ?? `./${target.toUpperCase()}.md`;
    return {
      scope: "project",
      destinationPath: joinPosix(projectBase, rulesFile)
    };
  }
  const fileName = entryId.split("/").pop() ?? entryId;
  if (useProject) {
    return {
      scope: "project",
      destinationPath: joinPosix(
        projectBase,
        `${PROJECT_PROMPTS_SUBDIR[target]}/${fileName}`
      )
    };
  }
  return {
    scope: "global",
    destinationPath: `~/${PROJECT_PROMPTS_SUBDIR[target]}/${fileName}`
  };
}
function classifyLinkStatus(facts) {
  if (!facts.exists) {
    return { state: "unlinked" };
  }
  if (facts.isSymlink && facts.symlinkMatchesSource) {
    return { state: "linked" };
  }
  if (facts.isSymlink && !facts.symlinkMatchesSource) {
    return {
      state: "conflict",
      driftReason: "Existing symlink points to a different file"
    };
  }
  if (facts.contentMatchesSource) {
    return {
      state: "linked"
    };
  }
  return {
    state: "copied-drifted",
    driftReason: "File in this folder differs from your latest version; backup required before overwriting"
  };
}

// src/core/tokens.ts
function estimateTokens(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const chunks = trimmed.match(/[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+/g);
  if (!chunks) return 0;
  let total = 0;
  for (const chunk of chunks) {
    if (/^[A-Za-z0-9_]+$/.test(chunk)) {
      if (chunk.length <= 4) {
        total += 1;
      } else {
        const parts = chunk.split(/_+/).filter(Boolean);
        for (const part of parts) {
          total += Math.max(1, Math.ceil(part.length / 4.2));
        }
      }
    } else {
      total += Math.max(1, Math.ceil(chunk.length / 2.2));
    }
  }
  return total;
}
function analyzeEntryTokens(content) {
  const parsed = parseFrontmatter(content);
  const frontmatterTokens = parsed.hasFrontmatter ? estimateTokens(`---
${parsed.rawFrontmatter}
---`) : 0;
  const descriptionText = getFrontmatterString(parsed.data, "description") ?? "";
  const descriptionTokens = estimateTokens(descriptionText);
  const bodyTokens = estimateTokens(parsed.body);
  return {
    total: frontmatterTokens + bodyTokens,
    frontmatter: frontmatterTokens,
    description: descriptionTokens,
    body: bodyTokens,
    method: "approx-bpe"
  };
}

// src/core/audit.ts
var STOPWORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "before",
  "by",
  "can",
  "do",
  "for",
  "from",
  "has",
  "have",
  "in",
  "into",
  "is",
  "it",
  "its",
  "of",
  "on",
  "or",
  "that",
  "the",
  "their",
  "them",
  "this",
  "to",
  "use",
  "used",
  "using",
  "when",
  "where",
  "which",
  "while",
  "with",
  "without",
  "you",
  "your"
]);
function lightStem(word) {
  if (word.length <= 3) return word;
  if (word.endsWith("ation") && word.length > 6) return word.slice(0, -5);
  if (word.endsWith("tion") && word.length > 5) return word.slice(0, -4);
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) {
    return word.slice(0, -1);
  }
  return word;
}
function tokenizeTriggerText(text) {
  const rawTokens = text.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).map((t) => t.trim()).filter((t) => t.length >= 2 && !STOPWORDS.has(t)).map(lightStem);
  const bigrams = [];
  for (let i = 0; i < rawTokens.length - 1; i++) {
    bigrams.push(`${rawTokens[i]} ${rawTokens[i + 1]}`);
  }
  return { terms: rawTokens, bigrams };
}
function detectTriggerCollisions(skills, threshold = DEFAULT_BUDGETS.collision_similarity_warn) {
  const validSkills = skills.filter((s) => s.description.trim().length > 0);
  if (validSkills.length < 2) return [];
  const tokenized = validSkills.map((s) => ({
    ...s,
    ...tokenizeTriggerText(s.description)
  }));
  const df = /* @__PURE__ */ new Map();
  const docTermCounts = tokenized.map((doc) => {
    const counts = /* @__PURE__ */ new Map();
    for (const term of doc.terms) {
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
    for (const term of counts.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
    return counts;
  });
  const N = tokenized.length;
  const vectors = docTermCounts.map((counts) => {
    const vec = /* @__PURE__ */ new Map();
    let normSq = 0;
    for (const [term, tf] of counts.entries()) {
      const idf = Math.log((N + 1) / ((df.get(term) ?? 1) + 1)) + 1;
      const weight = tf * idf;
      vec.set(term, weight);
      normSq += weight * weight;
    }
    return { vec, norm: Math.sqrt(normSq) };
  });
  const collisions = [];
  for (let i = 0; i < tokenized.length; i++) {
    for (let j = i + 1; j < tokenized.length; j++) {
      const a = vectors[i];
      const b = vectors[j];
      if (a.norm === 0 || b.norm === 0) continue;
      let dot = 0;
      for (const [term, wA] of a.vec.entries()) {
        const wB = b.vec.get(term);
        if (wB !== void 0) dot += wA * wB;
      }
      const unigramCosine = dot / (a.norm * b.norm);
      const bgSetA = new Set(tokenized[i].bigrams);
      const bgSetB = new Set(tokenized[j].bigrams);
      const sharedBigrams = [...bgSetA].filter((bg) => bgSetB.has(bg));
      const bgUnion = (/* @__PURE__ */ new Set([...bgSetA, ...bgSetB])).size;
      const bigramBonus = bgUnion > 0 ? sharedBigrams.length / bgUnion * 0.2 : 0;
      const similarity = Number(Math.min(1, unigramCosine + bigramBonus).toFixed(3));
      if (similarity >= threshold) {
        const setB = new Set(tokenized[j].terms);
        const sharedTerms = [...new Set(tokenized[i].terms.filter((t) => setB.has(t)))];
        collisions.push({
          skillAId: tokenized[i].id,
          skillATitle: tokenized[i].title,
          skillBId: tokenized[j].id,
          skillBTitle: tokenized[j].title,
          similarity,
          sharedTerms,
          sharedBigrams,
          severity: similarity >= Math.min(0.7, threshold + 0.2) ? "high" : "warning"
        });
      }
    }
  }
  return collisions.sort((x, y) => y.similarity - x.similarity);
}
function normalizeHeadingTopic(heading) {
  return heading.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 0 && !STOPWORDS.has(w)).map(lightStem).join(" ");
}
function extractRuleHeadings(content) {
  const parsed = parseFrontmatter(content);
  const lines = parsed.body.split(/\r?\n/);
  const results = [];
  const seen = /* @__PURE__ */ new Set();
  for (const line of lines) {
    const match = /^#{2,3}\s+(.+?)\s*$/.exec(line);
    if (!match) continue;
    const raw = match[1].trim();
    const topicKey = normalizeHeadingTopic(raw);
    if (!topicKey || seen.has(topicKey)) continue;
    seen.add(topicKey);
    results.push({ raw, topicKey });
  }
  return results;
}
function analyzeRuleParity(entries) {
  const ruleEntries = entries.filter((e) => e.kind === "rule");
  if (ruleEntries.length === 0) return [];
  const activeAgents = /* @__PURE__ */ new Set();
  const topicMap = /* @__PURE__ */ new Map();
  for (const entry of ruleEntries) {
    const owner = entry.agentOwner ?? inferAgentOwnerFromPath(entry.id);
    if (!owner) continue;
    activeAgents.add(owner);
    for (const h of extractRuleHeadings(entry.content)) {
      const existing = topicMap.get(h.topicKey);
      if (existing) {
        existing.agents.add(owner);
      } else {
        topicMap.set(h.topicKey, { heading: h.raw, agents: /* @__PURE__ */ new Set([owner]) });
      }
    }
  }
  const targetUniverse = activeAgents.size > 0 ? ALL_AGENT_TARGETS.filter((a) => activeAgents.has(a)) : [...ALL_AGENT_TARGETS];
  const sections = [];
  for (const [topicKey, info] of topicMap.entries()) {
    const presentIn = targetUniverse.filter((a) => info.agents.has(a));
    const missingIn = targetUniverse.filter((a) => !info.agents.has(a));
    sections.push({
      topicKey,
      heading: info.heading,
      presentIn,
      missingIn,
      status: missingIn.length === 0 ? "aligned" : "partial"
    });
  }
  return sections.sort((a, b) => {
    if (a.status !== b.status) return a.status === "partial" ? -1 : 1;
    return b.missingIn.length - a.missingIn.length;
  });
}
function inferAgentOwnerFromPath(id) {
  const lower = id.toLowerCase();
  if (lower.includes("/claude/") || lower.endsWith("claude.md")) return "claude";
  if (lower.includes("/codex/") || lower.endsWith("agents.md")) return "codex";
  if (lower.includes("/agy/") || lower.endsWith("gemini.md")) return "agy";
  if (lower.includes("/cursor/") || lower.endsWith(".mdc")) return "cursor";
  return void 0;
}
function runVaultAudit(entries, budgets = DEFAULT_BUDGETS) {
  const byAgent = {};
  const skillDescriptions = [];
  const skillAlerts = [];
  const analyzed = entries.map((entry) => {
    const parsed = parseFrontmatter(entry.content);
    const tokens = analyzeEntryTokens(entry.content);
    const description = getFrontmatterString(parsed.data, "description") ?? "";
    if (entry.kind === "skill") {
      skillDescriptions.push({
        id: entry.id,
        title: getFrontmatterString(parsed.data, "name") ?? entry.title,
        description
      });
      const descriptionOver = tokens.description > budgets.skill_description_warn;
      const bodyOver = tokens.body > budgets.skill_body_warn;
      if (descriptionOver || bodyOver) {
        skillAlerts.push({
          entryId: entry.id,
          title: entry.title,
          descriptionTokens: tokens.description,
          descriptionWarn: budgets.skill_description_warn,
          bodyTokens: tokens.body,
          bodyWarn: budgets.skill_body_warn,
          descriptionOver,
          bodyOver
        });
      }
    }
    return { entry, tokens, description };
  });
  for (const target of ALL_AGENT_TARGETS) {
    let rulesTokens = 0;
    let skillDescriptionsTokens = 0;
    const items = [];
    for (const { entry, tokens } of analyzed) {
      const state = entry.targetStates[target];
      const isActiveForTarget = state === "linked" || state === "copied-drifted";
      if (entry.kind === "rule") {
        const owner = entry.agentOwner ?? inferAgentOwnerFromPath(entry.id);
        if (owner === target || isActiveForTarget) {
          rulesTokens += tokens.total;
          items.push({
            id: entry.id,
            title: entry.title,
            kind: "rule",
            tokens: tokens.total,
            overBudget: tokens.total > budgets.always_on_rules_warn * 0.65,
            threshold: Math.round(budgets.always_on_rules_warn * 0.65)
          });
        }
      } else if (entry.kind === "skill" && isActiveForTarget) {
        skillDescriptionsTokens += tokens.description;
        items.push({
          id: entry.id,
          title: entry.title,
          kind: "skill-description",
          tokens: tokens.description,
          overBudget: tokens.description > budgets.skill_description_warn,
          threshold: budgets.skill_description_warn
        });
      }
    }
    const totalAlwaysOnTokens = rulesTokens + skillDescriptionsTokens;
    const utilizationRatio = Number(
      (totalAlwaysOnTokens / budgets.always_on_rules_warn).toFixed(3)
    );
    byAgent[target] = {
      target,
      rulesTokens,
      skillDescriptionsTokens,
      totalAlwaysOnTokens,
      budgetLimit: budgets.always_on_rules_warn,
      utilizationRatio,
      overBudget: totalAlwaysOnTokens > budgets.always_on_rules_warn,
      items: items.sort((a, b) => b.tokens - a.tokens)
    };
  }
  const collisions = detectTriggerCollisions(
    skillDescriptions,
    budgets.collision_similarity_warn
  );
  const ruleParity = analyzeRuleParity(entries);
  const budgetAlertCount = ALL_AGENT_TARGETS.filter((a) => byAgent[a].overBudget).length;
  const parityGapCount = ruleParity.filter((s) => s.status === "partial").length;
  const totalAlerts = budgetAlertCount + collisions.length + parityGapCount + skillAlerts.length;
  return {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    budgets,
    byAgent,
    collisions,
    ruleParity,
    skillAlerts,
    totalAlerts
  };
}

// src/demo-fixtures/vault.ts
var STRICT_JSON_REV_1 = `---
name: strict-json-review
description: Help review JSON prompts and extraction instructions and rewrite them so the model outputs better JSON without errors.
---

Look at the JSON extraction prompt and rewrite it so it works reliably.

Schema:
{{schema}}

Prompt:
{{prompt}}

Failure:
{{output}}

Please give a full improved prompt and explain all the changes you made in detail.`;
var STRICT_JSON_REV_2 = `---
name: strict-json-review
description: Review JSON extraction prompts and schema outputs to identify errors and suggest prompt improvements.
---

Review the JSON extraction prompt and sample output below.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Respond with:
1. What went wrong in the prompt.
2. An updated version of the prompt.
3. Suggestions for testing.`;
var STRICT_JSON_REV_3 = `---
name: strict-json-review
description: Audit JSON extraction prompts against target schemas and fix formatting issues, missing fields, and ambiguous instructions.
---

Review the prompt and sample output below for schema drift and ambiguous constraints.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Respond with:
1. Root cause (keep concise).
2. Updated prompt sections that fix the issue.
3. One edge case to test next.`;
var STRICT_JSON_REV_4 = `---
name: strict-json-review
description: Audit a JSON extraction prompt against schema drift and edge cases, returning actionable fixes without rewriting unrelated rules.
---

Review the prompt and sample output below for schema drift, ambiguous constraints, and conflicting instructions.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Rules:
- Do NOT rewrite unrelated prompt sections.

Respond with:
1. Root cause (max 2 sentences).
2. Minimal diff to apply to the prompt.
3. One edge case that could still break.`;
var STRICT_JSON_REV_5 = `---
name: strict-json-review
description: Audit a JSON extraction prompt against schema drift and edge cases, returning minimal diffs without rewriting unrelated rules.
---

Review the prompt and sample output below for schema drift, ambiguous constraints, and conflicting instructions.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Rules:
- Do NOT rewrite unrelated prompt sections.
- Flag any instruction that silently coerces missing fields to empty strings or null.

Respond with:
1. Root cause (max 2 sentences).
2. Minimal diff to apply to the prompt.
3. One edge case that could still break.`;
var STRICT_JSON_REV_6 = `---
name: strict-json-review
description: Audit a JSON extraction prompt for schema drift, null fallbacks, and strict output validation without rewriting unrelated rules.
---

Review the prompt and sample output below for schema drift, silent null fallbacks, and conflicting constraints.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Constraints:
- Never rewrite unrelated prompt sections; return a minimal unified diff only.
- Explicitly check for silent \`null\` / \`""\` coercion when a required field is absent.
- Verify enum casing matches the target schema verbatim.

Respond with:
1. Root cause (max 2 sentences).
2. Minimal diff to apply to the prompt.
3. One adversarial edge case that could still break.`;
var STRICT_JSON_REV_7 = `---
name: strict-json-review
description: Audit a JSON extraction prompt for schema drift, silent null fallbacks, and strict JSON output validation without rewriting unrelated rules.
---

Review the prompt and sample output below for schema drift, silent null fallbacks, ambiguous constraints, and conflicting instructions.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Constraints:
- Never rewrite unrelated prompt sections; return a minimal unified diff only.
- Flag any fallback rule that silently coerces missing required fields into \`null\`, \`""\`, or \`0\`.
- Verify enum casing and nested array element types against the target schema verbatim.

Respond with:
1. **Root cause** (max 2 sentences, naming the exact conflicting line).
2. **Minimal diff** (unified patch to apply to the prompt).
3. **Residual edge case** (one concrete input that could still fail).`;
function createInitialDemoFixture() {
  return {
    vaultName: "my-agent-vault",
    config: structuredClone(DEFAULT_QUIRE_CONFIG),
    entries: [
      {
        id: "skills/strict-json-review/SKILL.md",
        title: "strict-json-review",
        kind: "skill",
        targetStates: {
          claude: "linked",
          codex: "linked",
          agy: "linked",
          cursor: "copied-drifted"
        },
        driftReasons: {
          cursor: "Local copy in ~/.cursor/skills/strict-json-review/SKILL.md is 2 revisions behind HEAD (missing null-coercion constraint)."
        },
        revisions: [
          {
            sha: "7e2b9104f1a8",
            date: "2026-12-28T14:22:00Z",
            author: "wayan",
            message: "quire(strict-json-review): cite exact conflicting line + array type check",
            content: STRICT_JSON_REV_7
          },
          {
            sha: "a91f30c8b210",
            date: "2026-12-27T19:40:00Z",
            author: "wayan",
            message: "quire(strict-json-review): add silent null coercion & enum casing checks",
            content: STRICT_JSON_REV_6
          },
          {
            sha: "6d84e19c3a04",
            date: "2026-12-26T16:15:00Z",
            author: "wayan",
            message: "quire(strict-json-review): tighten description tokens under 25 est. tok",
            content: STRICT_JSON_REV_5
          },
          {
            sha: "4c2be1190f55",
            date: "2026-12-25T11:05:00Z",
            author: "wayan",
            message: "quire(strict-json-review): forbid full rewrites; enforce minimal diff",
            content: STRICT_JSON_REV_4
          },
          {
            sha: "391a8d4e72c1",
            date: "2026-12-23T17:50:00Z",
            author: "wayan",
            message: "quire(strict-json-review): structure 3-part response format",
            content: STRICT_JSON_REV_3
          },
          {
            sha: "21f0c4a819b2",
            date: "2026-12-21T09:30:00Z",
            author: "wayan",
            message: "quire(strict-json-review): trim vague rewrite prose",
            content: STRICT_JSON_REV_2
          },
          {
            sha: "10b8a23d41e0",
            date: "2026-12-19T14:12:00Z",
            author: "wayan",
            message: "init(strict-json-review): first draft skill from ad-hoc chat prompt",
            content: STRICT_JSON_REV_1
          }
        ],
        notes: [
          {
            id: "note-sjr-1",
            sha: "7e2b9104f1a8",
            agent: "claude",
            outcome: "pass",
            text: "Claude Opus pinpointed line 14 null-fallback clash in 1 pass without touching tone rules.",
            createdAt: "2026-12-28T15:10:00Z"
          },
          {
            id: "note-sjr-2",
            sha: "a91f30c8b210",
            agent: "agy",
            outcome: "warning",
            text: "Antigravity occasionally hesitated between strict-json-review and schema-diff-guard \u2014 tighten overlap in Audit.",
            createdAt: "2026-12-27T21:05:00Z"
          },
          {
            id: "note-sjr-3",
            sha: "4c2be1190f55",
            agent: "codex",
            outcome: "pass",
            text: "Minimal-diff rule cut output length by 62% and stopped Codex from dropping currency formatting rules.",
            createdAt: "2026-12-25T12:18:00Z"
          },
          {
            id: "note-sjr-4",
            sha: "21f0c4a819b2",
            agent: "claude",
            outcome: "regression",
            text: "Rewrote entire system prompt and deleted retry constraints on InvoiceV2.",
            createdAt: "2026-12-21T10:02:00Z"
          }
        ],
        cases: [
          {
            id: "case-invoice-v2",
            name: "InvoiceV2 null fallback",
            values: {
              schema: "InvoiceV2 { invoice_id: string (req), currency: 'USD'|'EUR', line_items: LineItem[] }",
              prompt: "Extract invoice fields as JSON. If a field is unclear, set it to null so parsing never fails.",
              output: '{"invoice_id": null, "currency": "usd", "line_items": []}'
            },
            updatedAt: "2026-12-28T14:25:00Z"
          }
        ],
        evidence: [
          {
            id: "ev-001",
            entryId: "skills/strict-json-review/SKILL.md",
            title: "Stopped rewriting unrelated constraints",
            agent: "codex",
            before_sha: "21f0c4a819b2",
            before_label: "v2 (21f0c4a) \u2014 Full rewrite wiped 3 domain rules",
            before_kind: "diff",
            before_content: `--- prompt.md (before)
+++ codex-output-v2.md (regression)
@@ -1,11 +1,5 @@
-Always preserve ISO-4217 uppercase currency codes.
-Keep tax_rate as decimal fraction (0.0825, not 8.25).
-Reject credit memos unless document_type === "INVOICE".
-If a field is unclear, set it to null.
+Extract all invoice fields into clean JSON matching the schema.
+Ensure valid JSON syntax and do not add markdown fences.`,
            after_sha: "4c2be1190f55",
            after_label: "v4 (4c2be11) \u2014 Surgical 2-line patch",
            after_kind: "diff",
            after_content: `--- prompt.md (before)
+++ codex-output-v4.md (pass)
@@ -4,1 +4,2 @@
-If a field is unclear, set it to null.
+If an optional field is absent, omit or set null.
+Never emit null for required fields (invoice_id, currency); emit an explicit validation error.`,
            caption: "Adding the minimal-diff guardrail prevented Codex from deleting 3 unrelated domain constraints during review.",
            created_at: "2026-12-25T12:20:00Z"
          },
          {
            id: "ev-002",
            entryId: "skills/strict-json-review/SKILL.md",
            title: "Caught silent null coercion & lowercase enum",
            agent: "claude",
            before_sha: "4c2be1190f55",
            before_label: "v4 (4c2be11) \u2014 Missed enum casing drift",
            before_kind: "text",
            before_content: `1. Root cause: The prompt allows null for unclear fields, causing invoice_id to become null.
2. Minimal diff:
- If a field is unclear, set it to null.
+ Only nullable optional fields may be null.
3. Edge case: Empty line_items array when PDF has scanned table.`,
            after_sha: "7e2b9104f1a8",
            after_label: "v7 (7e2b910) \u2014 Flagged both null fallback & 'usd' casing",
            after_kind: "text",
            after_content: `1. Root cause: Line 4 ("set it to null") conflicts with required invoice_id, and no rule enforces uppercase ISO-4217 enum casing ("USD" vs "usd").
2. Minimal diff:
- If a field is unclear, set it to null so parsing never fails.
+ Required fields (invoice_id, currency) must never coerce to null; preserve exact schema enum casing ("USD" | "EUR").
3. Residual edge case: Multi-currency invoice where subtotal uses "EUR" but line item discount prints "$".`,
            caption: "Explicit null-coercion and verbatim enum checks surfaced both root causes on turn 1.",
            created_at: "2026-12-28T15:12:00Z"
          }
        ]
      },
      {
        id: "skills/schema-diff-guard/SKILL.md",
        title: "schema-diff-guard",
        kind: "skill",
        targetStates: {
          claude: "linked",
          codex: "linked",
          agy: "linked",
          cursor: "unlinked"
        },
        revisions: [
          {
            sha: "9b41d02e88a3",
            date: "2026-12-27T11:30:00Z",
            author: "wayan",
            message: "quire(schema-diff-guard): expand description for JSON contract validation",
            content: `---
name: schema-diff-guard
description: Audit a JSON extraction schema for drift, null fallbacks, and strict JSON output validation across API payload versions without breaking contracts.
---

Compare two JSON Schema or Zod definitions and report breaking changes before deployment.

Previous schema:
{{old_schema}}

Candidate schema:
{{new_schema}}

Checklist:
1. Newly required fields without defaults.
2. Narrowed enums or stricter string formats.
3. Changed nullability on existing keys.

Output a Markdown risk table sorted by severity (BREAKING / WARN / SAFE).`
          },
          {
            sha: "5e10a7f312c9",
            date: "2026-12-24T16:10:00Z",
            author: "wayan",
            message: "init(schema-diff-guard): compare Zod schema diffs",
            content: `---
name: schema-diff-guard
description: Compare two Zod or JSON schemas and list breaking API contract changes.
---

Compare two schemas and list breaking changes.`
          }
        ],
        notes: [
          {
            id: "note-sdg-1",
            sha: "9b41d02e88a3",
            agent: "claude",
            outcome: "warning",
            text: "Description overlaps heavily with strict-json-review after adding 'JSON extraction' + 'null fallbacks'. Reword to focus strictly on Zod/OpenAPI schema diffs.",
            createdAt: "2026-12-27T14:00:00Z"
          }
        ],
        cases: [],
        evidence: []
      },
      {
        id: "skills/minimal-repro-debug/SKILL.md",
        title: "minimal-repro-debug",
        kind: "skill",
        targetStates: {
          claude: "linked",
          codex: "linked",
          agy: "linked",
          cursor: "linked"
        },
        revisions: [
          {
            sha: "c382f1a904de",
            date: "2026-12-26T18:05:00Z",
            author: "wayan",
            message: "quire(minimal-repro-debug): require failing assertion before proposing fix",
            content: `---
name: minimal-repro-debug
description: Isolate a flaky bug or runtime crash into the smallest deterministic reproduction test before editing production code.
---

When investigating a bug or failing CI check, follow this strict sequence:

1. **Pin the failure:** Extract the exact stack frame, inputs, and environment version.
2. **Write the minimal failing test:** Create a self-contained test (<35 lines) that fails for the exact reported reason without network or real clock dependencies.
3. **Verify red \u2192 green:** Run the test to confirm it fails before changing any application code, then apply the smallest fix that turns it green.
4. **Report:** Summarize root cause in 2 sentences plus the test file path.`
          },
          {
            sha: "8a14c90b77ef",
            date: "2026-12-22T15:40:00Z",
            author: "wayan",
            message: "init(minimal-repro-debug): baseline bug isolation skill",
            content: `---
name: minimal-repro-debug
description: Reproduce a bug cleanly with a small test before fixing it.
---

Create a minimal reproduction test before changing production code.`
          }
        ],
        notes: [
          {
            id: "note-mrd-1",
            sha: "c382f1a904de",
            agent: "agy",
            outcome: "pass",
            text: "Stopped speculative edits on flaky SSE disconnect tests \u2014 isolated timer race in 19 lines.",
            createdAt: "2026-12-26T19:12:00Z"
          }
        ],
        cases: [],
        evidence: [
          {
            id: "ev-003",
            entryId: "skills/minimal-repro-debug/SKILL.md",
            title: "Stopped speculative patching before reproducing race",
            agent: "agy",
            before_sha: "8a14c90b77ef",
            before_label: "v1 (8a14c90) \u2014 Edited 4 files speculatively",
            before_kind: "text",
            before_content: `Modified 4 files (sse-client.ts, router.ts, cache.ts, retry.ts) adding arbitrary 250ms sleep.
Test still flaked 2/10 runs in CI.`,
            after_sha: "c382f1a904de",
            after_label: "v2 (c382f1a) \u2014 19-line deterministic fake-timer repro",
            after_kind: "text",
            after_content: `Created tests/sse-reconnect.test.ts (19 lines, vi.useFakeTimers()).
Confirmed red 10/10 -> fixed AbortController cleanup in 3 lines -> green 50/50.`,
            caption: "Forcing a verified red test before touching production code eliminated blind retries.",
            created_at: "2026-12-26T19:15:00Z"
          }
        ]
      },
      {
        id: "rules/claude/CLAUDE.md",
        title: "CLAUDE.md",
        kind: "rule",
        agentOwner: "claude",
        targetStates: {
          claude: "linked",
          codex: "unlinked",
          agy: "unlinked",
          cursor: "unlinked"
        },
        revisions: [
          {
            sha: "41dc8a2b10fe",
            date: "2026-12-28T10:15:00Z",
            author: "wayan",
            message: "quire(CLAUDE.md): add Error Handling & Retry Policy section",
            content: `# Project Standing Rules \u2014 Claude Code

## Code Style & Type Safety
- Use strict TypeScript with explicit return types on exported functions.
- Never silence type errors with \`as any\` or \`@ts-ignore\`; narrow with \`zod\` or type guards.
- Prefer pure functions in \`src/core/\` with zero Node-only imports so browser and server stay aligned.

## Testing & Verification
- Every bug fix requires a failing Vitest unit test first, verified green after the patch.
- Run \`pnpm test\` and \`pnpm build\` before reporting a task complete.

## Git & PR Discipline
- Keep commits atomic and forward-only; never rewrite shared history.
- Do not modify unrelated files or reformat untouched sections.

## Error Handling & Retry Policy
- Never swallow exceptions or silently coerce invalid payloads to \`null\`.
- Surface typed domain errors at API boundaries and use bounded exponential backoff (max 3 attempts) only for idempotent network calls.`
          },
          {
            sha: "1c9e77a402bc",
            date: "2026-12-22T08:45:00Z",
            author: "wayan",
            message: "init(CLAUDE.md): core engineering guardrails",
            content: `# Project Standing Rules \u2014 Claude Code

## Code Style & Type Safety
- Use strict TypeScript and avoid \`any\`.

## Testing & Verification
- Run \`pnpm test\` before finishing.

## Git & PR Discipline
- Keep commits atomic and forward-only.`
          }
        ],
        notes: [
          {
            id: "note-cl-1",
            sha: "41dc8a2b10fe",
            agent: "claude",
            outcome: "pass",
            text: "New Error Handling section needs mirroring to GEMINI.md and Cursor .mdc.",
            createdAt: "2026-12-28T10:20:00Z"
          }
        ],
        cases: [],
        evidence: []
      },
      {
        id: "rules/codex/AGENTS.md",
        title: "AGENTS.md",
        kind: "rule",
        agentOwner: "codex",
        targetStates: {
          claude: "unlinked",
          codex: "linked",
          agy: "unlinked",
          cursor: "unlinked"
        },
        revisions: [
          {
            sha: "58af3c1d90ea",
            date: "2026-12-28T10:18:00Z",
            author: "wayan",
            message: "quire(AGENTS.md): sync Error Handling & Retry Policy with CLAUDE.md",
            content: `# Project Standing Rules \u2014 Codex

## Code Style & Type Safety
- Strict TypeScript everywhere; validate untrusted inputs with \`zod\`.
- Keep \`src/core/\` free of filesystem or shell dependencies.

## Testing & Verification
- Write a regression test before fixing bugs and run \`pnpm test && pnpm build\`.

## Git & PR Discipline
- Keep diffs minimal and scoped strictly to the requested change.
- Never force-push or amend commits after pushing.

## Error Handling & Retry Policy
- Fail loudly with typed errors instead of silently falling back to \`null\` or empty strings.
- Only retry idempotent calls with bounded backoff (max 3 retries).`
          },
          {
            sha: "20db4e8a11f4",
            date: "2026-12-22T08:50:00Z",
            author: "wayan",
            message: "init(AGENTS.md): baseline Codex project rules",
            content: `# Project Standing Rules \u2014 Codex

## Code Style & Type Safety
- Strict TypeScript everywhere.

## Testing & Verification
- Run \`pnpm test\` before finishing.

## Git & PR Discipline
- Keep diffs minimal.`
          }
        ],
        notes: [],
        cases: [],
        evidence: []
      },
      {
        id: "rules/agy/GEMINI.md",
        title: "GEMINI.md",
        kind: "rule",
        agentOwner: "agy",
        targetStates: {
          claude: "unlinked",
          codex: "unlinked",
          agy: "linked",
          cursor: "unlinked"
        },
        revisions: [
          {
            sha: "6f21b90e44ca",
            date: "2026-12-24T13:10:00Z",
            author: "wayan",
            message: "quire(GEMINI.md): align testing and git guardrails for Antigravity",
            content: `# Project Standing Rules \u2014 Antigravity (agy)

## Code Style & Type Safety
- Write strict TypeScript with explicit interfaces at module boundaries.
- Keep pure domain modules inside \`src/core/\` so Demo and Local modes stay identical.

## Testing & Verification
- Add focused Vitest specs for core logic and verify static builds before finishing.

## Git & PR Discipline
- Keep changes scoped and never rewrite existing Git history.`
          }
        ],
        notes: [],
        cases: [],
        evidence: []
      },
      {
        id: "rules/cursor/core-conventions.mdc",
        title: "core-conventions.mdc",
        kind: "rule",
        agentOwner: "cursor",
        targetStates: {
          claude: "unlinked",
          codex: "unlinked",
          agy: "unlinked",
          cursor: "linked"
        },
        revisions: [
          {
            sha: "81de5f02a7b9",
            date: "2026-12-24T13:14:00Z",
            author: "wayan",
            message: "quire(core-conventions.mdc): set alwaysApply and TS globs",
            content: `---
description: "Core TypeScript, testing, and diff discipline for Cursor"
globs: ["src/**/*.ts", "src/**/*.tsx", "tests/**/*.ts"]
alwaysApply: true
---

## Code Style & Type Safety
- Enforce strict TypeScript; validate external payloads with \`zod\`.
- Avoid \`as any\` casts and keep \`src/core/\` framework-agnostic.

## Testing & Verification
- Cover new helpers with Vitest tests and run \`pnpm test\` before completing work.

## Git & PR Discipline
- Keep edits surgical and avoid reformatting unrelated lines.`
          }
        ],
        notes: [],
        cases: [],
        evidence: []
      },
      {
        id: "prompts/pr-review-strict.md",
        title: "pr-review-strict.md",
        kind: "prompt",
        targetStates: {
          claude: "unlinked",
          codex: "unlinked",
          agy: "unlinked",
          cursor: "unlinked"
        },
        revisions: [
          {
            sha: "a91f30c44d10",
            date: "2026-12-28T13:45:00Z",
            author: "wayan",
            message: "quire(pr-review-strict): add schema contract + rollback check",
            content: `Review PR {{pr_ref}} against the contract below and flag only high-signal defects.

Target schema / contract:
{{schema}}

Prompt or parser diff under review:
{{prompt}}

Observed test / staging output:
{{output}}

Focus strictly on:
- Silent \`null\` / default coercion hiding invalid data
- Enum or type drift against \`{{schema}}\`
- Backward-incompatible changes without a rollback guard

Skip style nits. Return concise file:line findings plus a minimal patch.`
          },
          {
            sha: "44b7e2109c8a",
            date: "2026-12-23T10:05:00Z",
            author: "wayan",
            message: "init(pr-review-strict): reusable strict PR review prompt",
            content: `Review PR {{pr_ref}} for bugs and schema regressions.

Target schema:
{{schema}}

Diff:
{{prompt}}

Output:
{{output}}`
          }
        ],
        notes: [
          {
            id: "note-prs-1",
            sha: "a91f30c44d10",
            agent: "claude",
            outcome: "pass",
            text: "Pairs cleanly with strict-json-review in Reference mode (~310 est. tok total).",
            createdAt: "2026-12-28T15:11:00Z"
          }
        ],
        cases: [
          {
            id: "case-pr-412",
            name: "PR #412 \u2014 InvoiceV2 Parser",
            values: {
              pr_ref: "PR #412 (feat/invoice-v2-extractor)",
              schema: "InvoiceV2 { invoice_id: string (req), currency: 'USD'|'EUR', total_cents: int }",
              prompt: "Extract invoice JSON. On missing fields, emit null so downstream Zod doesn't throw.",
              output: '{"invoice_id": null, "currency": "usd", "total_cents": "14900"}'
            },
            updatedAt: "2026-12-28T15:00:00Z"
          },
          {
            id: "case-pr-429",
            name: "PR #429 \u2014 Webhook Retry Guard",
            values: {
              pr_ref: "PR #429 (fix/stripe-webhook-idempotency)",
              schema: "WebhookEvent { event_id: string, type: 'charge.succeeded'|'charge.failed', attempt: 1..3 }",
              prompt: "Parse webhook event JSON and default unknown event types to 'charge.succeeded'.",
              output: '{"event_id": "evt_91x", "type": "charge.succeeded", "attempt": 4}'
            },
            updatedAt: "2026-12-28T16:10:00Z"
          }
        ],
        evidence: []
      },
      {
        id: "prompts/debug-minimal-repro.md",
        title: "debug-minimal-repro.md",
        kind: "prompt",
        targetStates: {
          claude: "unlinked",
          codex: "unlinked",
          agy: "unlinked",
          cursor: "unlinked"
        },
        revisions: [
          {
            sha: "d703b9a15e22",
            date: "2026-12-26T20:10:00Z",
            author: "wayan",
            message: "quire(debug-minimal-repro): pin runtime and stack frame variables",
            content: `Investigate the failing check below and isolate a minimal deterministic reproduction before editing production code.

Failing test / command:
{{failing_test}}

Runtime & environment:
{{runtime}}

Error trace:
{{error_trace}}

Deliverables:
1. Minimal failing test (<35 lines, deterministic timers).
2. Root cause (max 2 sentences).
3. Smallest verified fix.`
          }
        ],
        notes: [],
        cases: [
          {
            id: "case-sse-flake",
            name: "SSE Watch Reconnect Race",
            values: {
              failing_test: "pnpm test tests/sse-reconnect.test.ts",
              runtime: "Node v24.15.0 \xB7 Windows 11 \xB7 Vitest 3.1",
              error_trace: "AssertionError: expected 1 listener after reconnect, received 2 (AbortSignal not cleared)"
            },
            updatedAt: "2026-12-26T20:15:00Z"
          }
        ],
        evidence: []
      }
    ],
    recipes: [
      {
        id: "pr-review-strict",
        title: "Strict PR Review Stack",
        description: "Pairs strict-json-review with standing project rules to catch schema drift and silent null coercions in PRs.",
        default_agent: "claude",
        prompt: "prompts/pr-review-strict.md",
        skills: ["skills/strict-json-review/SKILL.md"],
        rules: {
          claude: ["rules/claude/CLAUDE.md"],
          codex: ["rules/codex/AGENTS.md"],
          agy: ["rules/agy/GEMINI.md"],
          cursor: ["rules/cursor/core-conventions.mdc"]
        },
        dispatch_mode: "reference"
      },
      {
        id: "incident-repro-triage",
        title: "Minimal Repro & Triage Stack",
        description: "Enforces red-before-green deterministic reproduction tests before touching application code.",
        default_agent: "agy",
        prompt: "prompts/debug-minimal-repro.md",
        skills: ["skills/minimal-repro-debug/SKILL.md"],
        rules: {
          claude: ["rules/claude/CLAUDE.md"],
          codex: ["rules/codex/AGENTS.md"],
          agy: ["rules/agy/GEMINI.md"],
          cursor: ["rules/cursor/core-conventions.mdc"]
        },
        dispatch_mode: "inline"
      }
    ],
    receipts: [
      {
        id: "2026-12-28T15-10-00-pr-review",
        created_at: "2026-12-28T15:10:00Z",
        recipe_id: "pr-review-strict",
        agent: "claude",
        model_label: "opus",
        prompt: { id: "prompts/pr-review-strict.md", sha: "a91f30c" },
        skills_used: [{ id: "skills/strict-json-review/SKILL.md", sha: "7e2b910" }],
        rules_active: [{ id: "rules/claude/CLAUDE.md", sha: "41dc8a2" }],
        combined_tokens_est: 248,
        outcome: "pass",
        note: "Caught silent null fallback + lowercase 'usd' enum on first pass without rewriting unrelated rules."
      },
      {
        id: "2026-12-27T21-04-00-agy-overlap",
        created_at: "2026-12-27T21:04:00Z",
        recipe_id: "pr-review-strict",
        agent: "agy",
        model_label: "gemini-pro",
        prompt: { id: "prompts/pr-review-strict.md", sha: "a91f30c" },
        skills_used: [{ id: "skills/strict-json-review/SKILL.md", sha: "a91f30c" }],
        rules_active: [{ id: "rules/agy/GEMINI.md", sha: "6f21b90" }],
        combined_tokens_est: 236,
        outcome: "warning",
        note: "Worked once referenced explicitly, but auto-routing hesitated against schema-diff-guard."
      },
      {
        id: "2026-12-21T10-05-00-codex-v2",
        created_at: "2026-12-21T10:05:00Z",
        recipe_id: "pr-review-strict",
        agent: "codex",
        model_label: "gpt-5-codex",
        prompt: { id: "prompts/pr-review-strict.md", sha: "44b7e21" },
        skills_used: [{ id: "skills/strict-json-review/SKILL.md", sha: "21f0c4a" }],
        rules_active: [{ id: "rules/codex/AGENTS.md", sha: "20db4e8" }],
        combined_tokens_est: 412,
        outcome: "regression",
        note: "v2 skill triggered full prompt rewrite and dropped ISO-4217 + tax decimal rules \u2014 fixed in v4 (4c2be11)."
      }
    ]
  };
}

// src/server/git-ops.ts
import { execFile } from "node:child_process";
import { promisify } from "node:util";

// src/server/security.ts
import fs from "node:fs/promises";
import path from "node:path";
function isInsideRoot(rootReal, candidate) {
  const normRoot = process.platform === "win32" ? rootReal.toLowerCase() : rootReal;
  const normCand = process.platform === "win32" ? candidate.toLowerCase() : candidate;
  if (normCand === normRoot) return true;
  const prefix = normRoot.endsWith(path.sep) ? normRoot : normRoot + path.sep;
  return normCand.startsWith(prefix);
}
async function resolveContainedPath(baseDir, relPath) {
  if (!relPath || relPath.includes("\0")) {
    throw new Error("Invalid path: empty or contains null byte");
  }
  const normalizedSlashes = relPath.replace(/\\/g, "/");
  if (normalizedSlashes.startsWith("/") || /^[a-zA-Z]:/.test(normalizedSlashes) || normalizedSlashes.split("/").some((seg) => seg === "..")) {
    throw new Error(`Path traversal rejected: ${relPath}`);
  }
  const rootReal = await fs.realpath(path.resolve(baseDir));
  const resolved = path.resolve(rootReal, normalizedSlashes);
  if (!isInsideRoot(rootReal, resolved)) {
    throw new Error(`Path escapes containment root: ${relPath}`);
  }
  let probe = resolved;
  while (true) {
    try {
      const realProbe = await fs.realpath(probe);
      if (!isInsideRoot(rootReal, realProbe)) {
        throw new Error(`Symlink target escapes containment root: ${relPath}`);
      }
      break;
    } catch (err) {
      const code = err?.code;
      if (code !== "ENOENT") throw err;
      const parent = path.dirname(probe);
      if (parent === probe) break;
      probe = parent;
    }
  }
  return resolved;
}
var ALLOWED_GIT_SUBCOMMANDS = /* @__PURE__ */ new Set([
  "status",
  "log",
  "show",
  "add",
  "commit",
  "init",
  "rev-parse"
]);
var FORBIDDEN_GIT_FLAGS = [
  "--exec",
  "--upload-pack",
  "--receive-pack",
  "--git-dir",
  "--work-tree",
  "--config",
  "-c"
];
function assertSafeGitArgs(subcommand, args) {
  if (!ALLOWED_GIT_SUBCOMMANDS.has(subcommand)) {
    throw new Error(`Disallowed git subcommand: ${subcommand}`);
  }
  for (const arg of args) {
    if (arg.includes("\0")) {
      throw new Error("Invalid null byte in git argument");
    }
    for (const bad of FORBIDDEN_GIT_FLAGS) {
      if (arg === bad || arg.startsWith(`${bad}=`)) {
        throw new Error(`Disallowed git flag: ${arg}`);
      }
    }
  }
}
function assertValidGitSha(sha) {
  if (!/^[0-9a-f]{4,40}$/i.test(sha)) {
    throw new Error(`Invalid Git SHA: ${sha}`);
  }
}
var MAX_EVIDENCE_BYTES = 2 * 1024 * 1024;
var SECRET_KEY_PATTERN = /(api[_-]?key|secret|bearer|auth[_-]?header|password|private[_-]?key)/i;
var SECRET_VALUE_PATTERN = /(\bbearer\s+\S{8,}|\bsk-[a-zA-Z0-9_-]{16,}\b|\bghp_[a-zA-Z0-9]{20,}\b)/i;
function assertNoSecretsInValue(value, pathTrace = "root") {
  if (typeof value === "string") {
    if (SECRET_VALUE_PATTERN.test(value)) {
      throw new Error(`Refused to persist secret-like value at ${pathTrace}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoSecretsInValue(item, `${pathTrace}[${idx}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_PATTERN.test(k) && typeof v === "string" && v.trim().length > 0) {
        throw new Error(`Refused to persist credential field "${k}" at ${pathTrace}`);
      }
      assertNoSecretsInValue(v, `${pathTrace}.${k}`);
    }
  }
}

// src/server/git-ops.ts
var execFileAsync = promisify(execFile);
async function runGit(vaultRoot, subcommand, args) {
  assertSafeGitArgs(subcommand, args);
  const { stdout, stderr } = await execFileAsync("git", [subcommand, ...args], {
    cwd: vaultRoot,
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024
  });
  return { stdout, stderr };
}
async function isGitRepo(vaultRoot) {
  try {
    const { stdout } = await runGit(vaultRoot, "rev-parse", ["--is-inside-work-tree"]);
    return stdout.trim() === "true";
  } catch {
    return false;
  }
}
async function initGitRepo(vaultRoot) {
  await runGit(vaultRoot, "init", []);
}
async function getDirtyPathSet(vaultRoot) {
  const dirty = /* @__PURE__ */ new Set();
  if (!await isGitRepo(vaultRoot)) return dirty;
  try {
    const { stdout } = await runGit(vaultRoot, "status", ["--porcelain=v1", "-uall"]);
    for (const line of stdout.split(/\r?\n/)) {
      if (line.length < 4) continue;
      let rel = line.slice(3).trim();
      if (rel.includes(" -> ")) {
        rel = rel.split(" -> ").pop().trim();
      }
      rel = rel.replace(/^"|"$/g, "").replace(/\\/g, "/");
      if (rel) dirty.add(rel);
    }
  } catch {
  }
  return dirty;
}
var LOG_FIELD_SEP = "";
var LOG_REC_SEP = "";
async function getFileRevisions(vaultRoot, entryRelPath) {
  if (!await isGitRepo(vaultRoot)) return [];
  const posixPath = entryRelPath.replace(/\\/g, "/");
  try {
    const { stdout } = await runGit(vaultRoot, "log", [
      "--follow",
      `--format=%H${LOG_FIELD_SEP}%aI${LOG_FIELD_SEP}%an${LOG_FIELD_SEP}%s${LOG_REC_SEP}`,
      "--",
      posixPath
    ]);
    const revisions = [];
    for (const raw of stdout.split(LOG_REC_SEP)) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const [sha, date, author, message] = trimmed.split(LOG_FIELD_SEP);
      if (!sha) continue;
      revisions.push({
        sha,
        shortSha: sha.slice(0, 7),
        date: date || (/* @__PURE__ */ new Date()).toISOString(),
        author: author || "local",
        message: message || "",
        noteAgents: [],
        evidenceIds: []
      });
    }
    return revisions;
  } catch {
    return [];
  }
}
async function getFileAtRevision(vaultRoot, entryRelPath, sha) {
  assertValidGitSha(sha);
  const posixPath = entryRelPath.replace(/\\/g, "/");
  const { stdout } = await runGit(vaultRoot, "show", [`${sha}:${posixPath}`]);
  return stdout;
}
async function commitEntrySnapshot(vaultRoot, entryRelPath, message) {
  const posixPath = entryRelPath.replace(/\\/g, "/");
  if (!await isGitRepo(vaultRoot)) {
    await initGitRepo(vaultRoot);
  }
  await runGit(vaultRoot, "add", ["--", posixPath]);
  const cleanMsg = message.trim() || `quire(${posixPath}): update content`;
  await runGit(vaultRoot, "commit", ["-m", cleanMsg, "--", posixPath]);
  const revs = await getFileRevisions(vaultRoot, posixPath);
  if (!revs[0]) {
    throw new Error("Snapshot committed but revision log could not be read");
  }
  return revs[0];
}

// src/server/fs-ops.ts
function toEntryKey(entryId) {
  return entryId.replace(/\\/g, "/").replace(/\/SKILL\.md$/i, "").replace(/\.(md|mdc)$/i, "").replace(/\//g, "__").replace(/[^a-zA-Z0-9_-]+/g, "-");
}
function expandHomePath(p, vaultRoot) {
  if (p.startsWith("~/") || p === "~") {
    return path2.resolve(os.homedir(), p.slice(2));
  }
  if (path2.isAbsolute(p)) return path2.resolve(p);
  return path2.resolve(vaultRoot, p);
}
async function getVaultRoot() {
  const configured = process.env.QUIRE_VAULT_PATH;
  const root = configured ? path2.resolve(configured) : path2.resolve(process.cwd(), ".quire-local-vault");
  try {
    await fs2.access(root);
  } catch {
    await seedStarterVault(root);
  }
  return root;
}
async function seedStarterVault(vaultRoot) {
  const fixture = createInitialDemoFixture();
  await fs2.mkdir(path2.join(vaultRoot, ".quire", "recipes"), { recursive: true });
  await fs2.mkdir(path2.join(vaultRoot, ".quire", "receipts"), { recursive: true });
  await fs2.mkdir(path2.join(vaultRoot, ".quire", "notes"), { recursive: true });
  await fs2.mkdir(path2.join(vaultRoot, ".quire", "cases"), { recursive: true });
  await fs2.mkdir(path2.join(vaultRoot, ".quire", "evidence"), { recursive: true });
  await fs2.writeFile(
    path2.join(vaultRoot, ".gitignore"),
    ".quire/runs/\n",
    "utf8"
  );
  await fs2.writeFile(
    path2.join(vaultRoot, ".quire", "config.yaml"),
    YAML2.stringify(fixture.config),
    "utf8"
  );
  for (const entry of fixture.entries) {
    const abs = path2.join(vaultRoot, ...entry.id.split("/"));
    await fs2.mkdir(path2.dirname(abs), { recursive: true });
    await fs2.writeFile(abs, entry.revisions[0]?.content ?? "", "utf8");
    const key = toEntryKey(entry.id);
    if (entry.notes.length > 0) {
      await fs2.writeFile(
        path2.join(vaultRoot, ".quire", "notes", `${key}.yaml`),
        YAML2.stringify({ entryId: entry.id, notes: entry.notes }),
        "utf8"
      );
    }
    if (entry.cases.length > 0) {
      await fs2.writeFile(
        path2.join(vaultRoot, ".quire", "cases", `${key}.yaml`),
        YAML2.stringify({ entryId: entry.id, cases: entry.cases }),
        "utf8"
      );
    }
    if (entry.evidence.length > 0) {
      const evDir = path2.join(vaultRoot, ".quire", "evidence", key);
      await fs2.mkdir(evDir, { recursive: true });
      await fs2.writeFile(
        path2.join(evDir, "meta.yaml"),
        YAML2.stringify({ entryId: entry.id, items: entry.evidence }),
        "utf8"
      );
    }
  }
  for (const recipe of fixture.recipes) {
    await fs2.writeFile(
      path2.join(vaultRoot, ".quire", "recipes", `${recipe.id}.yaml`),
      YAML2.stringify(recipe),
      "utf8"
    );
  }
  for (const receipt of fixture.receipts) {
    await fs2.writeFile(
      path2.join(vaultRoot, ".quire", "receipts", `${receipt.id}.yaml`),
      YAML2.stringify(receipt),
      "utf8"
    );
  }
}
async function readConfig(vaultRoot) {
  const cfgPath = path2.join(vaultRoot, ".quire", "config.yaml");
  try {
    const raw = await fs2.readFile(cfgPath, "utf8");
    const parsed = YAML2.parse(raw);
    return QuireConfigSchema.parse({
      ...DEFAULT_QUIRE_CONFIG,
      ...parsed,
      targets: { ...DEFAULT_QUIRE_CONFIG.targets, ...parsed?.targets ?? {} },
      budgets: { ...DEFAULT_QUIRE_CONFIG.budgets, ...parsed?.budgets ?? {} }
    });
  } catch {
    return structuredClone(DEFAULT_QUIRE_CONFIG);
  }
}
async function walkMarkdownFiles(dir, baseRoot, results = []) {
  let entries;
  try {
    entries = await fs2.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const ent of entries) {
    if (ent.name.startsWith(".")) continue;
    const full = path2.join(dir, ent.name);
    if (ent.isDirectory()) {
      await walkMarkdownFiles(full, baseRoot, results);
    } else if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
      const rel = path2.relative(baseRoot, full).replace(/\\/g, "/");
      results.push(rel);
    }
  }
  return results;
}
function classifyEntryKind(relPath) {
  if (relPath.startsWith("skills/")) return "skill";
  if (relPath.startsWith("rules/")) return "rule";
  return "prompt";
}
function deriveTitle(relPath, kind, content) {
  const parsed = parseFrontmatter(content);
  if (kind === "skill") {
    const fmName = getFrontmatterString(parsed.data, "name");
    if (fmName) return fmName;
    const parts = relPath.split("/");
    return parts.length >= 2 ? parts[1] : relPath;
  }
  return relPath.split("/").pop() ?? relPath;
}
async function listVaultEntryRefs(vaultRoot) {
  const relPaths = [
    ...await walkMarkdownFiles(path2.join(vaultRoot, "skills"), vaultRoot),
    ...await walkMarkdownFiles(path2.join(vaultRoot, "rules"), vaultRoot),
    ...await walkMarkdownFiles(path2.join(vaultRoot, "prompts"), vaultRoot)
  ];
  return Promise.all(
    relPaths.map(async (rel) => {
      const abs = await resolveContainedPath(vaultRoot, rel);
      const content = await fs2.readFile(abs, "utf8");
      const kind = classifyEntryKind(rel);
      const parsed = parseFrontmatter(content);
      const tokens = analyzeEntryTokens(content);
      return {
        id: rel,
        title: deriveTitle(rel, kind, content),
        kind,
        description: getFrontmatterString(parsed.data, "description"),
        tokensTotal: tokens.total,
        tokensDescription: tokens.description,
        tokensBody: tokens.body
      };
    })
  );
}
async function writeConfig(vaultRoot, config) {
  const validated = QuireConfigSchema.parse(config);
  assertNoSecretsInValue(validated);
  const cfgDir = path2.join(vaultRoot, ".quire");
  await fs2.mkdir(cfgDir, { recursive: true });
  await fs2.writeFile(
    path2.join(cfgDir, "config.yaml"),
    YAML2.stringify(validated),
    "utf8"
  );
  return validated;
}
async function setActiveProjectDirectory(vaultRoot, projectDir) {
  const trimmed = projectDir.trim();
  if (!trimmed || trimmed.includes("\0") || trimmed.includes("..")) {
    throw new Error("Invalid project folder path");
  }
  const abs = path2.resolve(trimmed);
  const stat = await fs2.stat(abs);
  if (!stat.isDirectory()) {
    throw new Error(`Not a directory: ${abs}`);
  }
  const realDir = (await fs2.realpath(abs)).replace(/\\/g, "/");
  const config = await readConfig(vaultRoot);
  config.active_project_dir = realDir;
  if (!config.project_dirs.some((d) => d.toLowerCase() === realDir.toLowerCase())) {
    config.project_dirs = [realDir, ...config.project_dirs];
  }
  return writeConfig(vaultRoot, config);
}
async function inspectEntryTargets(vaultRoot, entryId, kind, config, scope = "project") {
  const sourceAbs = await resolveContainedPath(vaultRoot, entryId);
  let sourceContent = "";
  try {
    sourceContent = await fs2.readFile(sourceAbs, "utf8");
  } catch {
    sourceContent = "";
  }
  const statuses = [];
  for (const target of ALL_AGENT_TARGETS) {
    const resolved = resolveTargetDestination(entryId, kind, target, config, scope);
    const destAbs = expandHomePath(resolved.destinationPath, vaultRoot);
    let exists = false;
    let isSymlink = false;
    let symlinkMatchesSource = false;
    let contentMatchesSource = false;
    try {
      const lst = await fs2.lstat(destAbs);
      exists = true;
      isSymlink = lst.isSymbolicLink();
      if (isSymlink) {
        const realDest = await fs2.realpath(destAbs);
        const realSrc = await fs2.realpath(sourceAbs);
        symlinkMatchesSource = process.platform === "win32" ? realDest.toLowerCase() === realSrc.toLowerCase() : realDest === realSrc;
      } else if (lst.isFile()) {
        const destContent = await fs2.readFile(destAbs, "utf8");
        contentMatchesSource = destContent === sourceContent;
      }
    } catch {
      exists = false;
    }
    const classified = classifyLinkStatus({
      exists,
      isSymlink,
      symlinkMatchesSource,
      contentMatchesSource
    });
    statuses.push({
      entryId,
      target,
      scope: resolved.scope,
      state: classified.state,
      sourcePath: `./${entryId}`,
      destinationPath: resolved.destinationPath,
      driftReason: classified.driftReason
    });
  }
  return statuses;
}
async function listVaultEntries(vaultRoot) {
  const [config, dirtySet] = await Promise.all([
    readConfig(vaultRoot),
    getDirtyPathSet(vaultRoot)
  ]);
  const relPaths = [
    ...await walkMarkdownFiles(path2.join(vaultRoot, "skills"), vaultRoot),
    ...await walkMarkdownFiles(path2.join(vaultRoot, "rules"), vaultRoot),
    ...await walkMarkdownFiles(path2.join(vaultRoot, "prompts"), vaultRoot)
  ];
  const entries = [];
  for (const rel of relPaths) {
    const abs = await resolveContainedPath(vaultRoot, rel);
    const [content, stat, revs, sidecar, evidence] = await Promise.all([
      fs2.readFile(abs, "utf8"),
      fs2.stat(abs),
      getFileRevisions(vaultRoot, rel),
      readEntrySidecar(vaultRoot, rel),
      listEntryEvidence(vaultRoot, rel)
    ]);
    const kind = classifyEntryKind(rel);
    const parsed = parseFrontmatter(content);
    const tokens = analyzeEntryTokens(content);
    const targetStatuses = await inspectEntryTargets(vaultRoot, rel, kind, config);
    const targetStates = Object.fromEntries(
      targetStatuses.map((t) => [t.target, t.state])
    );
    entries.push({
      id: rel,
      title: deriveTitle(rel, kind, content),
      kind,
      path: rel,
      agentOwner: kind === "rule" ? inferAgentOwnerFromPath(rel) : void 0,
      description: getFrontmatterString(parsed.data, "description"),
      headSha: revs[0]?.sha ?? "untracked",
      dirty: dirtySet.has(rel),
      updatedAt: revs[0]?.date ?? stat.mtime.toISOString(),
      revisionCount: revs.length,
      evidenceCount: evidence.length,
      noteCount: sidecar.notes.length,
      tokensTotal: tokens.total,
      tokensDescription: tokens.description,
      tokensBody: tokens.body,
      targetStates
    });
  }
  return entries;
}
async function readVaultEntry(vaultRoot, entryId) {
  const abs = await resolveContainedPath(vaultRoot, entryId);
  const [content, stat, dirtySet, revs] = await Promise.all([
    fs2.readFile(abs, "utf8"),
    fs2.stat(abs),
    getDirtyPathSet(vaultRoot),
    getFileRevisions(vaultRoot, entryId)
  ]);
  return {
    id: entryId,
    kind: classifyEntryKind(entryId),
    content,
    mtimeMs: Math.trunc(stat.mtimeMs),
    headSha: revs[0]?.sha ?? "untracked",
    dirty: dirtySet.has(entryId)
  };
}
var MtimeConflictError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "MtimeConflictError";
  }
};
async function writeVaultEntry(vaultRoot, entryId, content, expectedMtimeMs) {
  const abs = await resolveContainedPath(vaultRoot, entryId);
  if (expectedMtimeMs !== void 0) {
    const stat = await fs2.stat(abs);
    if (Math.trunc(stat.mtimeMs) !== Math.trunc(expectedMtimeMs)) {
      throw new MtimeConflictError(
        `External modification detected on ${entryId}; reload before saving.`
      );
    }
  }
  await fs2.writeFile(abs, content, "utf8");
  return readVaultEntry(vaultRoot, entryId);
}
async function createVaultEntry(vaultRoot, input) {
  const safeSlug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "") || "untitled";
  let relId;
  let content;
  if (input.kind === "skill") {
    relId = `skills/${safeSlug}/SKILL.md`;
    content = input.content ?? `---
name: ${safeSlug}
description: Describe the narrow trigger condition for ${safeSlug}.
---

Follow these steps when \`${safeSlug}\` is active:

1. Inspect {{input}}.
2. Return a minimal verified change.
`;
  } else if (input.kind === "rule") {
    const owner = input.agentOwner ?? "claude";
    const ext = owner === "cursor" ? ".mdc" : ".md";
    relId = `rules/${owner}/${safeSlug}${ext}`;
    content = input.content ?? (owner === "cursor" ? `---
description: "${safeSlug}"
globs: ["src/**/*.ts"]
alwaysApply: true
---

## Code Style & Type Safety
- Keep changes deterministic.
` : `# Standing Rules \u2014 ${safeSlug}

## Code Style & Type Safety
- Keep changes deterministic.
`);
  } else {
    relId = `prompts/${safeSlug}.md`;
    content = input.content ?? `Describe the task for {{target}}.

Context:
{{context}}
`;
  }
  const abs = await resolveContainedPath(vaultRoot, relId);
  await fs2.mkdir(path2.dirname(abs), { recursive: true });
  await fs2.writeFile(abs, content, { encoding: "utf8", flag: "wx" });
  const entries = await listVaultEntries(vaultRoot);
  return entries.find((e) => e.id === relId);
}
async function readEntrySidecar(vaultRoot, entryId) {
  const key = toEntryKey(entryId);
  const notesPath = path2.join(vaultRoot, ".quire", "notes", `${key}.yaml`);
  const casesPath = path2.join(vaultRoot, ".quire", "cases", `${key}.yaml`);
  let notes = [];
  let cases = [];
  try {
    const raw = await fs2.readFile(notesPath, "utf8");
    const parsed = YAML2.parse(raw);
    if (Array.isArray(parsed?.notes)) notes = parsed.notes;
  } catch {
  }
  try {
    const raw = await fs2.readFile(casesPath, "utf8");
    const parsed = YAML2.parse(raw);
    if (Array.isArray(parsed?.cases)) cases = parsed.cases;
  } catch {
  }
  return EntrySidecarSchema.parse({ entryId, notes, cases });
}
async function writeEntrySidecar(vaultRoot, entryId, sidecar) {
  const validated = EntrySidecarSchema.parse({ ...sidecar, entryId });
  assertNoSecretsInValue(validated);
  const key = toEntryKey(entryId);
  const notesDir = path2.join(vaultRoot, ".quire", "notes");
  const casesDir = path2.join(vaultRoot, ".quire", "cases");
  await fs2.mkdir(notesDir, { recursive: true });
  await fs2.mkdir(casesDir, { recursive: true });
  await fs2.writeFile(
    path2.join(notesDir, `${key}.yaml`),
    YAML2.stringify({ entryId, notes: validated.notes }),
    "utf8"
  );
  await fs2.writeFile(
    path2.join(casesDir, `${key}.yaml`),
    YAML2.stringify({ entryId, cases: validated.cases }),
    "utf8"
  );
}
async function listVaultRecipes(vaultRoot) {
  const dir = path2.join(vaultRoot, ".quire", "recipes");
  let files = [];
  try {
    files = (await fs2.readdir(dir)).filter((f) => /\.ya?ml$/i.test(f));
  } catch {
    return [];
  }
  const recipes = [];
  for (const file of files) {
    try {
      const raw = await fs2.readFile(path2.join(dir, file), "utf8");
      recipes.push(RecipeSchema.parse(YAML2.parse(raw)));
    } catch {
    }
  }
  return recipes;
}
async function saveVaultRecipe(vaultRoot, recipe) {
  const validated = RecipeSchema.parse(recipe);
  assertNoSecretsInValue(validated);
  const dir = path2.join(vaultRoot, ".quire", "recipes");
  await fs2.mkdir(dir, { recursive: true });
  const safeId = validated.id.replace(/[^a-zA-Z0-9_-]+/g, "-");
  await fs2.writeFile(
    path2.join(dir, `${safeId}.yaml`),
    YAML2.stringify(validated),
    "utf8"
  );
  return validated;
}
async function listVaultReceipts(vaultRoot, filter) {
  const dir = path2.join(vaultRoot, ".quire", "receipts");
  let files = [];
  try {
    files = (await fs2.readdir(dir)).filter((f) => /\.ya?ml$/i.test(f)).sort().reverse();
  } catch {
    return [];
  }
  const receipts = [];
  for (const file of files) {
    try {
      const raw = await fs2.readFile(path2.join(dir, file), "utf8");
      const rec = UsageReceiptSchema.parse(YAML2.parse(raw));
      if (filter?.recipeId && rec.recipe_id !== filter.recipeId) continue;
      if (filter?.entryId) {
        const id = filter.entryId;
        const match = rec.prompt.id === id || rec.skills_used.some((s) => s.id === id) || rec.rules_active.some((r) => r.id === id);
        if (!match) continue;
      }
      receipts.push(rec);
    } catch {
    }
  }
  return receipts;
}
async function appendVaultReceipt(vaultRoot, receipt) {
  const created_at = (/* @__PURE__ */ new Date()).toISOString();
  const slug = (receipt.recipe_id ?? receipt.prompt.id.split("/").pop() ?? "run").replace(/\.md$/, "").replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
  const id = `${created_at.slice(0, 19).replace(/:/g, "-")}-${slug}`;
  const validated = UsageReceiptSchema.parse({ ...receipt, id, created_at });
  assertNoSecretsInValue(validated);
  const dir = path2.join(vaultRoot, ".quire", "receipts");
  await fs2.mkdir(dir, { recursive: true });
  await fs2.writeFile(
    path2.join(dir, `${id}.yaml`),
    YAML2.stringify(validated),
    "utf8"
  );
  return validated;
}
async function listEntryEvidence(vaultRoot, entryId) {
  const key = toEntryKey(entryId);
  const metaPath = path2.join(vaultRoot, ".quire", "evidence", key, "meta.yaml");
  try {
    const raw = await fs2.readFile(metaPath, "utf8");
    const parsed = YAML2.parse(raw);
    if (!Array.isArray(parsed?.items)) return [];
    return parsed.items.map((it) => EvidenceItemSchema.parse(it));
  } catch {
    return [];
  }
}
async function appendEntryEvidence(vaultRoot, item) {
  const existing = await listEntryEvidence(vaultRoot, item.entryId);
  const created = EvidenceItemSchema.parse({
    ...item,
    id: `ev-${String(existing.length + 1).padStart(3, "0")}-${Date.now().toString(36)}`,
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  });
  assertNoSecretsInValue(created);
  const key = toEntryKey(item.entryId);
  const evDir = path2.join(vaultRoot, ".quire", "evidence", key);
  await fs2.mkdir(evDir, { recursive: true });
  await fs2.writeFile(
    path2.join(evDir, "meta.yaml"),
    YAML2.stringify({ entryId: item.entryId, items: [created, ...existing] }),
    "utf8"
  );
  return created;
}
async function syncEntryTarget(vaultRoot, entryId, target, confirmBackup = false, scope = "project", strategy = "copy") {
  const config = await readConfig(vaultRoot);
  const kind = classifyEntryKind(entryId);
  const sourceAbs = await resolveContainedPath(vaultRoot, entryId);
  const resolved = resolveTargetDestination(entryId, kind, target, config, scope);
  const destAbs = expandHomePath(resolved.destinationPath, vaultRoot);
  const allowedRoots = [
    vaultRoot,
    os.homedir(),
    ...config.active_project_dir ? [path2.resolve(config.active_project_dir)] : []
  ];
  const destNorm = process.platform === "win32" ? destAbs.toLowerCase() : destAbs;
  const insideAllowed = allowedRoots.some((root) => {
    const r = process.platform === "win32" ? path2.resolve(root).toLowerCase() : path2.resolve(root);
    return destNorm.startsWith(r.endsWith(path2.sep) ? r : r + path2.sep);
  });
  if (!insideAllowed) {
    throw new Error(`Destination outside allowed project or home directories: ${destAbs}`);
  }
  await fs2.mkdir(path2.dirname(destAbs), { recursive: true });
  const sourceContent = await fs2.readFile(sourceAbs, "utf8");
  try {
    const lst = await fs2.lstat(destAbs);
    if (lst.isSymbolicLink()) {
      await fs2.unlink(destAbs);
    } else {
      const existingContent = await fs2.readFile(destAbs, "utf8");
      if (existingContent !== sourceContent) {
        if (!confirmBackup) {
          throw new Error(
            `Refused to overwrite differing file at ${resolved.destinationPath} without confirmBackup=true`
          );
        }
        const backupPath = `${destAbs}.quire-backup-${Date.now()}`;
        await fs2.rename(destAbs, backupPath);
      } else if (strategy === "symlink") {
        await fs2.unlink(destAbs);
      }
    }
  } catch (err) {
    const code = err?.code;
    if (code !== "ENOENT") throw err;
  }
  if (strategy === "copy") {
    await fs2.writeFile(destAbs, sourceContent, "utf8");
  } else {
    try {
      await fs2.symlink(sourceAbs, destAbs, "file");
    } catch {
      await fs2.writeFile(destAbs, sourceContent, "utf8");
    }
  }
  const statuses = await inspectEntryTargets(vaultRoot, entryId, kind, config, scope);
  return statuses.find((s) => s.target === target);
}
async function unlinkEntryTarget(vaultRoot, entryId, target, scope = "project") {
  const config = await readConfig(vaultRoot);
  const kind = classifyEntryKind(entryId);
  const resolved = resolveTargetDestination(entryId, kind, target, config, scope);
  const destAbs = expandHomePath(resolved.destinationPath, vaultRoot);
  try {
    const lst = await fs2.lstat(destAbs);
    if (!lst.isSymbolicLink()) {
      throw new Error(
        `Refused to delete regular file at ${resolved.destinationPath}; only symlinks can be unlinked automatically.`
      );
    }
    await fs2.unlink(destAbs);
  } catch (err) {
    const code = err?.code;
    if (code !== "ENOENT") throw err;
  }
  const statuses = await inspectEntryTargets(vaultRoot, entryId, kind, config, scope);
  return statuses.find((s) => s.target === target);
}
var MAX_SCAN_FILE_BYTES = 120 * 1024;
async function collectMarkdownInSubdir(rootDir, subDir, maxDepth = 3) {
  const start = path2.join(rootDir, ...subDir.split("/"));
  const out = [];
  async function walk(curr, depth) {
    let items;
    try {
      items = await fs2.readdir(curr, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of items) {
      if (ent.name === "node_modules" || ent.name === ".git" || ent.name === "dist") continue;
      const full = path2.join(curr, ent.name);
      if (ent.isDirectory()) {
        if (depth < maxDepth) await walk(full, depth + 1);
      } else if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
        out.push(path2.relative(rootDir, full).replace(/\\/g, "/"));
      }
    }
  }
  await walk(start, 0);
  return out;
}
function classifyProjectFile(relPath) {
  const lower = relPath.toLowerCase();
  if (lower.startsWith(".claude/skills/")) return { kind: "skill", tool: "claude" };
  if (lower.startsWith(".agents/skills/")) return { kind: "skill", tool: "codex" };
  if (lower.startsWith(".agent/skills/")) return { kind: "skill", tool: "agy" };
  if (lower.startsWith(".cursor/skills/")) return { kind: "skill", tool: "cursor" };
  if (lower.startsWith(".claude/commands/")) return { kind: "prompt", tool: "claude" };
  if (lower.startsWith(".agents/prompts/")) return { kind: "prompt", tool: "codex" };
  if (lower.startsWith(".agent/workflows/")) return { kind: "prompt", tool: "agy" };
  if (lower.startsWith(".cursor/prompts/")) return { kind: "prompt", tool: "cursor" };
  if (lower.startsWith(".cursor/rules/") || lower.endsWith(".mdc")) {
    return { kind: "rule", tool: "cursor" };
  }
  if (lower.startsWith(".claude/rules/") || lower === "claude.md") {
    return { kind: "rule", tool: "claude" };
  }
  if (lower === "agents.md") return { kind: "rule", tool: "codex" };
  if (lower.startsWith(".agent/rules/") || lower === "gemini.md") {
    return { kind: "rule", tool: "agy" };
  }
  return { kind: "doc", tool: "shared" };
}
async function scanProjectDirectory(vaultRoot, projectDirOverride) {
  const config = await readConfig(vaultRoot);
  const rawDir = (projectDirOverride?.trim() || config.active_project_dir || process.cwd()).trim();
  if (!rawDir || rawDir.includes("\0") || rawDir.includes("..")) {
    throw new Error("Invalid project directory path");
  }
  const realRoot = await fs2.realpath(path2.resolve(rawDir));
  const stat = await fs2.stat(realRoot);
  if (!stat.isDirectory()) {
    throw new Error(`Not a directory: ${realRoot}`);
  }
  const agentDirs = [
    ".claude/skills",
    ".claude/commands",
    ".claude/rules",
    ".agents/skills",
    ".agents/prompts",
    ".agent/skills",
    ".agent/rules",
    ".agent/workflows",
    ".cursor/skills",
    ".cursor/rules",
    ".cursor/prompts"
  ];
  const nestedLists = await Promise.all(
    agentDirs.map((sub) => collectMarkdownInSubdir(realRoot, sub, 3))
  );
  const rootFiles = [];
  try {
    const topItems = await fs2.readdir(realRoot, { withFileTypes: true });
    for (const ent of topItems) {
      if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
        rootFiles.push(ent.name);
      }
    }
  } catch {
  }
  const relSet = /* @__PURE__ */ new Set([...nestedLists.flat(), ...rootFiles]);
  const orderedRels = [...relSet].filter((rel) => {
    const lower = rel.toLowerCase();
    if (lower.includes("/skills/")) {
      const parts = rel.split("/");
      return parts.length <= 4 && (lower.endsWith("/skill.md") || parts.length === 3);
    }
    return true;
  }).sort((a, b) => a.localeCompare(b));
  const vaultRefs = await listVaultEntryRefs(vaultRoot);
  const vaultTitleSet = new Set(vaultRefs.map((v) => v.title.toLowerCase()));
  const files = [];
  for (const relPath of orderedRels) {
    try {
      const abs = await resolveContainedPath(realRoot, relPath);
      const st = await fs2.stat(abs);
      if (st.size > MAX_SCAN_FILE_BYTES) continue;
      const content = await fs2.readFile(abs, "utf8");
      const { kind, tool } = classifyProjectFile(relPath);
      const parsed = parseFrontmatter(content);
      const fmName = getFrontmatterString(parsed.data, "name");
      const fmDesc = getFrontmatterString(parsed.data, "description");
      const tokens = analyzeEntryTokens(content);
      let title;
      if (kind === "skill") {
        const parts = relPath.split("/");
        title = fmName || (parts.length >= 2 ? parts[parts.length - 2] : relPath);
      } else {
        title = relPath.split("/").pop() ?? relPath;
      }
      files.push({
        relPath,
        title,
        kind,
        tool,
        description: fmDesc,
        tokensTotal: tokens.total,
        updatedAt: st.mtime.toISOString(),
        inVault: vaultTitleSet.has(title.toLowerCase()),
        content
      });
    } catch {
    }
  }
  const kindOrder = {
    skill: 0,
    rule: 1,
    prompt: 2,
    doc: 3
  };
  files.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.title.localeCompare(b.title));
  const displayDir = realRoot.replace(/\\/g, "/");
  return {
    projectDir: displayDir,
    projectName: displayDir.split("/").filter(Boolean).pop() ?? "project",
    scannedAt: (/* @__PURE__ */ new Date()).toISOString(),
    counts: {
      total: files.length,
      skills: files.filter((f) => f.kind === "skill").length,
      rules: files.filter((f) => f.kind === "rule").length,
      prompts: files.filter((f) => f.kind === "prompt").length,
      docs: files.filter((f) => f.kind === "doc").length
    },
    files
  };
}
async function runLocalAudit(vaultRoot) {
  const [config, entries] = await Promise.all([
    readConfig(vaultRoot),
    listVaultEntries(vaultRoot)
  ]);
  const inputs = await Promise.all(
    entries.map(async (e) => {
      const abs = await resolveContainedPath(vaultRoot, e.id);
      const content = await fs2.readFile(abs, "utf8");
      return {
        id: e.id,
        title: e.title,
        kind: e.kind,
        content,
        agentOwner: e.agentOwner,
        targetStates: e.targetStates
      };
    })
  );
  return runVaultAudit(inputs, config.budgets);
}
async function getEnrichedRevisions(vaultRoot, entryId) {
  const [revs, sidecar, evidence] = await Promise.all([
    getFileRevisions(vaultRoot, entryId),
    readEntrySidecar(vaultRoot, entryId),
    listEntryEvidence(vaultRoot, entryId)
  ]);
  return revs.map((rev) => ({
    ...rev,
    noteAgents: [
      ...new Set(sidecar.notes.filter((n) => n.sha === rev.sha).map((n) => n.agent))
    ],
    evidenceIds: evidence.filter((ev) => ev.before_sha === rev.sha || ev.after_sha === rev.sha).map((ev) => ev.id)
  }));
}

// src/core/variables.ts
var VARIABLE_REGEX = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
function findVariableSpans(content) {
  const spans = [];
  const regex = new RegExp(VARIABLE_REGEX.source, "g");
  let match;
  while ((match = regex.exec(content)) !== null) {
    spans.push({
      name: match[1],
      from: match.index,
      to: match.index + match[0].length,
      raw: match[0]
    });
  }
  return spans;
}
function extractVariables(content) {
  const seen = /* @__PURE__ */ new Set();
  const ordered = [];
  for (const span of findVariableSpans(content)) {
    if (!seen.has(span.name)) {
      seen.add(span.name);
      ordered.push(span.name);
    }
  }
  return ordered;
}
function renderVariables(content, values) {
  const variables = extractVariables(content);
  const filledSet = /* @__PURE__ */ new Set();
  const missingSet = /* @__PURE__ */ new Set();
  for (const name of variables) {
    const val = values[name];
    if (val !== void 0 && val.length > 0) {
      filledSet.add(name);
    } else {
      missingSet.add(name);
    }
  }
  const rendered = content.replace(VARIABLE_REGEX, (fullMatch, name) => {
    const val = values[name];
    if (val !== void 0 && val.length > 0) {
      return val;
    }
    return fullMatch;
  });
  return {
    rendered,
    variables,
    filledVariables: variables.filter((v) => filledSet.has(v)),
    missingVariables: variables.filter((v) => missingSet.has(v))
  };
}

// src/core/recipes.ts
function formatReceiptSha(sha, dirty) {
  const short = sha.slice(0, 7);
  return dirty ? `dirty:${short}` : short;
}
function composeContextStack(params) {
  const { agent, dispatchMode, promptDoc, skillDocs, ruleDocs, variables } = params;
  const parsedPrompt = parseFrontmatter(promptDoc.content);
  const promptRender = renderVariables(parsedPrompt.body.trim(), variables);
  const promptTokens = estimateTokens(promptRender.rendered);
  const sections = [];
  const components = [
    {
      id: promptDoc.id,
      title: promptDoc.title,
      role: "prompt",
      sha: formatReceiptSha(promptDoc.sha, promptDoc.dirty),
      tokens: promptTokens,
      includedAs: "inline"
    }
  ];
  let skillsTokens = 0;
  let rulesTokens = 0;
  if (dispatchMode === "reference") {
    const headerLines = [];
    if (skillDocs.length > 0) {
      headerLines.push("Active Skills (reference):");
      for (const skill of skillDocs) {
        const parsed = parseFrontmatter(skill.content);
        const name = getFrontmatterString(parsed.data, "name") ?? skill.title;
        const line = `- Use skill \`${name}\` (${skill.id} @ ${formatReceiptSha(skill.sha, skill.dirty)})`;
        headerLines.push(line);
        const tok = estimateTokens(line);
        skillsTokens += tok;
        components.push({
          id: skill.id,
          title: skill.title,
          role: "skill",
          sha: formatReceiptSha(skill.sha, skill.dirty),
          tokens: tok,
          includedAs: "reference"
        });
      }
    }
    if (ruleDocs.length > 0) {
      if (headerLines.length > 0) headerLines.push("");
      headerLines.push(`Standing Rules (${agent}):`);
      for (const rule of ruleDocs) {
        const line = `- Follow \`${rule.id}\` (@ ${formatReceiptSha(rule.sha, rule.dirty)})`;
        headerLines.push(line);
        const tok = estimateTokens(line);
        rulesTokens += tok;
        components.push({
          id: rule.id,
          title: rule.title,
          role: "rule",
          sha: formatReceiptSha(rule.sha, rule.dirty),
          tokens: tok,
          includedAs: "reference"
        });
      }
    }
    if (headerLines.length > 0) {
      sections.push(headerLines.join("\n"));
    }
    sections.push(promptRender.rendered);
  } else {
    for (const rule of ruleDocs) {
      const parsed = parseFrontmatter(rule.content);
      const body = parsed.body.trim();
      const block = `<!-- Rule: ${rule.id} @ ${formatReceiptSha(rule.sha, rule.dirty)} -->
${body}`;
      sections.push(block);
      const tok = estimateTokens(block);
      rulesTokens += tok;
      components.push({
        id: rule.id,
        title: rule.title,
        role: "rule",
        sha: formatReceiptSha(rule.sha, rule.dirty),
        tokens: tok,
        includedAs: "inline"
      });
    }
    for (const skill of skillDocs) {
      const parsed = parseFrontmatter(skill.content);
      const name = getFrontmatterString(parsed.data, "name") ?? skill.title;
      const skillBodyRender = renderVariables(parsed.body.trim(), variables);
      const block = `<skill name="${name}" source="${skill.id}" rev="${formatReceiptSha(skill.sha, skill.dirty)}">
${skillBodyRender.rendered}
</skill>`;
      sections.push(block);
      const tok = estimateTokens(block);
      skillsTokens += tok;
      components.push({
        id: skill.id,
        title: skill.title,
        role: "skill",
        sha: formatReceiptSha(skill.sha, skill.dirty),
        tokens: tok,
        includedAs: "inline"
      });
    }
    sections.push(promptRender.rendered);
  }
  const renderedText = sections.join("\n\n");
  const combinedTokens = estimateTokens(renderedText);
  const allVars = new Set(promptRender.variables);
  const allMissing = new Set(promptRender.missingVariables);
  if (dispatchMode === "inline") {
    for (const skill of skillDocs) {
      const parsed = parseFrontmatter(skill.content);
      const res = renderVariables(parsed.body, variables);
      for (const v of res.variables) allVars.add(v);
      for (const m of res.missingVariables) allMissing.add(m);
    }
  }
  return {
    agent,
    dispatchMode,
    renderedText,
    components,
    promptTokens,
    skillsTokens,
    rulesTokens,
    combinedTokens,
    variables: [...allVars],
    missingVariables: [...allMissing]
  };
}
function getRecipeRuleIds(recipe, agent) {
  return recipe.rules[agent] ?? [];
}

// src/server/mcp-core.ts
var SERVER_INFO = {
  name: "quire",
  version: "1.0.0"
};
var PROTOCOL_VERSION = "2024-11-05";
var SERVER_INSTRUCTIONS = "Quire is the user's local-first Markdown library for AI skills (SKILL.md), standing rules (CLAUDE.md, AGENTS.md, agy rules, Cursor .mdc), prompts, composed stacks, before/after proofs, pinned notes, saved variable cases, and SHA-pinned run receipts. Use these tools to read AND update anything inside Quire directly \u2014 creating or editing skills/rules/prompts, saving Git snapshots, attaching before/after proof, pinning commit notes, saving variable test cases, composing stacks, logging receipts, syncing files into project/global agent folders, and running deterministic health audits.";
var MCP_TOOLS = [
  {
    name: "list_library",
    description: "List all plain-file skills, standing rules, prompts, and composed stacks in the user's Quire vault.",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["all", "skill", "rule", "prompt", "stack"],
          description: "Optional filter by entry type."
        }
      }
    }
  },
  {
    name: "get_entry",
    description: "Read a Quire skill, rule, or prompt by short name (e.g. 'strict-json-review' or 'CLAUDE.md') or vault path, including head SHA, variables, and counts.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the skill, rule, or prompt."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "list_revisions",
    description: "List Git revision history for a Quire entry (with pinned note agents and proof IDs), or fetch historical content at a specific commit SHA.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the entry."
        },
        sha: {
          type: "string",
          description: "Optional commit SHA to read the full historical Markdown content at that revision."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "create_entry",
    description: "Create a new pure Markdown skill (skills/<slug>/SKILL.md), standing rule (rules/<agent>/<slug>.md|.mdc), or prompt (prompts/<slug>.md) in Quire.",
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["skill", "rule", "prompt"],
          description: "Type of vault entry to create."
        },
        slug: {
          type: "string",
          description: "Short kebab-case name (e.g. 'nextjs-route-guard' or 'sql-review')."
        },
        content: {
          type: "string",
          description: "Full pure Markdown content (with YAML frontmatter for SKILL.md / .mdc)."
        },
        agent_owner: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Required when kind is 'rule' \u2014 which agent owns this standing rule file."
        },
        snapshot_message: {
          type: "string",
          description: "Optional Git snapshot commit message to commit the new file immediately."
        }
      },
      required: ["kind", "slug"]
    }
  },
  {
    name: "update_entry",
    description: "Edit an existing Quire skill, rule, or prompt on disk. Pass full 'content' to replace the file, OR pass 'find' + 'replace' for a surgical text edit. Optionally commits a forward Git snapshot.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the entry to edit."
        },
        content: {
          type: "string",
          description: "Full replacement Markdown content (mutually exclusive with find/replace)."
        },
        find: {
          type: "string",
          description: "Exact substring to replace (use with 'replace')."
        },
        replace: {
          type: "string",
          description: "Replacement text for 'find'."
        },
        replace_all: {
          type: "boolean",
          description: "Replace every occurrence of 'find' (default false: requires unique match)."
        },
        snapshot_message: {
          type: "string",
          description: "Optional Git commit message to save a forward snapshot right after editing."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "save_snapshot",
    description: "Save a safe forward Git snapshot commit (never rewrites history) for an entry in Quire.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Short name, slug, or relative path of the entry."
        },
        message: {
          type: "string",
          description: "Short one-line snapshot note (e.g. 'Tighten JSON null-fallback trigger')."
        }
      },
      required: ["query", "message"]
    }
  },
  {
    name: "add_proof",
    description: "Attach a Before/After Evidence proof pair to an entry in .quire/evidence/ so the Quire Revision Scrubber displays side-by-side proof that an edit improved agent output.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path this proof belongs to."
        },
        title: {
          type: "string",
          description: "Short proof headline (e.g. 'Stopped coercing missing fields to null')."
        },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Which AI agent produced this before/after result."
        },
        before_content: {
          type: "string",
          description: "Output, diff, or terminal snippet before the edit."
        },
        after_content: {
          type: "string",
          description: "Output, diff, or terminal snippet after the edit."
        },
        caption: {
          type: "string",
          description: "Concise explanation of what changed and why it worked."
        },
        before_sha: {
          type: "string",
          description: "Optional commit SHA before the edit (defaults to previous revision or 'before')."
        },
        after_sha: {
          type: "string",
          description: "Optional commit SHA after the edit (defaults to current HEAD SHA)."
        },
        before_label: {
          type: "string",
          description: "Optional label for the before pane (e.g. 'Before \xB7 v1')."
        },
        after_label: {
          type: "string",
          description: "Optional label for the after pane (e.g. 'After \xB7 v2')."
        },
        kind: {
          type: "string",
          enum: ["text", "diff"],
          description: "Format for both panes (default 'text')."
        }
      },
      required: ["query", "title", "agent", "before_content", "after_content", "caption"]
    }
  },
  {
    name: "list_proof",
    description: "List all Before/After Evidence proof items attached to a Quire entry.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "add_note",
    description: "Pin an agent-colored note onto a revision of a Quire entry (stored in .quire/notes/).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path."
        },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"]
        },
        text: {
          type: "string",
          description: "Short observation or reminder pinned to this commit."
        },
        outcome: {
          type: "string",
          enum: ["pass", "warning", "regression"],
          description: "Result signal for this note (default 'pass')."
        },
        sha: {
          type: "string",
          description: "Optional commit SHA to pin to (defaults to current head SHA)."
        }
      },
      required: ["query", "agent", "text"]
    }
  },
  {
    name: "save_test_case",
    description: "Save or update a named {{variable}} test case preset in .quire/cases/ for an entry.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path containing {{variables}}."
        },
        name: {
          type: "string",
          description: "Preset name (e.g. 'Null fallback regression')."
        },
        values: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Map of variable name -> filled string value."
        }
      },
      required: ["query", "name", "values"]
    }
  },
  {
    name: "get_sidecar",
    description: "Read an entry's pinned commit notes (.quire/notes/) and saved {{variable}} test cases (.quire/cases/).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or path."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "get_stack",
    description: "Render a complete Quire context stack (prompt + attached skills + active rules for the target agent) with variables filled in.",
    inputSchema: {
      type: "object",
      properties: {
        stack: {
          type: "string",
          description: "Stack/recipe id or title (e.g. 'pr-review-strict')."
        },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Target AI agent (defaults to stack default_agent)."
        },
        mode: {
          type: "string",
          enum: ["reference", "inline"],
          description: "Use 'inline' to embed full skill and rule bodies directly."
        },
        variables: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Optional key-value map for {{variable}} placeholders."
        }
      },
      required: ["stack"]
    }
  },
  {
    name: "save_stack",
    description: "Create or update a composed Quire Stack/Recipe in .quire/recipes/<id>.yaml combining a base prompt, attached skills, and per-agent standing rules.",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Kebab-case stack id (e.g. 'nextjs-pr-review')."
        },
        title: {
          type: "string",
          description: "Human-readable stack title."
        },
        description: {
          type: "string",
          description: "Optional short description of when to use this stack."
        },
        default_agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor"],
          description: "Default target agent (default 'claude')."
        },
        prompt: {
          type: "string",
          description: "Base prompt short name or vault path."
        },
        skills: {
          type: "array",
          items: { type: "string" },
          description: "List of skill short names or vault paths to attach."
        },
        rules: {
          type: "object",
          properties: {
            claude: { type: "array", items: { type: "string" } },
            codex: { type: "array", items: { type: "string" } },
            agy: { type: "array", items: { type: "string" } },
            cursor: { type: "array", items: { type: "string" } }
          },
          description: "Optional per-agent rule file names or vault paths."
        },
        dispatch_mode: {
          type: "string",
          enum: ["reference", "inline"],
          description: "Default dispatch mode (default 'inline')."
        }
      },
      required: ["id", "title", "prompt"]
    }
  },
  {
    name: "log_receipt",
    description: "Save an immutable SHA-pinned usage receipt in .quire/receipts/ recording whether a stack or skill worked, was mixed, or broke.",
    inputSchema: {
      type: "object",
      properties: {
        stack: { type: "string", description: "Optional recipe/stack id." },
        entry: { type: "string", description: "Prompt or skill name/id used." },
        agent: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor", "local"]
        },
        model_label: { type: "string" },
        outcome: {
          type: "string",
          enum: ["pass", "warning", "regression"]
        },
        note: { type: "string" }
      },
      required: ["agent", "outcome", "note"]
    }
  },
  {
    name: "list_receipts",
    description: "List recent SHA-pinned Usage Receipts from .quire/receipts/ to see what worked or regressed.",
    inputSchema: {
      type: "object",
      properties: {
        stack: { type: "string", description: "Optional stack/recipe id filter." },
        entry: { type: "string", description: "Optional entry name or path filter." },
        limit: { type: "number", description: "Max receipts to return (default 20)." }
      }
    }
  },
  {
    name: "sync_target",
    description: "Inspect, sync (copy or symlink), or unlink a Quire skill, rule, or prompt into Claude Code, Codex, Antigravity (agy), or Cursor (project folder or global scope).",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Entry name or vault path to inspect or sync."
        },
        action: {
          type: "string",
          enum: ["sync", "inspect", "unlink"],
          description: "Action to perform (default 'sync')."
        },
        target: {
          type: "string",
          enum: ["claude", "codex", "agy", "cursor", "all"],
          description: "Target agent tool (or 'all' to apply across all 4 tools)."
        },
        scope: {
          type: "string",
          enum: ["project", "global"],
          description: "Save inside the active project folder (default) or global agent home dir."
        },
        strategy: {
          type: "string",
          enum: ["copy", "symlink"],
          description: "Write a clean portable copy (default) or create a symlink."
        },
        project_dir: {
          type: "string",
          description: "Optional project folder path to set as Quire's active project folder before syncing."
        },
        confirm_backup: {
          type: "boolean",
          description: "Set true to back up and replace an existing differing file at the destination."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "scan_project",
    description: "Scan a project directory to see every installed AI skill (SKILL.md), standing rule (CLAUDE.md, AGENTS.md, GEMINI.md, .cursor/rules/*.mdc), reusable prompt, and root Markdown file.",
    inputSchema: {
      type: "object",
      properties: {
        project_dir: {
          type: "string",
          description: "Optional project directory path (defaults to Quire's active project folder)."
        },
        include_content: {
          type: "boolean",
          description: "Include full file contents in the response (default false: returns metadata + paths)."
        }
      }
    }
  },
  {
    name: "run_health_audit",
    description: "Run Quire's deterministic audit: always-on token weight per agent, overlapping skill trigger descriptions, and missing cross-agent rules.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];
function okText(text) {
  return {
    content: [{ type: "text", text }]
  };
}
function errText(text) {
  return {
    isError: true,
    content: [{ type: "text", text }]
  };
}
function findEntryMatch(entries, query) {
  const q = query.trim().toLowerCase().replace(/\\/g, "/");
  if (!q) return void 0;
  return entries.find(
    (e) => e.id.toLowerCase() === q || e.title.toLowerCase() === q || e.title.replace(/\.(md|mdc)$/i, "").toLowerCase() === q
  ) ?? entries.find(
    (e) => e.title.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)
  );
}
async function handleMcpRequest(vaultRoot, req) {
  if (req.id === void 0) {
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
              resources: {}
            },
            serverInfo: SERVER_INFO,
            instructions: SERVER_INSTRUCTIONS
          }
        };
      }
      case "ping": {
        return { jsonrpc: "2.0", id, result: {} };
      }
      case "tools/list": {
        return {
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS }
        };
      }
      case "prompts/list": {
        const [recipes, entries] = await Promise.all([
          listVaultRecipes(vaultRoot),
          listVaultEntryRefs(vaultRoot)
        ]);
        const prompts = [
          ...recipes.map((r) => ({
            name: r.id,
            description: r.description ?? `Quire Stack: ${r.title}`,
            arguments: [
              {
                name: "agent",
                description: "Target agent (claude, codex, agy, cursor)",
                required: false
              }
            ]
          })),
          ...entries.filter((e) => e.kind === "skill" || e.kind === "prompt").map((e) => ({
            name: e.title.replace(/\.md$/i, ""),
            description: e.description ?? `Quire ${e.kind}: ${e.id}`,
            arguments: []
          }))
        ];
        return { jsonrpc: "2.0", id, result: { prompts } };
      }
      case "prompts/get": {
        const name = String(params.name ?? "").trim();
        const promptArgs = params.arguments ?? {};
        if (!name) {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: "Missing prompt name" }
          };
        }
        const recipes = await listVaultRecipes(vaultRoot);
        const matchedRecipe = recipes.find(
          (r) => r.id.toLowerCase() === name.toLowerCase()
        );
        if (matchedRecipe) {
          const agent = promptArgs.agent || matchedRecipe.default_agent;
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
                  content: { type: "text", text: rendered.renderedText }
                }
              ]
            }
          };
        }
        const entries = await listVaultEntryRefs(vaultRoot);
        const match = findEntryMatch(entries, name);
        if (!match) {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: `Prompt or skill not found: ${name}` }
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
                content: { type: "text", text: doc.content }
              }
            ]
          }
        };
      }
      case "resources/list": {
        const [entries, recipes] = await Promise.all([
          listVaultEntryRefs(vaultRoot),
          listVaultRecipes(vaultRoot)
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
                mimeType: "text/markdown"
              })),
              ...recipes.map((r) => ({
                uri: `quire://stack/${r.id}`,
                name: r.title,
                description: r.description ?? `Composed stack (${r.skills.length} skills)`,
                mimeType: "text/markdown"
              }))
            ]
          }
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
                  text: doc.content
                }
              ]
            }
          };
        }
        if (uri.startsWith("quire://stack/")) {
          const stackId = uri.slice("quire://stack/".length);
          const rendered = await renderRecipeForMcp(vaultRoot, stackId, void 0, "inline", {});
          return {
            jsonrpc: "2.0",
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: "text/markdown",
                  text: rendered.renderedText
                }
              ]
            }
          };
        }
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unsupported resource URI: ${uri}` }
        };
      }
      case "tools/call": {
        const toolName = String(params.name ?? "");
        const args = params.arguments ?? {};
        if (toolName === "list_library") {
          const kind = String(args.kind ?? "all");
          const [entries, recipes] = await Promise.all([
            listVaultEntries(vaultRoot),
            listVaultRecipes(vaultRoot)
          ]);
          const lines = [];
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
          const filtered = kind === "all" ? entries : kind === "stack" ? [] : entries.filter((e) => e.kind === kind);
          if (filtered.length > 0) {
            lines.push("## Files");
            for (const e of filtered) {
              const status = `${formatReceiptSha(e.headSha, e.dirty)}, ${e.tokensTotal} tok, ${e.evidenceCount} proofs, ${e.noteCount} notes`;
              lines.push(
                `- [${e.kind}] ${e.title} (${e.id} | ${status})${e.description ? `: ${e.description}` : ""}`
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
            listEntryEvidence(vaultRoot, match.id)
          ]);
          const vars = extractVariables(doc.content);
          const metaHeader = [
            `<!-- Quire ${match.kind}: ${match.id} @ ${formatReceiptSha(doc.headSha, doc.dirty)}`,
            `tokens: ${match.tokensTotal} (desc ${match.tokensDescription}, body ${match.tokensBody})`,
            `revisions: ${revs.length} | notes: ${sidecar.notes.length} | proofs: ${proofs.length}`,
            vars.length > 0 ? `variables: ${vars.map((v) => `{{${v}}}`).join(", ")}` : `variables: none`,
            `-->`
          ].join(" | ");
          return {
            jsonrpc: "2.0",
            id,
            result: okText(`${metaHeader}

${doc.content}`)
          };
        }
        if (toolName === "list_revisions") {
          const query = String(args.query ?? "").trim();
          const sha = args.sha ? String(args.sha).trim() : void 0;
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
              result: okText(`<!-- ${match.id} @ ${sha} -->

${historical}`)
            };
          }
          const revs = await getEnrichedRevisions(vaultRoot, match.id);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ entryId: match.id, revisions: revs }, null, 2))
          };
        }
        if (toolName === "create_entry") {
          const kind = String(args.kind ?? "");
          const slug = String(args.slug ?? "").trim();
          const content = typeof args.content === "string" ? args.content : void 0;
          const agentOwner = args.agent_owner;
          const snapshotMsg = typeof args.snapshot_message === "string" ? args.snapshot_message.trim() : "";
          if (!["skill", "rule", "prompt"].includes(kind) || !slug) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "create_entry requires kind ('skill'|'rule'|'prompt') and slug." }
            };
          }
          const created = await createVaultEntry(vaultRoot, {
            kind,
            slug,
            agentOwner,
            content
          });
          let snapSha;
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
                  snapshotSha: snapSha ?? null
                },
                null,
                2
              )
            )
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
          let nextContent;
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
                result: errText(`Could not find exact text in ${match.id}. Read the entry first with get_entry.`)
              };
            }
            const replaceAll = Boolean(args.replace_all);
            if (!replaceAll && occurrences > 1) {
              return {
                jsonrpc: "2.0",
                id,
                result: errText(
                  `Found ${occurrences} occurrences in ${match.id}. Provide more context in 'find' or set replace_all: true.`
                )
              };
            }
            nextContent = replaceAll ? doc.content.split(findStr).join(args.replace) : doc.content.replace(findStr, args.replace);
          } else {
            return {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32602,
                message: "update_entry requires either 'content' or both 'find' and 'replace'."
              }
            };
          }
          const updated = await writeVaultEntry(vaultRoot, match.id, nextContent, doc.mtimeMs);
          const snapshotMsg = typeof args.snapshot_message === "string" ? args.snapshot_message.trim() : "";
          let snapSha;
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
                  snapshotSha: snapSha ?? null
                },
                null,
                2
              )
            )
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
                  message: rev.message
                },
                null,
                2
              )
            )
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
          const afterSha = typeof args.after_sha === "string" && args.after_sha.trim() ? args.after_sha.trim() : revs[0]?.sha ?? "HEAD";
          const beforeSha = typeof args.before_sha === "string" && args.before_sha.trim() ? args.before_sha.trim() : revs[1]?.sha ?? revs[0]?.sha ?? "before";
          const kind = args.kind === "diff" ? "diff" : "text";
          const created = await appendEntryEvidence(vaultRoot, {
            entryId: match.id,
            title: String(args.title ?? "").trim(),
            agent: args.agent ?? "claude",
            before_sha: beforeSha,
            before_label: typeof args.before_label === "string" ? args.before_label : `Before (${beforeSha.slice(0, 7)})`,
            before_content: String(args.before_content ?? ""),
            before_kind: kind,
            after_sha: afterSha,
            after_label: typeof args.after_label === "string" ? args.after_label : `After (${afterSha.slice(0, 7)})`,
            after_content: String(args.after_content ?? ""),
            after_kind: kind,
            caption: String(args.caption ?? "").trim()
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
                  after_sha: created.after_sha
                },
                null,
                2
              )
            )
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
            result: okText(JSON.stringify({ entryId: match.id, items }, null, 2))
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
            readVaultEntry(vaultRoot, match.id)
          ]);
          const noteId = `note-${Date.now().toString(36)}`;
          const sha = typeof args.sha === "string" && args.sha.trim() ? args.sha.trim() : doc.headSha;
          const outcome = args.outcome === "warning" || args.outcome === "regression" ? args.outcome : "pass";
          const newNote = {
            id: noteId,
            sha,
            agent: args.agent ?? "claude",
            outcome,
            text: String(args.text ?? "").trim(),
            createdAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          await writeEntrySidecar(vaultRoot, match.id, {
            ...sidecar,
            notes: [newNote, ...sidecar.notes]
          });
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify(
                {
                  pinned: true,
                  entryId: match.id,
                  note: newNote
                },
                null,
                2
              )
            )
          };
        }
        if (toolName === "save_test_case") {
          const query = String(args.query ?? "").trim();
          const name = String(args.name ?? "").trim();
          const rawValues = args.values ?? {};
          const values = {};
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
          const now = (/* @__PURE__ */ new Date()).toISOString();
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
              updatedAt: now
            };
            nextCases.unshift(savedCase);
          }
          await writeEntrySidecar(vaultRoot, match.id, { ...sidecar, cases: nextCases });
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              JSON.stringify({ saved: true, entryId: match.id, testCase: savedCase }, null, 2)
            )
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
            result: okText(JSON.stringify(sidecar, null, 2))
          };
        }
        if (toolName === "get_stack") {
          const stackQuery = String(args.stack ?? "").trim();
          const agent = args.agent;
          const mode = args.mode ?? "inline";
          const variables = args.variables ?? {};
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
              `${rendered.renderedText}

<!-- Quire Stack: ${rendered.recipeId} | ${rendered.combinedTokens} est. tok | agent: ${rendered.agent} -->`
            )
          };
        }
        if (toolName === "save_stack") {
          const stackId = String(args.id ?? "").trim().toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
          const title = String(args.title ?? "").trim();
          const promptQuery = String(args.prompt ?? "").trim();
          if (!stackId || !title || !promptQuery) {
            return {
              jsonrpc: "2.0",
              id,
              error: { code: -32602, message: "save_stack requires id, title, and prompt." }
            };
          }
          const entries = await listVaultEntryRefs(vaultRoot);
          const resolveId = (q) => findEntryMatch(entries, q)?.id ?? q;
          const promptId = resolveId(promptQuery);
          const skills = Array.isArray(args.skills) ? args.skills.map((s) => resolveId(String(s))) : [];
          const rawRules = args.rules ?? {};
          const rules = {
            claude: (rawRules.claude ?? []).map((r) => resolveId(String(r))),
            codex: (rawRules.codex ?? []).map((r) => resolveId(String(r))),
            agy: (rawRules.agy ?? []).map((r) => resolveId(String(r))),
            cursor: (rawRules.cursor ?? []).map((r) => resolveId(String(r)))
          };
          const saved = await saveVaultRecipe(vaultRoot, {
            id: stackId,
            title,
            description: typeof args.description === "string" ? args.description : void 0,
            default_agent: args.default_agent ?? "claude",
            prompt: promptId,
            skills,
            rules,
            dispatch_mode: args.dispatch_mode ?? "inline"
          });
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ saved: true, stack: saved }, null, 2))
          };
        }
        if (toolName === "log_receipt") {
          const agent = args.agent ?? "claude";
          const outcome = args.outcome ?? "pass";
          const note = String(args.note ?? "").trim() || "Logged via MCP.";
          const model_label = args.model_label ? String(args.model_label) : void 0;
          const stackId = args.stack ? String(args.stack) : void 0;
          const entryQuery = args.entry ? String(args.entry) : void 0;
          const [entries, recipes] = await Promise.all([
            listVaultEntries(vaultRoot),
            listVaultRecipes(vaultRoot)
          ]);
          const recipe = stackId ? recipes.find((r) => r.id.toLowerCase() === stackId.toLowerCase()) : void 0;
          const promptEntry = (recipe && entries.find((e) => e.id === recipe.prompt)) ?? (entryQuery ? findEntryMatch(entries, entryQuery) : void 0) ?? entries[0];
          const skillsUsed = recipe ? entries.filter((e) => recipe.skills.includes(e.id)).map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) })) : [];
          const rulesActive = recipe && agent !== "local" ? entries.filter((e) => getRecipeRuleIds(recipe, agent).includes(e.id)).map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) })) : [];
          const combinedTokens = (promptEntry?.tokensTotal ?? 0) + entries.filter(
            (e) => skillsUsed.some((s) => s.id === e.id) || rulesActive.some((r) => r.id === e.id)
          ).reduce((acc, e) => acc + e.tokensTotal, 0);
          const created = await appendVaultReceipt(vaultRoot, {
            recipe_id: recipe?.id,
            agent,
            model_label,
            prompt: {
              id: promptEntry?.id ?? "unknown",
              sha: promptEntry ? formatReceiptSha(promptEntry.headSha, promptEntry.dirty) : "HEAD"
            },
            skills_used: skillsUsed,
            rules_active: rulesActive,
            combined_tokens_est: combinedTokens,
            outcome,
            note
          });
          const totalCount = (await listVaultReceipts(vaultRoot)).length;
          return {
            jsonrpc: "2.0",
            id,
            result: okText(
              `Saved Quire receipt ${created.id} (${created.outcome} on ${created.agent}, ${created.combined_tokens_est} est. tok). Total receipts: ${totalCount}.`
            )
          };
        }
        if (toolName === "list_receipts") {
          const stack = args.stack ? String(args.stack).trim() : void 0;
          let entryId;
          if (args.entry) {
            const entries = await listVaultEntryRefs(vaultRoot);
            entryId = findEntryMatch(entries, String(args.entry))?.id ?? String(args.entry);
          }
          const limit = typeof args.limit === "number" && args.limit > 0 ? Math.min(args.limit, 100) : 20;
          const receipts = (await listVaultReceipts(vaultRoot, { recipeId: stack, entryId })).slice(0, limit);
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify({ count: receipts.length, receipts }, null, 2))
          };
        }
        if (toolName === "sync_target") {
          const query = String(args.query ?? "").trim();
          const action = String(args.action ?? "sync");
          const targetArg = String(args.target ?? "all");
          const scope = args.scope === "global" ? "global" : "project";
          const strategy = args.strategy === "symlink" ? "symlink" : "copy";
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
            const filtered = targetArg === "all" ? statuses : statuses.filter((s) => s.target === targetArg);
            return {
              jsonrpc: "2.0",
              id,
              result: okText(
                JSON.stringify(
                  {
                    entryId: match.id,
                    activeProjectDir: config.active_project_dir,
                    targets: filtered
                  },
                  null,
                  2
                )
              )
            };
          }
          const targetsToRun = targetArg === "all" ? ALL_AGENT_TARGETS : [targetArg];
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
                  results
                },
                null,
                2
              )
            )
          };
        }
        if (toolName === "scan_project") {
          const projectDir = typeof args.project_dir === "string" ? args.project_dir : void 0;
          const includeContent = Boolean(args.include_content);
          const scan = await scanProjectDirectory(vaultRoot, projectDir);
          const payload = {
            ...scan,
            files: scan.files.map(
              (f) => includeContent ? f : {
                relPath: f.relPath,
                title: f.title,
                kind: f.kind,
                tool: f.tool,
                description: f.description,
                tokensTotal: f.tokensTotal,
                inVault: f.inVault
              }
            )
          };
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify(payload, null, 2))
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
              cursor: audit.byAgent.cursor.totalAlwaysOnTokens
            },
            collisions: audit.collisions.map((c) => ({
              pair: `${c.skillATitle} <-> ${c.skillBTitle}`,
              similarity: c.similarity,
              sharedTerms: c.sharedTerms
            })),
            missingRuleSections: audit.ruleParity.filter((s) => s.status === "partial").map((s) => ({
              heading: s.heading,
              missingIn: s.missingIn
            }))
          };
          return {
            jsonrpc: "2.0",
            id,
            result: okText(JSON.stringify(summary, null, 2))
          };
        }
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` }
        };
      }
      default:
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${req.method}` }
        };
    }
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: -32e3,
        message: err instanceof Error ? err.message : "MCP server error"
      }
    };
  }
}
async function renderRecipeForMcp(vaultRoot, stackQuery, agentOverride, mode, variables) {
  const [recipes, entries] = await Promise.all([
    listVaultRecipes(vaultRoot),
    listVaultEntryRefs(vaultRoot)
  ]);
  const q = stackQuery.toLowerCase();
  const recipe = recipes.find((r) => r.id.toLowerCase() === q || r.title.toLowerCase() === q) ?? recipes.find((r) => r.id.toLowerCase().includes(q) || r.title.toLowerCase().includes(q));
  if (!recipe) {
    throw new Error(`No Quire stack matching "${stackQuery}"`);
  }
  const agent = agentOverride ?? recipe.default_agent;
  const promptEntry = entries.find((e) => e.id === recipe.prompt);
  if (!promptEntry) {
    throw new Error(`Stack prompt not found: ${recipe.prompt}`);
  }
  const readBundleDoc = async (id) => {
    const meta = entries.find((e) => e.id === id);
    const doc = await readVaultEntry(vaultRoot, id);
    return {
      id,
      title: meta?.title ?? id,
      content: doc.content,
      sha: doc.headSha,
      dirty: doc.dirty
    };
  };
  const promptDoc = await readBundleDoc(promptEntry.id);
  const skillDocs = await Promise.all(
    recipe.skills.filter((sid) => entries.some((e) => e.id === sid)).map(readBundleDoc)
  );
  const ruleDocs = await Promise.all(
    getRecipeRuleIds(recipe, agent).filter((rid) => entries.some((e) => e.id === rid)).map(readBundleDoc)
  );
  const composed = composeContextStack({
    agent,
    dispatchMode: mode,
    promptDoc,
    skillDocs,
    ruleDocs,
    variables
  });
  return {
    recipeId: recipe.id,
    agent,
    renderedText: composed.renderedText,
    combinedTokens: composed.combinedTokens
  };
}

// src/server/mcp-cli.ts
var explicitArg = process.argv[2];
if (explicitArg) {
  process.env.QUIRE_VAULT_PATH = path3.resolve(explicitArg);
}
var vaultRootPromise = getVaultRoot();
var rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity
});
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed);
    const vaultRoot = await vaultRootPromise;
    const res = await handleMcpRequest(vaultRoot, req);
    if (res) {
      process.stdout.write(`${JSON.stringify(res)}
`);
    }
  } catch {
    process.stdout.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" }
      })}
`
    );
  }
});
