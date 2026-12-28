import { describe, expect, it } from "vitest";
import {
  getFrontmatterString,
  parseFrontmatter,
  serializeFrontmatter,
} from "../src/core/frontmatter";

describe("frontmatter", () => {
  it("parses SKILL.md YAML frontmatter and round-trips losslessly", () => {
    const src = [
      "---",
      "name: strict-json-review",
      "description: Audit a JSON extraction prompt against edge cases.",
      "---",
      "",
      "Review the prompt below.",
      "{{prompt}}",
    ].join("\n");

    const parsed = parseFrontmatter(src);
    expect(parsed.hasFrontmatter).toBe(true);
    expect(getFrontmatterString(parsed.data, "name")).toBe("strict-json-review");
    expect(getFrontmatterString(parsed.data, "description")).toContain("JSON extraction");
    expect(parsed.body).toBe("\nReview the prompt below.\n{{prompt}}");

    const roundTrip = serializeFrontmatter(parsed);
    expect(roundTrip).toBe(src);
  });

  it("preserves Cursor .mdc fields like globs and alwaysApply", () => {
    const mdc = [
      "---",
      'description: "Core TypeScript conventions"',
      'globs: ["src/**/*.ts", "src/**/*.tsx"]',
      "alwaysApply: true",
      "---",
      "## Strict Typing",
      "Avoid `any`.",
    ].join("\n");

    const parsed = parseFrontmatter(mdc);
    expect(parsed.hasFrontmatter).toBe(true);
    expect(parsed.data.alwaysApply).toBe(true);
    expect(parsed.data.globs).toEqual(["src/**/*.ts", "src/**/*.tsx"]);
    expect(serializeFrontmatter(parsed)).toBe(mdc);
  });

  it("handles pure markdown with no frontmatter", () => {
    const md = "# Standing Rules\n\nKeep diffs small.\n";
    const parsed = parseFrontmatter(md);
    expect(parsed.hasFrontmatter).toBe(false);
    expect(parsed.body).toBe(md);
    expect(serializeFrontmatter(parsed)).toBe(md);
  });

  it("preserves CRLF line endings on Windows files", () => {
    const crlf = "---\r\nname: win-skill\r\n---\r\nBody text\r\n";
    const parsed = parseFrontmatter(crlf);
    expect(parsed.eol).toBe("\r\n");
    expect(serializeFrontmatter(parsed)).toBe(crlf);
  });
});
