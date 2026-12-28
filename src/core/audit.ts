import type {
  AgentBudgetReport,
  AgentTarget,
  AuditReport,
  BudgetsConfig,
  ColdStartEntryItem,
  EntryKind,
  LinkState,
  RuleParitySection,
  SkillBudgetAlert,
  TriggerCollision,
} from "../adapters/types";
import { ALL_AGENT_TARGETS } from "../adapters/types";
import { getFrontmatterString, parseFrontmatter } from "./frontmatter";
import { DEFAULT_BUDGETS } from "./targets";
import { analyzeEntryTokens } from "./tokens";

export interface AuditEntryInput {
  id: string;
  title: string;
  kind: EntryKind;
  content: string;
  agentOwner?: AgentTarget;
  targetStates: Record<AgentTarget, LinkState>;
}

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "before", "by", "can", "do",
  "for", "from", "has", "have", "in", "into", "is", "it", "its", "of", "on",
  "or", "that", "the", "their", "them", "this", "to", "use", "used", "using",
  "when", "where", "which", "while", "with", "without", "you", "your",
]);

/**
 * Light deterministic stemmer for English trigger descriptions.
 */
function lightStem(word: string): string {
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

export function tokenizeTriggerText(text: string): {
  terms: string[];
  bigrams: string[];
} {
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
    .map(lightStem);

  const bigrams: string[] = [];
  for (let i = 0; i < rawTokens.length - 1; i++) {
    bigrams.push(`${rawTokens[i]} ${rawTokens[i + 1]}`);
  }

  return { terms: rawTokens, bigrams };
}

/**
 * Compute pairwise TF-IDF cosine similarity + bigram boost across all SKILL.md descriptions.
 */
export function detectTriggerCollisions(
  skills: Array<{ id: string; title: string; description: string }>,
  threshold: number = DEFAULT_BUDGETS.collision_similarity_warn
): TriggerCollision[] {
  const validSkills = skills.filter((s) => s.description.trim().length > 0);
  if (validSkills.length < 2) return [];

  const tokenized = validSkills.map((s) => ({
    ...s,
    ...tokenizeTriggerText(s.description),
  }));

  // Document frequency for unigrams
  const df = new Map<string, number>();
  const docTermCounts = tokenized.map((doc) => {
    const counts = new Map<string, number>();
    for (const term of doc.terms) {
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
    for (const term of counts.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
    return counts;
  });

  const N = tokenized.length;
  // Smooth IDF: log((N + 1) / (df + 1)) + 1 so shared terms in small vaults still score cleanly
  const vectors = docTermCounts.map((counts) => {
    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [term, tf] of counts.entries()) {
      const idf = Math.log((N + 1) / ((df.get(term) ?? 1) + 1)) + 1;
      const weight = tf * idf;
      vec.set(term, weight);
      normSq += weight * weight;
    }
    return { vec, norm: Math.sqrt(normSq) };
  });

  const collisions: TriggerCollision[] = [];

  for (let i = 0; i < tokenized.length; i++) {
    for (let j = i + 1; j < tokenized.length; j++) {
      const a = vectors[i];
      const b = vectors[j];
      if (a.norm === 0 || b.norm === 0) continue;

      let dot = 0;
      for (const [term, wA] of a.vec.entries()) {
        const wB = b.vec.get(term);
        if (wB !== undefined) dot += wA * wB;
      }

      const unigramCosine = dot / (a.norm * b.norm);
      const bgSetA = new Set(tokenized[i].bigrams);
      const bgSetB = new Set(tokenized[j].bigrams);
      const sharedBigrams = [...bgSetA].filter((bg) => bgSetB.has(bg));
      const bgUnion = new Set([...bgSetA, ...bgSetB]).size;
      const bigramBonus = bgUnion > 0 ? (sharedBigrams.length / bgUnion) * 0.2 : 0;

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
          severity: similarity >= Math.min(0.7, threshold + 0.2) ? "high" : "warning",
        });
      }
    }
  }

  return collisions.sort((x, y) => y.similarity - x.similarity);
}

/**
 * Normalize markdown section headings across standing rule files to detect cross-agent parity gaps.
 */
function normalizeHeadingTopic(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !STOPWORDS.has(w))
    .map(lightStem)
    .join(" ");
}

function extractRuleHeadings(content: string): Array<{ raw: string; topicKey: string }> {
  const parsed = parseFrontmatter(content);
  const lines = parsed.body.split(/\r?\n/);
  const results: Array<{ raw: string; topicKey: string }> = [];
  const seen = new Set<string>();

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

export function analyzeRuleParity(entries: AuditEntryInput[]): RuleParitySection[] {
  const ruleEntries = entries.filter((e) => e.kind === "rule");
  if (ruleEntries.length === 0) return [];

  // Map which agents actually have at least one rule file in the vault
  const activeAgents = new Set<AgentTarget>();
  const topicMap = new Map<string, { heading: string; agents: Set<AgentTarget> }>();

  for (const entry of ruleEntries) {
    const owner = entry.agentOwner ?? inferAgentOwnerFromPath(entry.id);
    if (!owner) continue;
    activeAgents.add(owner);

    for (const h of extractRuleHeadings(entry.content)) {
      const existing = topicMap.get(h.topicKey);
      if (existing) {
        existing.agents.add(owner);
      } else {
        topicMap.set(h.topicKey, { heading: h.raw, agents: new Set([owner]) });
      }
    }
  }

  const targetUniverse =
    activeAgents.size > 0
      ? ALL_AGENT_TARGETS.filter((a) => activeAgents.has(a))
      : [...ALL_AGENT_TARGETS];

  const sections: RuleParitySection[] = [];
  for (const [topicKey, info] of topicMap.entries()) {
    const presentIn = targetUniverse.filter((a) => info.agents.has(a));
    const missingIn = targetUniverse.filter((a) => !info.agents.has(a));
    sections.push({
      topicKey,
      heading: info.heading,
      presentIn,
      missingIn,
      status: missingIn.length === 0 ? "aligned" : "partial",
    });
  }

  // Surface partial/drifted sections first, then aligned
  return sections.sort((a, b) => {
    if (a.status !== b.status) return a.status === "partial" ? -1 : 1;
    return b.missingIn.length - a.missingIn.length;
  });
}

export function inferAgentOwnerFromPath(id: string): AgentTarget | undefined {
  const lower = id.toLowerCase();
  if (lower.includes("/claude/") || lower.endsWith("claude.md")) return "claude";
  if (lower.includes("/codex/") || lower.endsWith("agents.md")) return "codex";
  if (lower.includes("/agy/") || lower.endsWith("gemini.md")) return "agy";
  if (lower.includes("/cursor/") || lower.endsWith(".mdc")) return "cursor";
  return undefined;
}

/**
 * Full deterministic Cold-Start Budget, Trigger Collision, and Cross-Agent Rule Parity Inspector.
 * Zero LLM calls — runs identically in local Astro mode and static Demo Mode.
 */
export function runVaultAudit(
  entries: AuditEntryInput[],
  budgets: BudgetsConfig = DEFAULT_BUDGETS
): AuditReport {
  const byAgent = {} as Record<AgentTarget, AgentBudgetReport>;
  const skillDescriptions: Array<{ id: string; title: string; description: string }> = [];
  const skillAlerts: SkillBudgetAlert[] = [];

  // Pre-compute token analysis & skill metadata once
  const analyzed = entries.map((entry) => {
    const parsed = parseFrontmatter(entry.content);
    const tokens = analyzeEntryTokens(entry.content);
    const description = getFrontmatterString(parsed.data, "description") ?? "";

    if (entry.kind === "skill") {
      skillDescriptions.push({
        id: entry.id,
        title: getFrontmatterString(parsed.data, "name") ?? entry.title,
        description,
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
          bodyOver,
        });
      }
    }

    return { entry, tokens, description };
  });

  for (const target of ALL_AGENT_TARGETS) {
    let rulesTokens = 0;
    let skillDescriptionsTokens = 0;
    const items: ColdStartEntryItem[] = [];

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
            threshold: Math.round(budgets.always_on_rules_warn * 0.65),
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
          threshold: budgets.skill_description_warn,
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
      items: items.sort((a, b) => b.tokens - a.tokens),
    };
  }

  const collisions = detectTriggerCollisions(
    skillDescriptions,
    budgets.collision_similarity_warn
  );
  const ruleParity = analyzeRuleParity(entries);

  const budgetAlertCount = ALL_AGENT_TARGETS.filter((a) => byAgent[a].overBudget).length;
  const parityGapCount = ruleParity.filter((s) => s.status === "partial").length;
  const totalAlerts =
    budgetAlertCount + collisions.length + parityGapCount + skillAlerts.length;

  return {
    generatedAt: new Date().toISOString(),
    budgets,
    byAgent,
    collisions,
    ruleParity,
    skillAlerts,
    totalAlerts,
  };
}
