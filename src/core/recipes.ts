import type { AgentTarget, DispatchMode, Recipe } from "../adapters/types";
import { getFrontmatterString, parseFrontmatter } from "./frontmatter";
import { estimateTokens } from "./tokens";
import { renderVariables } from "./variables";

export interface BundleSourceDoc {
  id: string;
  title: string;
  content: string;
  sha: string;
  dirty?: boolean;
}

export interface ComposedStackComponent {
  id: string;
  title: string;
  role: "prompt" | "skill" | "rule";
  sha: string;
  tokens: number;
  includedAs: "inline" | "reference";
}

export interface ComposedStackResult {
  agent: AgentTarget;
  dispatchMode: DispatchMode;
  renderedText: string;
  components: ComposedStackComponent[];
  promptTokens: number;
  skillsTokens: number;
  rulesTokens: number;
  combinedTokens: number;
  variables: string[];
  missingVariables: string[];
}

export function formatReceiptSha(sha: string, dirty?: boolean): string {
  const short = sha.slice(0, 7);
  return dirty ? `dirty:${short}` : short;
}

/**
 * Compose a full context stack from a prompt + attached skills + active rules for a target agent.
 * - Reference mode: filled prompt + explicit references to linked skills & rules (low duplication).
 * - Inline mode: filled prompt + embedded skill bodies (ready for unlinked sessions or quick paste).
 */
export function composeContextStack(params: {
  agent: AgentTarget;
  dispatchMode: DispatchMode;
  promptDoc: BundleSourceDoc;
  skillDocs: BundleSourceDoc[];
  ruleDocs: BundleSourceDoc[];
  variables: Record<string, string | undefined>;
}): ComposedStackResult {
  const { agent, dispatchMode, promptDoc, skillDocs, ruleDocs, variables } = params;

  const parsedPrompt = parseFrontmatter(promptDoc.content);
  const promptRender = renderVariables(parsedPrompt.body.trim(), variables);
  const promptTokens = estimateTokens(promptRender.rendered);

  const sections: string[] = [];
  const components: ComposedStackComponent[] = [
    {
      id: promptDoc.id,
      title: promptDoc.title,
      role: "prompt",
      sha: formatReceiptSha(promptDoc.sha, promptDoc.dirty),
      tokens: promptTokens,
      includedAs: "inline",
    },
  ];

  let skillsTokens = 0;
  let rulesTokens = 0;

  if (dispatchMode === "reference") {
    const headerLines: string[] = [];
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
          includedAs: "reference",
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
          includedAs: "reference",
        });
      }
    }

    if (headerLines.length > 0) {
      sections.push(headerLines.join("\n"));
    }
    sections.push(promptRender.rendered);
  } else {
    // Inline mode: include full skill bodies (with variables rendered if shared) + active rules summary
    for (const rule of ruleDocs) {
      const parsed = parseFrontmatter(rule.content);
      const body = parsed.body.trim();
      const block = `<!-- Rule: ${rule.id} @ ${formatReceiptSha(rule.sha, rule.dirty)} -->\n${body}`;
      sections.push(block);
      const tok = estimateTokens(block);
      rulesTokens += tok;
      components.push({
        id: rule.id,
        title: rule.title,
        role: "rule",
        sha: formatReceiptSha(rule.sha, rule.dirty),
        tokens: tok,
        includedAs: "inline",
      });
    }

    for (const skill of skillDocs) {
      const parsed = parseFrontmatter(skill.content);
      const name = getFrontmatterString(parsed.data, "name") ?? skill.title;
      const skillBodyRender = renderVariables(parsed.body.trim(), variables);
      const block = `<skill name="${name}" source="${skill.id}" rev="${formatReceiptSha(skill.sha, skill.dirty)}">\n${skillBodyRender.rendered}\n</skill>`;
      sections.push(block);
      const tok = estimateTokens(block);
      skillsTokens += tok;
      components.push({
        id: skill.id,
        title: skill.title,
        role: "skill",
        sha: formatReceiptSha(skill.sha, skill.dirty),
        tokens: tok,
        includedAs: "inline",
      });
    }

    sections.push(promptRender.rendered);
  }

  const renderedText = sections.join("\n\n");
  const combinedTokens = estimateTokens(renderedText);

  // Also collect variables from inline skills if dispatchMode === 'inline'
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
    missingVariables: [...allMissing],
  };
}

/**
 * Helper to resolve active rule IDs for a Recipe + selected agent.
 */
export function getRecipeRuleIds(recipe: Recipe, agent: AgentTarget): string[] {
  return recipe.rules[agent] ?? [];
}
