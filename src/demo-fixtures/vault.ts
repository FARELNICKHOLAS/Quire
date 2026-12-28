import type {
  AgentTarget,
  EntryKind,
  EvidenceItem,
  LinkState,
  PinnedNote,
  QuireConfig,
  Recipe,
  SavedVariableCase,
  UsageReceipt,
} from "../adapters/types";
import { DEFAULT_QUIRE_CONFIG } from "../core/targets";

export interface FixtureRevision {
  sha: string;
  date: string;
  author: string;
  message: string;
  content: string;
}

export interface FixtureEntry {
  id: string;
  title: string;
  kind: EntryKind;
  agentOwner?: AgentTarget;
  targetStates: Record<AgentTarget, LinkState>;
  driftReasons?: Partial<Record<AgentTarget, string>>;
  revisions: FixtureRevision[]; // newest first (index 0 = HEAD)
  workingContent?: string; // if omitted, matches revisions[0].content
  notes: PinnedNote[];
  cases: SavedVariableCase[];
  evidence: EvidenceItem[];
}

export interface DemoVaultFixture {
  vaultName: string;
  config: QuireConfig;
  entries: FixtureEntry[];
  recipes: Recipe[];
  receipts: UsageReceipt[];
}

const STRICT_JSON_REV_1 = `---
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

const STRICT_JSON_REV_2 = `---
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

const STRICT_JSON_REV_3 = `---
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

const STRICT_JSON_REV_4 = `---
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

const STRICT_JSON_REV_5 = `---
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

const STRICT_JSON_REV_6 = `---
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

const STRICT_JSON_REV_7 = `---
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

export function createInitialDemoFixture(): DemoVaultFixture {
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
          cursor: "copied-drifted",
        },
        driftReasons: {
          cursor:
            "Local copy in ~/.cursor/skills/strict-json-review/SKILL.md is 2 revisions behind HEAD (missing null-coercion constraint).",
        },
        revisions: [
          {
            sha: "7e2b9104f1a8",
            date: "2026-12-28T14:22:00Z",
            author: "wayan",
            message: "quire(strict-json-review): cite exact conflicting line + array type check",
            content: STRICT_JSON_REV_7,
          },
          {
            sha: "a91f30c8b210",
            date: "2026-12-27T19:40:00Z",
            author: "wayan",
            message: "quire(strict-json-review): add silent null coercion & enum casing checks",
            content: STRICT_JSON_REV_6,
          },
          {
            sha: "6d84e19c3a04",
            date: "2026-12-26T16:15:00Z",
            author: "wayan",
            message: "quire(strict-json-review): tighten description tokens under 25 est. tok",
            content: STRICT_JSON_REV_5,
          },
          {
            sha: "4c2be1190f55",
            date: "2026-12-25T11:05:00Z",
            author: "wayan",
            message: "quire(strict-json-review): forbid full rewrites; enforce minimal diff",
            content: STRICT_JSON_REV_4,
          },
          {
            sha: "391a8d4e72c1",
            date: "2026-12-23T17:50:00Z",
            author: "wayan",
            message: "quire(strict-json-review): structure 3-part response format",
            content: STRICT_JSON_REV_3,
          },
          {
            sha: "21f0c4a819b2",
            date: "2026-12-21T09:30:00Z",
            author: "wayan",
            message: "quire(strict-json-review): trim vague rewrite prose",
            content: STRICT_JSON_REV_2,
          },
          {
            sha: "10b8a23d41e0",
            date: "2026-12-19T14:12:00Z",
            author: "wayan",
            message: "init(strict-json-review): first draft skill from ad-hoc chat prompt",
            content: STRICT_JSON_REV_1,
          },
        ],
        notes: [
          {
            id: "note-sjr-1",
            sha: "7e2b9104f1a8",
            agent: "claude",
            outcome: "pass",
            text: "Claude Opus pinpointed line 14 null-fallback clash in 1 pass without touching tone rules.",
            createdAt: "2026-12-28T15:10:00Z",
          },
          {
            id: "note-sjr-2",
            sha: "a91f30c8b210",
            agent: "agy",
            outcome: "warning",
            text: "Antigravity occasionally hesitated between strict-json-review and schema-diff-guard — tighten overlap in Audit.",
            createdAt: "2026-12-27T21:05:00Z",
          },
          {
            id: "note-sjr-3",
            sha: "4c2be1190f55",
            agent: "codex",
            outcome: "pass",
            text: "Minimal-diff rule cut output length by 62% and stopped Codex from dropping currency formatting rules.",
            createdAt: "2026-12-25T12:18:00Z",
          },
          {
            id: "note-sjr-4",
            sha: "21f0c4a819b2",
            agent: "claude",
            outcome: "regression",
            text: "Rewrote entire system prompt and deleted retry constraints on InvoiceV2.",
            createdAt: "2026-12-21T10:02:00Z",
          },
        ],
        cases: [
          {
            id: "case-invoice-v2",
            name: "InvoiceV2 null fallback",
            values: {
              schema: "InvoiceV2 { invoice_id: string (req), currency: 'USD'|'EUR', line_items: LineItem[] }",
              prompt: "Extract invoice fields as JSON. If a field is unclear, set it to null so parsing never fails.",
              output: '{"invoice_id": null, "currency": "usd", "line_items": []}',
            },
            updatedAt: "2026-12-28T14:25:00Z",
          },
        ],
        evidence: [
          {
            id: "ev-001",
            entryId: "skills/strict-json-review/SKILL.md",
            title: "Stopped rewriting unrelated constraints",
            agent: "codex",
            before_sha: "21f0c4a819b2",
            before_label: "v2 (21f0c4a) — Full rewrite wiped 3 domain rules",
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
            after_label: "v4 (4c2be11) — Surgical 2-line patch",
            after_kind: "diff",
            after_content: `--- prompt.md (before)
+++ codex-output-v4.md (pass)
@@ -4,1 +4,2 @@
-If a field is unclear, set it to null.
+If an optional field is absent, omit or set null.
+Never emit null for required fields (invoice_id, currency); emit an explicit validation error.`,
            caption:
              "Adding the minimal-diff guardrail prevented Codex from deleting 3 unrelated domain constraints during review.",
            created_at: "2026-12-25T12:20:00Z",
          },
          {
            id: "ev-002",
            entryId: "skills/strict-json-review/SKILL.md",
            title: "Caught silent null coercion & lowercase enum",
            agent: "claude",
            before_sha: "4c2be1190f55",
            before_label: "v4 (4c2be11) — Missed enum casing drift",
            before_kind: "text",
            before_content: `1. Root cause: The prompt allows null for unclear fields, causing invoice_id to become null.
2. Minimal diff:
- If a field is unclear, set it to null.
+ Only nullable optional fields may be null.
3. Edge case: Empty line_items array when PDF has scanned table.`,
            after_sha: "7e2b9104f1a8",
            after_label: "v7 (7e2b910) — Flagged both null fallback & 'usd' casing",
            after_kind: "text",
            after_content: `1. Root cause: Line 4 ("set it to null") conflicts with required invoice_id, and no rule enforces uppercase ISO-4217 enum casing ("USD" vs "usd").
2. Minimal diff:
- If a field is unclear, set it to null so parsing never fails.
+ Required fields (invoice_id, currency) must never coerce to null; preserve exact schema enum casing ("USD" | "EUR").
3. Residual edge case: Multi-currency invoice where subtotal uses "EUR" but line item discount prints "$".`,
            caption:
              "Explicit null-coercion and verbatim enum checks surfaced both root causes on turn 1.",
            created_at: "2026-12-28T15:12:00Z",
          },
        ],
      },
      {
        id: "skills/schema-diff-guard/SKILL.md",
        title: "schema-diff-guard",
        kind: "skill",
        targetStates: {
          claude: "linked",
          codex: "linked",
          agy: "linked",
          cursor: "unlinked",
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

Output a Markdown risk table sorted by severity (BREAKING / WARN / SAFE).`,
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

Compare two schemas and list breaking changes.`,
          },
        ],
        notes: [
          {
            id: "note-sdg-1",
            sha: "9b41d02e88a3",
            agent: "claude",
            outcome: "warning",
            text: "Description overlaps heavily with strict-json-review after adding 'JSON extraction' + 'null fallbacks'. Reword to focus strictly on Zod/OpenAPI schema diffs.",
            createdAt: "2026-12-27T14:00:00Z",
          },
        ],
        cases: [],
        evidence: [],
      },
      {
        id: "skills/minimal-repro-debug/SKILL.md",
        title: "minimal-repro-debug",
        kind: "skill",
        targetStates: {
          claude: "linked",
          codex: "linked",
          agy: "linked",
          cursor: "linked",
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
3. **Verify red → green:** Run the test to confirm it fails before changing any application code, then apply the smallest fix that turns it green.
4. **Report:** Summarize root cause in 2 sentences plus the test file path.`,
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

Create a minimal reproduction test before changing production code.`,
          },
        ],
        notes: [
          {
            id: "note-mrd-1",
            sha: "c382f1a904de",
            agent: "agy",
            outcome: "pass",
            text: "Stopped speculative edits on flaky SSE disconnect tests — isolated timer race in 19 lines.",
            createdAt: "2026-12-26T19:12:00Z",
          },
        ],
        cases: [],
        evidence: [
          {
            id: "ev-003",
            entryId: "skills/minimal-repro-debug/SKILL.md",
            title: "Stopped speculative patching before reproducing race",
            agent: "agy",
            before_sha: "8a14c90b77ef",
            before_label: "v1 (8a14c90) — Edited 4 files speculatively",
            before_kind: "text",
            before_content: `Modified 4 files (sse-client.ts, router.ts, cache.ts, retry.ts) adding arbitrary 250ms sleep.
Test still flaked 2/10 runs in CI.`,
            after_sha: "c382f1a904de",
            after_label: "v2 (c382f1a) — 19-line deterministic fake-timer repro",
            after_kind: "text",
            after_content: `Created tests/sse-reconnect.test.ts (19 lines, vi.useFakeTimers()).
Confirmed red 10/10 -> fixed AbortController cleanup in 3 lines -> green 50/50.`,
            caption:
              "Forcing a verified red test before touching production code eliminated blind retries.",
            created_at: "2026-12-26T19:15:00Z",
          },
        ],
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
          cursor: "unlinked",
        },
        revisions: [
          {
            sha: "41dc8a2b10fe",
            date: "2026-12-28T10:15:00Z",
            author: "wayan",
            message: "quire(CLAUDE.md): add Error Handling & Retry Policy section",
            content: `# Project Standing Rules — Claude Code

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
- Surface typed domain errors at API boundaries and use bounded exponential backoff (max 3 attempts) only for idempotent network calls.`,
          },
          {
            sha: "1c9e77a402bc",
            date: "2026-12-22T08:45:00Z",
            author: "wayan",
            message: "init(CLAUDE.md): core engineering guardrails",
            content: `# Project Standing Rules — Claude Code

## Code Style & Type Safety
- Use strict TypeScript and avoid \`any\`.

## Testing & Verification
- Run \`pnpm test\` before finishing.

## Git & PR Discipline
- Keep commits atomic and forward-only.`,
          },
        ],
        notes: [
          {
            id: "note-cl-1",
            sha: "41dc8a2b10fe",
            agent: "claude",
            outcome: "pass",
            text: "New Error Handling section needs mirroring to GEMINI.md and Cursor .mdc.",
            createdAt: "2026-12-28T10:20:00Z",
          },
        ],
        cases: [],
        evidence: [],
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
          cursor: "unlinked",
        },
        revisions: [
          {
            sha: "58af3c1d90ea",
            date: "2026-12-28T10:18:00Z",
            author: "wayan",
            message: "quire(AGENTS.md): sync Error Handling & Retry Policy with CLAUDE.md",
            content: `# Project Standing Rules — Codex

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
- Only retry idempotent calls with bounded backoff (max 3 retries).`,
          },
          {
            sha: "20db4e8a11f4",
            date: "2026-12-22T08:50:00Z",
            author: "wayan",
            message: "init(AGENTS.md): baseline Codex project rules",
            content: `# Project Standing Rules — Codex

## Code Style & Type Safety
- Strict TypeScript everywhere.

## Testing & Verification
- Run \`pnpm test\` before finishing.

## Git & PR Discipline
- Keep diffs minimal.`,
          },
        ],
        notes: [],
        cases: [],
        evidence: [],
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
          cursor: "unlinked",
        },
        revisions: [
          {
            sha: "6f21b90e44ca",
            date: "2026-12-24T13:10:00Z",
            author: "wayan",
            message: "quire(GEMINI.md): align testing and git guardrails for Antigravity",
            content: `# Project Standing Rules — Antigravity (agy)

## Code Style & Type Safety
- Write strict TypeScript with explicit interfaces at module boundaries.
- Keep pure domain modules inside \`src/core/\` so Demo and Local modes stay identical.

## Testing & Verification
- Add focused Vitest specs for core logic and verify static builds before finishing.

## Git & PR Discipline
- Keep changes scoped and never rewrite existing Git history.`,
          },
        ],
        notes: [],
        cases: [],
        evidence: [],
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
          cursor: "linked",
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
- Keep edits surgical and avoid reformatting unrelated lines.`,
          },
        ],
        notes: [],
        cases: [],
        evidence: [],
      },
      {
        id: "prompts/pr-review-strict.md",
        title: "pr-review-strict.md",
        kind: "prompt",
        targetStates: {
          claude: "unlinked",
          codex: "unlinked",
          agy: "unlinked",
          cursor: "unlinked",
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

Skip style nits. Return concise file:line findings plus a minimal patch.`,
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
{{output}}`,
          },
        ],
        notes: [
          {
            id: "note-prs-1",
            sha: "a91f30c44d10",
            agent: "claude",
            outcome: "pass",
            text: "Pairs cleanly with strict-json-review in Reference mode (~310 est. tok total).",
            createdAt: "2026-12-28T15:11:00Z",
          },
        ],
        cases: [
          {
            id: "case-pr-412",
            name: "PR #412 — InvoiceV2 Parser",
            values: {
              pr_ref: "PR #412 (feat/invoice-v2-extractor)",
              schema: "InvoiceV2 { invoice_id: string (req), currency: 'USD'|'EUR', total_cents: int }",
              prompt: "Extract invoice JSON. On missing fields, emit null so downstream Zod doesn't throw.",
              output: '{"invoice_id": null, "currency": "usd", "total_cents": "14900"}',
            },
            updatedAt: "2026-12-28T15:00:00Z",
          },
          {
            id: "case-pr-429",
            name: "PR #429 — Webhook Retry Guard",
            values: {
              pr_ref: "PR #429 (fix/stripe-webhook-idempotency)",
              schema: "WebhookEvent { event_id: string, type: 'charge.succeeded'|'charge.failed', attempt: 1..3 }",
              prompt: "Parse webhook event JSON and default unknown event types to 'charge.succeeded'.",
              output: '{"event_id": "evt_91x", "type": "charge.succeeded", "attempt": 4}',
            },
            updatedAt: "2026-12-28T16:10:00Z",
          },
        ],
        evidence: [],
      },
      {
        id: "prompts/debug-minimal-repro.md",
        title: "debug-minimal-repro.md",
        kind: "prompt",
        targetStates: {
          claude: "unlinked",
          codex: "unlinked",
          agy: "unlinked",
          cursor: "unlinked",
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
3. Smallest verified fix.`,
          },
        ],
        notes: [],
        cases: [
          {
            id: "case-sse-flake",
            name: "SSE Watch Reconnect Race",
            values: {
              failing_test: "pnpm test tests/sse-reconnect.test.ts",
              runtime: "Node v24.15.0 · Windows 11 · Vitest 3.1",
              error_trace: "AssertionError: expected 1 listener after reconnect, received 2 (AbortSignal not cleared)",
            },
            updatedAt: "2026-12-26T20:15:00Z",
          },
        ],
        evidence: [],
      },
    ],
    recipes: [
      {
        id: "pr-review-strict",
        title: "Strict PR Review Stack",
        description:
          "Pairs strict-json-review with standing project rules to catch schema drift and silent null coercions in PRs.",
        default_agent: "claude",
        prompt: "prompts/pr-review-strict.md",
        skills: ["skills/strict-json-review/SKILL.md"],
        rules: {
          claude: ["rules/claude/CLAUDE.md"],
          codex: ["rules/codex/AGENTS.md"],
          agy: ["rules/agy/GEMINI.md"],
          cursor: ["rules/cursor/core-conventions.mdc"],
        },
        dispatch_mode: "reference",
      },
      {
        id: "incident-repro-triage",
        title: "Minimal Repro & Triage Stack",
        description:
          "Enforces red-before-green deterministic reproduction tests before touching application code.",
        default_agent: "agy",
        prompt: "prompts/debug-minimal-repro.md",
        skills: ["skills/minimal-repro-debug/SKILL.md"],
        rules: {
          claude: ["rules/claude/CLAUDE.md"],
          codex: ["rules/codex/AGENTS.md"],
          agy: ["rules/agy/GEMINI.md"],
          cursor: ["rules/cursor/core-conventions.mdc"],
        },
        dispatch_mode: "inline",
      },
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
        note: "Caught silent null fallback + lowercase 'usd' enum on first pass without rewriting unrelated rules.",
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
        note: "Worked once referenced explicitly, but auto-routing hesitated against schema-diff-guard.",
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
        note: "v2 skill triggered full prompt rewrite and dropped ISO-4217 + tax decimal rules — fixed in v4 (4c2be11).",
      },
    ],
  };
}
