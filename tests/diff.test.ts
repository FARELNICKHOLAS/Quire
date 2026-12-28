import { describe, expect, it } from "vitest";
import { computeWordDiff } from "../src/core/diff";

describe("diff", () => {
  it("detects inline word additions and removals", () => {
    const res = computeWordDiff(
      "Return a complete rewrite of the prompt.",
      "Return a minimal diff to apply to the prompt."
    );
    expect(res.hasChanges).toBe(true);
    expect(res.removedWords).toBeGreaterThan(0);
    expect(res.addedWords).toBeGreaterThan(0);
    expect(res.spans.some((s) => s.type === "removed" && s.value.includes("complete"))).toBe(true);
    expect(res.spans.some((s) => s.type === "added" && s.value.includes("minimal"))).toBe(true);
  });

  it("reports no changes for identical strings", () => {
    const res = computeWordDiff("Same text.", "Same text.");
    expect(res.hasChanges).toBe(false);
    expect(res.addedWords).toBe(0);
    expect(res.removedWords).toBe(0);
    expect(res.spans).toEqual([{ type: "equal", value: "Same text." }]);
  });
});
