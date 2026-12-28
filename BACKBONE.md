# BACKBONE.md — Quire

> **Name:** Quire
> **One-liner:** A fast, local-first context-stack & run-receipt studio for authoring, scrubbing, syncing, auditing, and bundling plain-file skills, rules, and prompts for **Claude Code, Codex, Antigravity (`agy`), and Cursor** — powered by Astro + Git, with optional local model testing.

---

## 1. Why This Exists

Daily AI engineering work bounces across multiple coding agents — **Claude Code, Codex, Antigravity (`agy`), and Cursor** — all reading plain Markdown files (`SKILL.md`, `CLAUDE.md`, `AGENTS.md`, editor rules, and reusable prompts). Plain files make Git history possible, yet a bare folder still breaks down in practice:

- A prompt alone rarely explains why an agent nailed a task on Tuesday and regressed on Friday — what actually mattered was the **full context stack** (prompt + triggered `SKILL.md` skills + active rule files + exact version of each).
- Skills, rules, and prompts drift quietly across per-agent folders, repo roots, and random chats.
- Raw `git diff` shows line edits, not whether a revision actually improved output or fixed a trigger bug.
- Bloat, overlapping skill descriptions, and stale cross-agent rules quietly drain context and cause misfires before turn 1.

**Core promise:** Keep every skill, rule, and prompt **100% pure Markdown on disk** so Claude Code, Codex, Antigravity, and Cursor read them natively — while Quire layers an Astro-backed local workspace with **Recipes & Receipts**, a **Revision Scrubber with Before/After Evidence**, a **Cold-Start Budget & Collision Inspector**, safe multi-agent sync, and an optional local test runner on top.

---

## 2. Product Pillars & Non-Goals

### V1 Pillars (Primary — Zero Local LLM Required)
1. **Multi-Agent Plain-File Native** — Manages `SKILL.md` skills, standing rules (`CLAUDE.md`, `AGENTS.md`, Antigravity rules, Cursor `.mdc`), and standalone prompts directly on disk with zero proprietary database.
2. **Recipes & Usage Receipts** — Composes reusable **Recipes** (`base prompt + attached SKILL.md(s) + active rule file(s)`), renders them in **Reference** or **Inline** mode with combined token totals, and saves immutable **Usage Receipts** pinning the exact Git commit SHA of every file involved plus outcome and notes.
3. **Git-Backed Revision Scrubber + Before/After Evidence** — Scrub across commits with animated inline word diffs, per-agent pinned notes, and attached **Before/After Evidence** (short diffs, terminal outputs, or screenshots) so every edit proves whether it worked.
4. **Cold-Start Budget & Collision Inspector** — Deterministic zero-LLM checks computing baseline always-on tokens per agent/project, flagging overlapping `SKILL.md` trigger descriptions, and highlighting rule drift across `CLAUDE.md`, `AGENTS.md`, `agy`, and Cursor.
5. **Target Sync & Symlink Matrix** — Maps vault entries to **Claude Code**, **Codex**, **Antigravity (`agy`)**, and **Cursor** (global or project scope), detects `linked` / `copied-drifted` / `unlinked`, and links/unlinks safely without overwriting regular files.
6. **Visual Stack & Prompt Card Export** — Exports dark-mode PNG/SVG cards (single prompt diff or composed Recipe/Stack summary with agent badges, version tags, and cold-start token counts) for READMEs, docs, and posts.
7. **Zero-Setup Portfolio Demo Mode** — Same Astro + React codebase builds in pure static mode (`output: 'static'`) backed by bundled fixture vaults, receipts, and before/after evidence so visitors can explore everything with no backend or GPU.

### Optional Module (Off / Collapsed by Default)
- **Local Model Test Bench (Optional):** Proxies through Astro's local server to LM Studio (`localhost:1234`), Ollama (`localhost:11434`), or any OpenAI-compatible URL *only when enabled*. If unconfigured or offline, Quire stays quiet and fully functional.

### Explicit Non-Goals (Out of Scope for V1)
- No cloud accounts, login walls, billing, or hosted backend database.
- No multi-user collaboration, team RBAC, or remote telemetry platform.
- No full CI eval suite (leave automated regression grading to tools like Promptfoo).
- No built-in model downloader, quantization manager, or GGUF runtime bundling.
- No heavy Docker/Postgres requirement or mandatory Rust/desktop toolchain.

---

## 3. Architecture & Tech Stack

One **Astro + React + TypeScript** repository supports both runtime modes cleanly via a `VaultAdapter` boundary and conditional route injection.

| Layer | Choice | Why |
|---|---|---|
| **Web / Backend Framework** | **Astro** (`@astrojs/node` standalone for local mode; static build for Demo Mode) | Unified TS repo: native Node FS/Git/symlinks/SSE endpoints locally + zero-server static export for portfolio demo |
| **Interactive UI Islands** | **React + TypeScript** (`@astrojs/react`) | Full 3-pane workspace rendered as client islands inside Astro pages |
| **Styling & Motion** | Tailwind CSS + Framer Motion | Crisp dark Linear-style craft, smooth timeline scrubbing & diff transitions |
| **Local FS / Watch / Symlinks** | Node `node:fs/promises` + file watcher (`chokidar` or `node:fs.watch`) | Direct vault editing, safe symlink inspection/ops, SSE live reload on external edits |
| **Git Integration** | `node:child_process` (`execFile("git", ...)`) | Zero shell interpolation, native `git log --follow`, `show`, `status`, `commit`, `init` |
| **Schema Validation** | `zod` | Strict runtime validation for API payloads, YAML sidecars, Recipes, and Receipts |
| **Editor** | CodeMirror 6 | Fast Markdown editing with custom `{{variable}}` chip/highlight decorations |
| **Diff Engine** | Word-level diff (`diff` / `diff-match-patch`) | Readable inline word additions/deletions instead of noisy line-only Git diffs |
| **Audit Engine** | Deterministic TS helpers (`src/core/audit.ts`) | Zero-LLM cold-start budget, TF-IDF / token-overlap trigger collisions, cross-agent rule parity |
| **Card Export** | `html-to-image` (PNG) + clean SVG template | Instant client-side PNG copy or SVG download |
| **Token Counting** | Pluggable estimator (exact tokenizer where bundled, clearly labeled approx fallback) | Honest budget numbers without bloating client bundles |
| **Optional LLM Proxy** | Astro server SSE stream route | Bypasses browser CORS cleanly for LM Studio / Ollama; lazy/disabled by default |

### Dual-Mode Build Wiring (Astro Config Strategy)

- **Local Server Mode (`QUIRE_MODE=local`):** Runs Astro with `@astrojs/node` (standalone mode, `output: 'server'`), injecting backend API routes from `src/server/routes/` via a small Astro integration (`injectRoute` in `astro:config:setup`). Frontend uses `HttpVaultAdapter` calling `/api/*`.
- **Static Demo Mode (`QUIRE_MODE=demo`):** Builds with `output: 'static'` and **no server adapter**; API routes are not injected at all. Frontend uses `DemoSnapshotAdapter` backed by bundled JSON fixtures and sample evidence assets.

### Localhost Security Invariants (Mandatory for Astro Backend)

Because Quire runs a local Node HTTP server that can write files and create symlinks, enforce these rules in server middleware:

1. **Loopback bind only:** Always bind to `127.0.0.1` (never `0.0.0.0`).
2. **CSRF / Origin / Session token guard:** Reject mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) whose `Origin` / `Host` is not the local Quire origin or that lack the per-launch session token injected into the initial Astro page / local CLI boot URL. Prevents drive-by browser tabs or DNS rebinding from touching files.
3. **Path containment:** Canonicalize (`fs.realpath` / `path.resolve`) every requested entry ID, evidence path, and symlink destination and verify it stays strictly inside the configured vault root or explicit user-configured target directories. Reject `..` traversal outright.
4. **No shell execution:** Invoke `git` exclusively via `execFile("git", [...args], { cwd: vaultRoot })` with an allowlist of subcommands (`status`, `log`, `show`, `add`, `commit`, `init`).
5. **Upload caps:** Limit `.quire/evidence/` uploads to strict file-size caps and safe types (`text/plain`, `text/markdown`, `image/png`, `image/jpeg`, `image/webp`); never execute or render raw user HTML/SVG inline.
6. **Zero secret persistence:** Never write API keys, bearer tokens, or auth headers into `.quire/` YAML/JSON files.

### Runtime Adapter Boundary

```ts
export type AgentTarget = "claude" | "codex" | "agy" | "cursor";

export interface VaultAdapter {
  mode: "astro-local" | "demo-readonly";
  listEntries(): Promise<VaultEntry[]>;
  readEntry(id: string): Promise<EntryDocument>;
  writeEntry(id: string, content: string, expectedMtimeMs?: number): Promise<void>;
  getRevisions(id: string): Promise<Revision[]>;
  getRevisionContent(id: string, sha: string): Promise<string>;
  createSnapshot(id: string, message: string): Promise<Revision>;
  readSidecar(id: string): Promise<EntrySidecar>;
  writeSidecar(id: string, sidecar: EntrySidecar): Promise<void>;
  listRecipes(): Promise<Recipe[]>;
  saveRecipe?(recipe: Recipe): Promise<void>;
  listReceipts(filter?: { entryId?: string; recipeId?: string }): Promise<UsageReceipt[]>;
  createReceipt?(receipt: Omit<UsageReceipt, "id" | "created_at">): Promise<UsageReceipt>;
  listEvidence(entryId: string): Promise<EvidenceItem[]>;
  uploadEvidence?(item: EvidenceUpload): Promise<EvidenceItem>;
  inspectTargets(id?: string): Promise<TargetLinkStatus[]>;
  syncTarget?(id: string, target: AgentTarget, scope: "global" | "project"): Promise<void>;
  runAudit(target?: AgentTarget): Promise<AuditReport>;
  subscribeChanges?(onEvent: (ev: VaultWatchEvent) => void): () => void;
  // Optional: only active when user enables local_runner in .quire/config.yaml
  runModel?(req: ModelRunRequest): AsyncIterable<ModelStreamEvent>;
}
```

### Astro API Route Surface (`src/server/routes/` — injected in local mode only)

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/health` | Mode, vault root name, Git status, optional local runner flag |
| `GET` | `/api/vault` | List all skills, rules, prompts, link summary, and dirty status |
| `GET` / `PUT` | `/api/entries?id=<path>` | Read or write pure Markdown file (`expectedMtimeMs` guards external edits) |
| `GET` | `/api/revisions?id=<path>` | `git log --follow` timeline + pinned note/evidence markers |
| `GET` | `/api/revisions/content?id=<path>&sha=<sha>` | Historical content via `git show` |
| `POST` | `/api/snapshots` | Stage & commit safe forward snapshot (`quire(<entry>): ...`) |
| `GET` / `PUT` | `/api/sidecar?id=<path>` | Read/write `.quire/notes/` and `.quire/cases/` |
| `GET` / `POST` / `PUT` | `/api/recipes` | List, create, or update composed Recipes |
| `GET` / `POST` | `/api/receipts` | List or append immutable Usage Receipts pinning component SHAs |
| `GET` / `POST` | `/api/evidence` | List or upload Before/After Evidence artifacts under `.quire/evidence/` |
| `GET` | `/api/evidence/file?path=<rel>` | Stream validated evidence artifact (images/text with safe headers) |
| `GET` | `/api/targets` | Inspect symlink/drift state across Claude Code, Codex, `agy`, Cursor |
| `POST` | `/api/targets/sync` | Safe link/unlink with explicit backup confirmation for non-symlinks |
| `GET` | `/api/audit?target=<agent>` | Deterministic cold-start budget, trigger collisions, rule parity |
| `GET` | `/api/events` | SSE stream emitting external file/Git changes |
| `POST` | `/api/local-run` | Optional SSE proxy to LM Studio / Ollama / OpenAI-compatible server |

> **Why query params (`?id=...`) instead of catch-all path segments?** Entry IDs contain `/` and `.md`/`.mdc` extensions; query params avoid URL-encoding quirks across Node, Astro, and Windows paths.

---

## 4. On-Disk Vault Schema (Source of Truth)

**Critical design rule:** Never pollute `SKILL.md`, `CLAUDE.md`, `AGENTS.md`, Antigravity rules, or Cursor `.mdc` files with Quire metadata, receipts, or notes. Agents inject these files directly into context, so extra YAML keys waste tokens or trip strict parsers. Keep agent files **100% pure** and put all Quire state inside `.quire/`.

### Default Vault Directory Layout

```text
my-agent-vault/
├── skills/
│   └── strict-json-review/
│       └── SKILL.md                          # Pure standard skill (Git-tracked)
├── rules/
│   ├── claude/
│   │   └── CLAUDE.md                         # Standing instructions for Claude Code
│   ├── codex/
│   │   └── AGENTS.md                         # Standing instructions for Codex
│   ├── agy/
│   │   └── rules.md                          # Antigravity (agy) rules
│   └── cursor/
│       └── core-conventions.mdc              # Cursor rule file (format preserved as-is)
├── prompts/
│   ├── debug-minimal-repro.md                # Reusable {{variable}} prompt template
│   └── pr-review-strict.md
├── .quire/
│   ├── config.yaml                           # Target paths, budgets, optional local runner (Git-tracked)
│   ├── recipes/
│   │   └── pr-review-strict.yaml             # Composed prompt + skills + active rules (Git-tracked)
│   ├── receipts/
│   │   └── 2026-12-28T15-10-00-pr-review.yaml  # Immutable SHA-pinned usage receipts (Git-tracked)
│   ├── notes/
│   │   └── skills__strict-json-review.yaml   # Pinned per-agent commit notes (Git-tracked)
│   ├── cases/
│   │   └── prompts__pr-review-strict.yaml    # Saved {{variable}} fills (Git-tracked)
│   ├── evidence/
│   │   └── skills__strict-json-review/       # Before/after diffs, snippets, PNG/WebP (Git-tracked or LFS)
│   │       ├── meta.yaml
│   │       ├── 4c2be11-before.txt
│   │       └── a91f30c-after.txt
│   └── runs/                                 # Optional local LLM test traces (gitignored by default)
└── .gitignore                                # Ignores .quire/runs/ by default
```

### Pure `SKILL.md` Example

```markdown
---
name: strict-json-review
description: Audit a JSON extraction prompt against edge cases and return concise, actionable fixes without rewriting unrelated rules.
---

Review the prompt and sample output below for schema drift, ambiguous constraints, and conflicting instructions.

Target schema:
{{schema}}

Prompt under review:
{{prompt}}

Observed failure output:
{{output}}

Respond with:
1. Root cause (max 2 sentences).
2. Minimal diff to apply to the prompt.
3. One edge case that could still break.
```

### Composed Recipe (`.quire/recipes/<name>.yaml`)

```yaml
id: pr-review-strict
title: "Strict PR Review Stack"
default_agent: claude          # claude | codex | agy | cursor
prompt: prompts/pr-review-strict.md
skills:
  - skills/strict-json-review/SKILL.md
rules:
  claude: [rules/claude/CLAUDE.md]
  codex: [rules/codex/AGENTS.md]
  agy: [rules/agy/rules.md]
  cursor: [rules/cursor/core-conventions.mdc]
dispatch_mode: reference       # reference | inline
```

- **Reference mode:** Copies the filled prompt plus explicit references to linked skills/rules (low token duplication when already symlinked in the target agent).
- **Inline mode:** Bundles the filled prompt together with skill bodies so it works immediately even inside an agent or session where symlinks aren't set up yet.

### Usage Receipt (`.quire/receipts/<timestamp>-<slug>.yaml`)

```yaml
id: 2026-12-28T15-10-00-pr-review
created_at: "2026-12-28T15:10:00Z"
recipe_id: pr-review-strict
agent: claude                  # claude | codex | agy | cursor | local
model_label: "opus"            # Optional free-text tag entered by user
prompt:
  id: prompts/pr-review-strict.md
  sha: a91f30c
skills_used:
  - id: skills/strict-json-review/SKILL.md
    sha: 7e2b910
rules_active:
  - id: rules/claude/CLAUDE.md
    sha: 41dc8a2
combined_tokens_est: 1240
outcome: pass                  # pass | warning | regression
note: "Caught silent null fallback on first pass."
```

### Before/After Evidence Metadata (`.quire/evidence/<entry-key>/meta.yaml`)

```yaml
entry_id: skills/strict-json-review/SKILL.md
items:
  - id: ev-001
    title: "Stopped rewriting unrelated constraints"
    agent: claude
    before_sha: 4c2be11
    before_file: 4c2be11-before.txt
    before_kind: text          # text | diff | image
    after_sha: a91f30c
    after_file: a91f30c-after.txt
    after_kind: text
    caption: "Trimmed trigger description + added minimal-diff rule."
```

### Agent Target & Budget Configuration (`.quire/config.yaml`)

```yaml
server:
  host: "127.0.0.1"
  port: 4321

targets:
  claude:
    label: "Claude Code"
    skills_dir: "~/.claude/skills"
    rules_file: "./CLAUDE.md"
  codex:
    label: "Codex"
    skills_dir: "~/.agents/skills"
    rules_file: "./AGENTS.md"
  agy:
    label: "Antigravity"
    # Set exact local/project paths used on your machine
    skills_dir: ""
    rules_file: ""
  cursor:
    label: "Cursor"
    # Set exact project/global paths used on your machine
    skills_dir: ""
    rules_dir: "./.cursor/rules"

budgets:
  always_on_rules_warn: 2000      # Total tokens loaded every session
  skill_description_warn: 80      # Per-skill frontmatter description
  skill_body_warn: 1500           # Per-skill body
  collision_similarity_warn: 0.45 # Normalized TF-IDF / token overlap threshold

# Optional — omit or leave enabled: false when not testing locally
local_runner:
  enabled: false
  presets:
    - label: "LM Studio"
      base_url: "http://localhost:1234/v1"
    - label: "Ollama"
      base_url: "http://localhost:11434/v1"
```

---

## 5. Cold-Start Budget & Collision Inspector (`src/core/audit.ts`)

100% deterministic TypeScript — runs identically in local Astro mode **and** static Demo Mode with zero LLM calls:

1. **Always-On Cold-Start Tax (per agent & project)**
   - Sums tokens for all standing rule files active for the selected agent (`CLAUDE.md`, `AGENTS.md`, `agy` rules, Cursor `.mdc`) **plus** the frontmatter `description` tokens of every skill linked into that agent.
   - Displays a segmented horizontal budget bar breaking down *Rules vs. Skill Descriptions* and flags files pushing over configured thresholds.
2. **Trigger Collision Detector**
   - Tokenizes every `SKILL.md` `description` (lowercasing, stopword filtering, light stemming) and computes pairwise cosine similarity over TF-IDF vectors (plus shared bigrams).
   - Flags pairs exceeding `collision_similarity_warn` with exact overlapping trigger terms so you disambiguate routing before an agent triggers the wrong skill.
3. **Cross-Agent Rule Parity**
   - Groups normalized rule sections across `CLAUDE.md`, `AGENTS.md`, `agy`, and Cursor `.mdc` files.
   - Surfaces concise parity indicators (*"Present in Claude & Codex, missing in Cursor"*) so updates don't silently leave one tool behind.

---

## 6. Optional Local Model Runner Contract

Strictly secondary — **never blocks startup, editing, scrubbing, auditing, syncing, receipt logging, or copying.**

- **When disabled (default):** Right drawer focuses on `Compose & Copy`, `Receipts`, and `Target Sync`. A quiet `Local Test` tab lets users opt in anytime.
- **When enabled:** Frontend posts to Astro's `POST /api/local-run`, which streams SSE from LM Studio, Ollama, or a custom OpenAI-compatible localhost URL (avoiding browser CORS issues).
  - Streams tokens incrementally, tracks client-side **TTFT**, **total elapsed ms**, and **approx tok/s**.
  - Folds `<think>...</think>` blocks behind a collapsible toggle.
  - Fails softly with a non-blocking banner + `"Retry"` / `"Load last trace"` if the local server is down.
  - Optional saved traces write to gitignored `.quire/runs/` and can be linked directly into a Usage Receipt with `agent: "local"`.

---

## 7. UI Layout & Core User Flows

### Workspace Layout (3-Pane Desktop-First)

| Pane | Width | Contents |
|---|---|---|
| **Left Sidebar** | Collapsible (~250px) | Search + filters (`All`, `Recipes`, `Skills`, `Rules`, `Prompts`, agent pills: `Claude`, `Codex`, `agy`, `Cursor`), **Audit Alert Pill** (cold-start tax + collision count), symlink status dots, `+ New` menu, vault switcher |
| **Center Canvas** | Flexible (primary) | Entry/Recipe header, target link badges (`C` `X` `A` `Cu`), live **Token Cost Pill** (always-on vs. description vs. body), **Revision Scrubber** timeline bar, mode toggle (`Edit` / `Diff` / `Evidence` / `Split Compare`), CodeMirror 6 editor with highlighted `{{var}}` chips, inline pinned note card + **Before/After Evidence** drawer for selected commit |
| **Right Drawer** | Resizable (~390px) | **Tab 1 — `Use & Bundle` (default):** attached skills & active rules checkboxes (when editing/running a Recipe), detected `{{variable}}` chips, `Reference` / `Inline` dispatch toggle, combined token total, one-click **Copy Stack**, **Log Receipt** quick button. **Tab 2 — `Sync & Notes`:** target symlink matrix, pinned per-agent notes, recent receipts pinning this entry. **Tab 3 — `Audit`:** cold-start budget bar, collision pairs, rule parity. **Tab 4 — `Local Test` (optional):** LM Studio / Ollama runner |

### Signature Interactions
- **Revision Scrubber + Evidence Pair:** Dragging across commits from `git log --follow -- <path>` smoothly animates inline word diffs. Commits with pinned notes display agent-colored dots; commits with attached **Before/After Evidence** show a compact paperclip/compare pip — clicking it opens the side-by-side output jump right underneath the diff.
- **Recipe Copy → Instant Receipt Prompt:** Clicking **Copy Stack** copies the filled prompt (+ references or inline skill bodies) and shows a lightweight non-blocking toast: *Copied 1,240 est. tok · Log receipt for Claude?* — one click pins every exact SHA to `.quire/receipts/` once you know whether the run passed or regressed.
- **External Edit Safety:** SSE watch events detect edits made in Claude Code, Codex, Antigravity, Cursor, or terminal `git pull`. Displays a non-destructive reload toast and uses `expectedMtimeMs` on `PUT /api/entries` to refuse silent overwrites.
- **Safe Symlink Controls:** Displays exact `source → destination` paths before linking and refuses to replace a regular (non-symlink) file without explicit backup confirmation.
- **Card Export Modal:** Switch between **Prompt Diff Card** and **Stack / Recipe Card** across Carbon Dark, Slate Mono, and Warm Paper themes; toggle agent badges, version SHAs, combined cold-start tokens, and evidence summary; export 2x PNG or clean SVG.
- **Keyboard Shortcuts:**
  - `Cmd/Ctrl + K` — Quick open Recipe / skill / rule / prompt
  - `Cmd/Ctrl + Shift + C` — Copy rendered prompt / Recipe stack
  - `Cmd/Ctrl + Shift + L` — Open quick Log Receipt modal
  - `Cmd/Ctrl + Enter` — Run active prompt in optional Local Test tab (when enabled)
  - `[` / `]` — Step backward / forward on the Revision Scrubber
  - `Cmd/Ctrl + D` — Toggle word diff overlay
  - `Cmd/Ctrl + S` — Save file (`Shift+S` saves + creates Git snapshot commit)
  - `Cmd/Ctrl + Shift + E` — Open Card Exporter

---

## 8. Git Mechanics (Safe by Default)

- **Never rewrite history:** No force pushes, silent rebases, or mutating existing commits.
- **Restore flow:** *"Restore this revision"* loads the selected commit's content as a forward working edit (creating a new commit on snapshot) — older SHAs stay valid for every existing Receipt and Evidence item.
- **Snapshot messages:** `Save Snapshot` prompts for an optional one-line note, defaulting to `quire(<entry>): update content`.
- **Dirty indicator:** Amber dot next to `HEAD` on the scrubber flags uncommitted edits — Receipts created while dirty record `"sha": "dirty:<base-sha7>"` so you always know exact state.
- **Zero-Git fallback:** Folders without `.git` still support browsing, editing, Recipes, Audit, syncing, and copying — with a quiet *"Initialize Git to enable Revision Scrubber & SHA-pinned Receipts"* banner.

---

## 9. Suggested App Repository Structure

```text
quire/
├── BACKBONE.md
├── package.json
├── astro.config.mjs                    # Switches local (@astrojs/node + injectRoute) vs. static demo
├── src/
│   ├── pages/
│   │   └── index.astro                 # Shell page mounting React workspace island + boot config
│   ├── layouts/
│   │   └── Base.astro
│   ├── server/                         # Local-mode Node backend (excluded in demo static build)
│   │   ├── integration.ts              # Astro integration injecting /api/* routes when QUIRE_MODE=local
│   │   ├── security.ts                 # Loopback check, Origin/session-token guard, realpath containment
│   │   ├── fs-ops.ts                   # Read/write w/ mtime guard, safe symlinks, evidence upload, watcher
│   │   ├── git-ops.ts                  # execFile("git") wrappers (log/show/status/commit/init)
│   │   ├── proxy.ts                    # Optional SSE proxy to LM Studio / Ollama
│   │   └── routes/                     # Astro APIRoute handlers (vault, entries, recipes, receipts, etc.)
│   ├── adapters/
│   │   ├── types.ts                    # VaultAdapter, Recipe, UsageReceipt, EvidenceItem, AuditReport
│   │   ├── http-adapter.ts             # Calls Astro /api/* endpoints + SSE /api/events
│   │   └── demo-adapter.ts             # Static read-only fixture loader
│   ├── core/
│   │   ├── frontmatter.ts              # Pure SKILL.md / .mdc YAML parser & round-trip serializer
│   │   ├── variables.ts                # {{var}} extractor & deterministic renderer
│   │   ├── recipes.ts                  # Reference / Inline bundle composer + combined token count
│   │   ├── diff.ts                     # Word-level diff wrapper
│   │   ├── tokens.ts                   # Token estimator + always-on vs. body breakdown
│   │   ├── audit.ts                    # Cold-start budget, TF-IDF collision check, rule parity
│   │   ├── targets.ts                  # Target mapping & link/drift classification
│   │   └── optional-llm-client.ts      # Lazy SSE client for optional Local Test tab
│   ├── components/
│   │   ├── Workspace.tsx               # Top-level React island
│   │   ├── Sidebar/
│   │   ├── Editor/
│   │   ├── Scrubber/                   # Timeline + agent-colored note dots + evidence pips
│   │   ├── DiffView/
│   │   ├── EvidencePanel/              # Side-by-side before/after diff, snippet, or image compare
│   │   ├── RightDrawer/                # Use & Bundle | Sync & Notes | Audit | Optional Local Test
│   │   └── CardExporter/               # Prompt Diff Card & Stack Card PNG/SVG exporter
│   ├── demo-fixtures/                  # Realistic multi-agent vault, recipes, receipts, evidence
│   └── styles/
└── tests/
    ├── frontmatter.test.ts
    ├── variables.test.ts
    ├── recipes.test.ts
    ├── audit.test.ts
    ├── security.test.ts                # Path traversal, Origin/token rejection, git arg safety
    └── diff.test.ts
```

---

## 10. Build Roadmap

### Phase 0 — Fixture Vault & Core Spec (Half day)
- Build realistic fixture data: shared `SKILL.md` skills (including 1 deliberate trigger-collision pair so Audit shines immediately), `CLAUDE.md` / `AGENTS.md` / `agy` / Cursor `.mdc` rules (with 1 minor parity gap), 1 composed Recipe, 2 sample Usage Receipts, and 2 Before/After Evidence pairs across 6–8 revisions.
- Freeze schemas in `zod` + write unit tests for `frontmatter.ts`, `variables.ts`, `recipes.ts`, `audit.ts`, and `diff.ts`.

### Phase 1 — Core Scrubber, Recipes & Audit Demo (Weekend 1)
- Scaffold Astro + `@astrojs/react` + Tailwind + Framer Motion with `QUIRE_MODE=demo` static output first.
- Ship 3-pane workspace: sidebar filters, CodeMirror 6 editor with `{{var}}` chips, Revision Scrubber with **Before/After Evidence** panel, **Use & Bundle** drawer (`Reference` / `Inline` copy), and **Audit** tab (cold-start budget, collisions, rule parity).
- **Milestone:** Immediately deployable as a live, interactive zero-GPU portfolio preview.

### Phase 2 — Astro Local Backend, Git, Receipts & Safe Symlinks (Weekend 2)
- Add `@astrojs/node` standalone mode + `src/server/integration.ts` injecting `/api/*` only when `QUIRE_MODE=local`.
- Implement `security.ts` (loopback, session token, Origin check, `realpath` containment + unit tests), `fs-ops.ts` (read/write w/ `expectedMtimeMs`, safe symlinks, evidence upload, SSE watcher), and `git-ops.ts` (`execFile`).
- Wire `.quire/recipes/`, `.quire/receipts/` (Copy → Log Receipt toast), `.quire/notes/`, `.quire/cases/`, and `.quire/evidence/` persistence.
- **Milestone:** Everyday local daily-driver for Claude Code, Codex, Antigravity, and Cursor — zero local LLM required.

### Phase 3 — Stack Card Exporter, Optional Local Runner & Ship (Weekend 3)
- Build PNG/SVG **Prompt Diff Card** + **Stack Card** exporter and side-by-side Compare Mode (Commit A vs. Commit B, or `CLAUDE.md` vs. `AGENTS.md`).
- Add opt-in **Local Test** tab routed through `POST /api/local-run` (LM Studio / Ollama / OpenAI-compatible SSE + `<think>` folding + optional traces linked to Receipts).
- Add a clean `bin/quire` launcher script (`quire open <vault-path>`) that binds `127.0.0.1`, generates the session token, opens the browser, and prints the local URL.
- Deploy static Demo Mode on your portfolio domain + record a crisp 15-second launch loop (audit collision → scrub v2→v4 + evidence jump → copy Recipe stack → log receipt → export Stack Card).

### Phase 4 — Post-V1 Extensions
- Shareable **Stack Packs** (bundle related skills + rules + starter prompts to apply to any repo in one click).
- Lightweight local usage tracking + **Prompt → `SKILL.md` promotion** + stale/unused skill alerts (with optional transcript paste/import to check real skill triggers).
- **Portability linting** inside CodeMirror (flagging tool names, slash commands, or absolute paths tied to only one agent).
- Optional native desktop shell wrapper (Tauri/webview) or global quick-launcher hotkey over the same Astro app if OS-level integration is later wanted.
- Optional LM Studio `/v1/responses` toggle for reasoning traces and token `logprobs` inside the Local Test tab.

---

## 11. First 5 Concrete Tasks to Execute

1. **Scaffold Astro repo:** Astro + `@astrojs/react` + Tailwind + Framer Motion + `zod` + Vitest, with `QUIRE_MODE=demo|local` switching in `astro.config.mjs`.
2. **Write pure core helpers + tests:** `frontmatter.ts`, `variables.ts`, `recipes.ts`, `diff.ts`, and `audit.ts` (budget + TF-IDF collision + rule parity).
3. **Create `demo-fixtures/`:** Real multi-agent vault with 6+ revisions, pinned agent notes, 1 composed Recipe, sample Receipts, 2 Before/After Evidence pairs, and 1 deliberate collision/parity example.
4. **Build UI on `DemoSnapshotAdapter`:** 3-pane workspace, Scrubber + Evidence panel, Use & Bundle drawer, and Audit tab until the demo feels snappy and self-explanatory.
5. **Build `src/server/`:** `security.ts` (with traversal & CSRF tests) → `git-ops.ts` → `fs-ops.ts` → injected Astro API routes → `HttpVaultAdapter` → `bin/quire` CLI launcher.

---

## 12. Decisions & Open Items

- **Project name:** `Quire` *(sidecar `.quire/`, commit prefix `quire(<entry>): ...`)* — verify `.dev`/`.app` domains and GitHub/npm handles before public release.
- **Exact default paths** to pre-populate for **Antigravity (`agy`)** and **Cursor** inside `.quire/config.yaml`.
- **Token-warning thresholds** in `.quire/config.yaml` (always-on rules, skill `description`, skill body, TF-IDF collision score).
- **Binary evidence storage policy:** Plain Git inside `.quire/evidence/` vs. optional size threshold warning prompting Git LFS for larger screenshots.
- **Distribution packaging:** Run locally via `npx` / `node` CLI (`quire open <path>`) vs. shipping a bundled standalone runtime later.
