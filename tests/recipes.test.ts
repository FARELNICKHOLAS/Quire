import { describe, expect, it } from "vitest";
import { composeContextStack, formatReceiptSha } from "../src/core/recipes";

const promptDoc = {
  id: "prompts/pr-review-strict.md",
  title: "Strict PR Review",
  sha: "a91f30c98a",
  content: "Review PR {{pr_url}} against {{schema}}.",
};

const skillDoc = {
  id: "skills/strict-json-review/SKILL.md",
  title: "strict-json-review",
  sha: "7e2b91044b",
  content: [
    "---",
    "name: strict-json-review",
    "description: Audit JSON extraction prompts.",
    "---",
    "Never rewrite unrelated constraints. Check {{schema}} carefully.",
  ].join("\n"),
};

const ruleDoc = {
  id: "rules/claude/CLAUDE.md",
  title: "CLAUDE.md",
  sha: "41dc8a211c",
  content: "## Concise Output\nKeep diffs minimal and deterministic.",
};

describe("recipes", () => {
  it("formats clean and dirty SHAs for receipts", () => {
    expect(formatReceiptSha("a91f30c98a", false)).toBe("a91f30c");
    expect(formatReceiptSha("a91f30c98a", true)).toBe("dirty:a91f30c");
  });

  it("composes lighter Reference mode payload than Inline mode", () => {
    const refStack = composeContextStack({
      agent: "claude",
      dispatchMode: "reference",
      promptDoc,
      skillDocs: [skillDoc],
      ruleDocs: [ruleDoc],
      variables: { pr_url: "#412", schema: "OrderV3" },
    });

    const inlineStack = composeContextStack({
      agent: "claude",
      dispatchMode: "inline",
      promptDoc,
      skillDocs: [skillDoc],
      ruleDocs: [ruleDoc],
      variables: { pr_url: "#412", schema: "OrderV3" },
    });

    expect(refStack.renderedText).toContain("Use skill `strict-json-review`");
    expect(refStack.renderedText).toContain("Review PR #412 against OrderV3.");
    expect(refStack.missingVariables).toEqual([]);

    expect(inlineStack.renderedText).toContain('<skill name="strict-json-review"');
    expect(inlineStack.renderedText).toContain("Never rewrite unrelated constraints. Check OrderV3 carefully.");
    expect(inlineStack.combinedTokens).toBeGreaterThan(refStack.combinedTokens);
  });
});
