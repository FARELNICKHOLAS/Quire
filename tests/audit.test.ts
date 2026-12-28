import { describe, expect, it } from "vitest";
import {
  analyzeRuleParity,
  detectTriggerCollisions,
  runVaultAudit,
  type AuditEntryInput,
} from "../src/core/audit";

describe("audit", () => {
  it("flags overlapping SKILL.md trigger descriptions with shared terms", () => {
    const collisions = detectTriggerCollisions(
      [
        {
          id: "skills/strict-json-review/SKILL.md",
          title: "strict-json-review",
          description:
            "Audit JSON extraction prompts for schema drift, null fallbacks, and strict output validation.",
        },
        {
          id: "skills/schema-diff-guard/SKILL.md",
          title: "schema-diff-guard",
          description:
            "Audit JSON schema extraction drift and validate strict JSON output contracts against regressions.",
        },
        {
          id: "skills/minimal-repro-debug/SKILL.md",
          title: "minimal-repro-debug",
          description:
            "Isolate flaky browser test failures into a 20-line reproducible Vitest case.",
        },
      ],
      0.4
    );

    expect(collisions).toHaveLength(1);
    expect(collisions[0].skillATitle).toBe("strict-json-review");
    expect(collisions[0].skillBTitle).toBe("schema-diff-guard");
    expect(collisions[0].similarity).toBeGreaterThanOrEqual(0.4);
    expect(collisions[0].sharedTerms).toEqual(
      expect.arrayContaining(["json", "schema", "drift"])
    );
  });

  it("detects cross-agent rule parity gaps", () => {
    const entries: AuditEntryInput[] = [
      {
        id: "rules/claude/CLAUDE.md",
        title: "CLAUDE.md",
        kind: "rule",
        agentOwner: "claude",
        content: "## Testing Rules\nRun vitest.\n\n## Error Handling & Retry Policy\nFail loudly.",
        targetStates: { claude: "linked", codex: "unlinked", agy: "unlinked", cursor: "unlinked" },
      },
      {
        id: "rules/codex/AGENTS.md",
        title: "AGENTS.md",
        kind: "rule",
        agentOwner: "codex",
        content: "## Testing Rules\nRun vitest.\n\n## Error Handling & Retry Policy\nFail loudly.",
        targetStates: { claude: "unlinked", codex: "linked", agy: "unlinked", cursor: "unlinked" },
      },
      {
        id: "rules/cursor/core-conventions.mdc",
        title: "core-conventions.mdc",
        kind: "rule",
        agentOwner: "cursor",
        content: "---\nalwaysApply: true\n---\n## Testing Rules\nRun vitest.",
        targetStates: { claude: "unlinked", codex: "unlinked", agy: "unlinked", cursor: "linked" },
      },
    ];

    const parity = analyzeRuleParity(entries);
    const gap = parity.find((p) => p.status === "partial");
    expect(gap).toBeDefined();
    expect(gap?.presentIn).toEqual(["claude", "codex"]);
    expect(gap?.missingIn).toEqual(["cursor"]);
  });

  it("computes per-agent cold-start budget from rules + linked skill descriptions", () => {
    const entries: AuditEntryInput[] = [
      {
        id: "rules/claude/CLAUDE.md",
        title: "CLAUDE.md",
        kind: "rule",
        agentOwner: "claude",
        content: "## Guardrails\n" + "Always write deterministic tests. ".repeat(30),
        targetStates: { claude: "linked", codex: "unlinked", agy: "unlinked", cursor: "unlinked" },
      },
      {
        id: "skills/strict-json-review/SKILL.md",
        title: "strict-json-review",
        kind: "skill",
        content:
          "---\nname: strict-json-review\ndescription: Audit JSON extraction prompts for schema drift.\n---\nBody text.",
        targetStates: { claude: "linked", codex: "unlinked", agy: "linked", cursor: "unlinked" },
      },
    ];

    const report = runVaultAudit(entries, {
      always_on_rules_warn: 100,
      skill_description_warn: 80,
      skill_body_warn: 1500,
      collision_similarity_warn: 0.45,
    });

    expect(report.byAgent.claude.rulesTokens).toBeGreaterThan(80);
    expect(report.byAgent.claude.skillDescriptionsTokens).toBeGreaterThan(5);
    expect(report.byAgent.claude.overBudget).toBe(true);
    expect(report.byAgent.agy.rulesTokens).toBe(0);
    expect(report.byAgent.agy.skillDescriptionsTokens).toBe(
      report.byAgent.claude.skillDescriptionsTokens
    );
  });
});
