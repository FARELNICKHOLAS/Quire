import { describe, expect, it } from "vitest";
import { renderCardSvg } from "../src/core/card-svg";
import { splitThinkBlocks } from "../src/core/think-parser";
import { assertSafeLocalModelUrl } from "../src/server/proxy";

describe("Phase 3: card SVG exporter, think parser, and local proxy guard", () => {
  it("renders valid escaped SVG for Stack Card and Diff Card across themes", () => {
    const stackSvg = renderCardSvg({
      kind: "stack",
      theme: "carbon",
      title: "Strict PR Review <v2>",
      subtitle: "Checks schema drift & null coercions.",
      agents: ["claude", "agy"],
      versionTag: "3 files",
      tokenCount: 412,
      evidenceSummary: "Caught silent null fallback on turn 1.",
      showAgents: true,
      showVersions: true,
      showTokens: true,
      showEvidence: true,
      stackItems: [
        { role: "Prompt", name: "pr-review-strict.md", sha: "a91f30c", tokens: 120 },
        { role: "Skill", name: "strict-json-review", sha: "7e2b910", tokens: 190 },
      ],
    });

    expect(stackSvg).toContain("<svg ");
    expect(stackSvg).toContain("Strict PR Review &lt;v2&gt;");
    expect(stackSvg).toContain("412 est. tokens");
    expect(stackSvg).toContain("Claude Code");
    expect(stackSvg).toContain("Antigravity");

    const diffSvg = renderCardSvg({
      kind: "diff",
      theme: "paper",
      title: "strict-json-review",
      subtitle: "Minimal diff guardrail",
      agents: ["codex"],
      versionTag: "21f0c4a to 4c2be11",
      tokenCount: 214,
      showAgents: true,
      showVersions: true,
      showTokens: true,
      showEvidence: false,
      diffSpans: [
        { type: "removed", value: "rewrite everything" },
        { type: "added", value: "return minimal diff" },
      ],
      diffStats: { added: 3, removed: 2 },
    });

    expect(diffSvg).toContain("#f7f5f0");
    expect(diffSvg).toContain("+3 / -2 words");
  });

  it("splits completed and streaming <think> blocks cleanly", () => {
    const done = splitThinkBlocks(
      "<think>Check line 4 null coercion.</think>\n1. Root cause: line 4."
    );
    expect(done.isThinkingOpen).toBe(false);
    expect(done.thinking).toBe("Check line 4 null coercion.");
    expect(done.answer).toBe("1. Root cause: line 4.");

    const streaming = splitThinkBlocks("<think>Still reasoning about schema");
    expect(streaming.isThinkingOpen).toBe(true);
    expect(streaming.thinking).toBe("Still reasoning about schema");
    expect(streaming.answer).toBe("");
  });

  it("restricts local model proxy strictly to loopback hosts (SSRF guard)", () => {
    expect(assertSafeLocalModelUrl("http://localhost:1234/v1").host).toBe("localhost:1234");
    expect(assertSafeLocalModelUrl("http://127.0.0.1:11434/v1").host).toBe("127.0.0.1:11434");

    expect(() => assertSafeLocalModelUrl("https://api.openai.com/v1")).toThrow(/loopback/i);
    expect(() => assertSafeLocalModelUrl("http://169.254.169.254/latest")).toThrow(/loopback/i);
    expect(() => assertSafeLocalModelUrl("file:///etc/passwd")).toThrow(/Unsupported protocol/i);
  });
});
