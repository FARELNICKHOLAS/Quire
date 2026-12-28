import { describe, expect, it } from "vitest";
import { analyzeEntryTokens, estimateTokens } from "../src/core/tokens";

describe("tokens", () => {
  it("returns 0 for empty or whitespace text", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("   \n\t  ")).toBe(0);
  });

  it("splits frontmatter, description, and body tokens cleanly", () => {
    const skill = [
      "---",
      "name: strict-json-review",
      "description: Audit JSON extraction prompts against schema drift and edge cases.",
      "---",
      "",
      "Check the output for silent null fallbacks and conflicting instructions.",
    ].join("\n");

    const breakdown = analyzeEntryTokens(skill);
    expect(breakdown.frontmatter).toBeGreaterThan(0);
    expect(breakdown.description).toBeGreaterThan(5);
    expect(breakdown.body).toBeGreaterThan(5);
    expect(breakdown.total).toBe(breakdown.frontmatter + breakdown.body);
    expect(breakdown.method).toBe("approx-bpe");
  });
});
