<p align="center">
  <img src="./public/logo.svg" alt="Quire logo" width="56" height="56" />
</p>

<h1 align="center">Quire</h1>

<p align="center">
  <strong>Local-first context-stack &amp; run-receipt studio for Claude Code, Codex, Antigravity (<code>agy</code>), and Cursor.</strong><br />
  Author, version, prove, audit, bundle, and sync 100% pure Markdown skills, standing rules, and prompts — manually in the studio or directly from your AI agents over MCP.
</p>

---

## Why Quire?

Daily AI coding bounces across **Claude Code, Codex, Antigravity, and Cursor**, all reading plain Markdown (`SKILL.md`, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, Cursor `.mdc`, and reusable prompts). Plain folders make Git history possible, yet break down quickly:

- **Context stacks drift:** Skills, rules, and prompts quietly diverge across project folders and agent configs.
- **No proof of improvement:** Raw `git diff` shows line edits, not whether a revision actually fixed a bug or improved output.
- **Hidden cold-start bloat & collisions:** Overlapping `SKILL.md` descriptions cause misfires and bloat always-on tokens before turn 1.
- **Nobody wants to fill forms manually:** Quire ships a **universal 18-tool read + write MCP server** so Claude Code, Codex, Antigravity, and Cursor can create skills, patch rules, attach before/after proofs, log receipts, scan project folders, and sync files directly while Quire watches disk changes live.

Every skill, rule, and prompt stays **100% pure Markdown on disk** with zero proprietary database. All Quire metadata lives cleanly inside `.quire/`.

---

## Quick Start (Local Studio)

### Prerequisites
- **Node.js 20+** (Node 22/24 recommended)
- **pnpm** (`corepack enable` or `npm i -g pnpm`)
- **Git** (optional — enables Revision Scrubber & SHA-pinned Receipts)

### 1. Install & Run Locally

```bash
git clone https://github.com/FARELNICKHOLAS/Quire.git
cd Quire
pnpm install

# Full local mode (real filesystem, Git commits, project scanner, SSE live reload)
pnpm dev:local
```

Open **`http://127.0.0.1:4321/`** (or launch against any existing vault folder with the CLI launcher):

```bash
node bin/quire.mjs open ./my-agent-vault
```

> Want to run the static read/sandbox demo mode without the local backend? Run `pnpm dev:demo`.

---

## Connect Your AI Agents via MCP (18 Read + Write Tools)

Quire includes a standalone stdio MCP server (`bin/quire-mcp.mjs`) that connects directly to your vault. Once connected, your agents can **read AND update anything inside Quire** — zero manual copy-paste or form-filling required.

### Claude Code CLI

```bash
claude mcp add --scope user quire -- node "/path/to/Quire/bin/quire-mcp.mjs" "/path/to/Quire/.quire-local-vault"
```

Or add `.mcp.json` inside your project root:

```json
{
  "mcpServers": {
    "quire": {
      "command": "node",
      "args": ["/path/to/Quire/bin/quire-mcp.mjs", "/path/to/Quire/.quire-local-vault"]
    }
  }
}
```

### Codex CLI

```bash
codex mcp add quire -- node "/path/to/Quire/bin/quire-mcp.mjs" "/path/to/Quire/.quire-local-vault"
```

### Antigravity (`agy`)

Add to `~/.gemini/antigravity/mcp_config.json`:

```json
{
  "mcpServers": {
    "quire": {
      "command": "node",
      "args": ["/path/to/Quire/bin/quire-mcp.mjs", "/path/to/Quire/.quire-local-vault"]
    }
  }
}
```

### Cursor

Add to `<your-project>/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "quire": {
      "command": "node",
      "args": ["/path/to/Quire/bin/quire-mcp.mjs", "/path/to/Quire/.quire-local-vault"]
    }
  }
}
```

> **Tip:** In Local Mode, open **Sync → Connect (MCP)** inside Quire to copy your exact OS-specific command or click **Write config** to merge Quire safely into your JSON config files.

### Example Prompts to Try Right Away

Once connected, just talk to Claude Code, Codex, Antigravity, or Cursor naturally:

- *"Create a skill in Quire called `sql-safe-migration` that checks Postgres migrations for table locks, then commit a snapshot."*
- *"Update my `strict-json-review` skill in Quire to forbid null fallbacks, and attach our before/after outputs as proof."*
- *"Load my `pr-review-strict` stack from Quire for this diff, then log a pass receipt and pin a note."*
- *"Scan my current project folder with Quire to see what skills and `.md` files are installed."*
- *"Run Quire's health audit, fix the missing rule section in Cursor rules, and sync it into this repo."*

### Full MCP Tool Surface (18 Tools)

| Area | Tools | Purpose |
|---|---|---|
| **Files & Git** | `list_library`, `get_entry`, `create_entry`, `update_entry`, `save_snapshot`, `list_revisions` | Read library, create skills/rules/prompts, apply surgical `find`/`replace` or full edits, commit forward Git snapshots, inspect commit history |
| **Proof & Memory** | `add_proof`, `list_proof`, `add_note`, `save_test_case`, `get_sidecar` | Attach Before/After Evidence pairs to the Revision Scrubber, pin agent-colored commit notes, save reusable `{{variable}}` presets |
| **Stacks & Runs** | `get_stack`, `save_stack`, `log_receipt`, `list_receipts` | Render composed stacks (`inline` or `reference`), create/update `.quire/recipes/`, log SHA-pinned receipts, inspect past runs |
| **Sync, Scan & Health** | `sync_target`, `scan_project`, `run_health_audit` | Sync/copy/symlink files into Claude/Codex/Antigravity/Cursor, scan any project folder for installed skills & `.md` docs, run deterministic audit |

---

## Using the Quire Studio

| Tab | What it does |
|---|---|
| **Library** | Edit pure Markdown in CodeMirror 6 with live `{{variable}}` chips, scrub Git history with word-level diffs and +/- sparkbars, inspect or add **Before/After Proof**, compare two files side-by-side, and export diff cards. |
| **Stacks** | Compose a reusable **Stack** (`base prompt + attached skills + active rules for your target tool`), fill `{{variables}}`, copy in **Short** (reference) or **Full** (inline) mode, optionally test against LM Studio / Ollama, log SHA-pinned **Run Receipts**, or export a **Stack Card** (2x PNG / SVG). |
| **Sync** | **Connect (MCP):** 1-click MCP setup for all 4 tools. **In Folder:** scan any project folder to read every installed skill (`.claude/skills`, `.agents/skills`, `.cursor/skills`), rule (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.cursor/rules/*.mdc`), command, and root `.md` doc — and import into Library in 1 click. **Sync Files:** safely copy or symlink vault files to project or global folders with automatic backup protection. |
| **Health** | Deterministic zero-LLM audit computing always-on cold-start token weight per agent, TF-IDF trigger overlap Venn diagrams between `SKILL.md` descriptions, and a 4-tool cross-agent rule parity matrix. |
| **Guide** | Interactive quickstart with copy-ready MCP snippets, agent prompt playbook, and keyboard shortcuts. |

### Keyboard Shortcuts
- `⌘ / Ctrl + K` — Quick open any skill, rule, prompt, or stack
- `⌘ / Ctrl + Shift + S` — Save forward Git version snapshot
- `⌘ / Ctrl + Shift + L` — Log a SHA-pinned run receipt
- `⌘ / Ctrl + Shift + E` — Export a Stack or Prompt Diff PNG / SVG card

---

## On-Disk Vault Schema

Agent files stay 100% pure Markdown; Quire metadata lives strictly inside `.quire/`:

```text
.quire-local-vault/
├── skills/<name>/SKILL.md           # Pure standard agent skills
├── rules/
│   ├── claude/CLAUDE.md             # Standing rules per tool
│   ├── codex/AGENTS.md
│   ├── agy/GEMINI.md
│   └── cursor/core-conventions.mdc
├── prompts/<name>.md                # Reusable {{variable}} prompts
└── .quire/
    ├── config.yaml                  # Targets, project folders, token budgets
    ├── recipes/<id>.yaml            # Composed context stacks
    ├── receipts/<ts>-<slug>.yaml    # Immutable SHA-pinned run receipts
    ├── notes/<entry>.yaml           # Pinned commit notes
    ├── cases/<entry>.yaml           # Saved {{variable}} presets
    ├── evidence/<entry>/meta.yaml   # Before/after proof pairs
    └── runs/                        # Optional local LLM test traces (gitignored)
```

---

## Deploying Privately on Vercel

Quire builds as a static Astro app (`pnpm build:demo`) with an optional **server-side private login gate** (`middleware.ts`, `api/auth/login.ts`, `api/auth/logout.ts`, `src/pages/login.astro`) using Web Crypto HMAC-SHA256 `HttpOnly` cookies — zero database required.

1. Import this repository into Vercel (framework **Astro**, build command `pnpm build`, output `dist`).
2. Add these encrypted Environment Variables in **Vercel Project → Settings → Environment Variables**:
   - `QUIRE_USERNAME` — Your private studio username
   - `QUIRE_PASSCODE` — Your private studio passcode
   - `QUIRE_AUTH_SECRET` — A random 32+ character hex string for signing session cookies
3. *(Optional)* Attach a custom subdomain (e.g. `quire.yourdomain.com`) under **Settings → Domains** and add the CNAME record Vercel assigns at your DNS provider.

> On `127.0.0.1` (`pnpm dev:local`), the Vercel login gate is inactive so local editing stays instant.

---

## Scripts & Development

```bash
pnpm dev:local       # Run local Astro server with FS, Git, SSE watcher, and /api/* routes
pnpm dev:demo        # Run static demo sandbox mode
pnpm build:demo      # Build static bundle (default for Vercel)
pnpm build:local     # Build standalone Node server (@astrojs/node)
node scripts/build-mcp.mjs  # Re-bundle bin/quire-mcp.mjs from src/server/mcp-cli.ts
pnpm test            # Run full Vitest suite (core, audit, security, auth, MCP)
pnpm typecheck       # Run astro check && tsc --noEmit
```

### Security Model (Local Mode)
- Loopback-only bind (`127.0.0.1`, never `0.0.0.0`).
- Origin + per-launch `X-Quire-Token` CSRF guard on all mutating `/api/*` requests.
- `fs.realpath` containment rejecting `..` path traversal.
- `execFile("git", ...)` with strict subcommand allowlist (zero shell interpolation).
- Secret-pattern detection blocking API keys or bearer tokens from being saved in `.quire/`.
