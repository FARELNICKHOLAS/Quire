<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/readme-hero-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./public/readme-hero-light.svg" />
  <img alt="Quire — One Markdown library for every AI agent" src="./public/readme-hero-dark.svg" width="100%" />
</picture>

<br />

## 1. Run locally

```bash
git clone https://github.com/FARELNICKHOLAS/Quire.git
cd Quire
pnpm install
pnpm dev:local
```

Open **`http://127.0.0.1:4321`** (or pass any vault folder with `node bin/quire.mjs open ./my-vault`).

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/readme-flow-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./public/readme-flow-light.svg" />
  <img alt="Connect once, ask your agent, inspect in Quire" src="./public/readme-flow-dark.svg" width="100%" />
</picture>

<br />

## 2. Connect your agent (MCP)

Quire ships a standalone stdio MCP server (`bin/quire-mcp.mjs`). Connect once and your agents can read, edit, prove, scan, bundle, and sync everything inside Quire directly.

**Claude Code CLI**
```bash
claude mcp add --scope user quire -- node "/path/to/Quire/bin/quire-mcp.mjs" "/path/to/Quire/.quire-local-vault"
```

**Codex CLI**
```bash
codex mcp add quire -- node "/path/to/Quire/bin/quire-mcp.mjs" "/path/to/Quire/.quire-local-vault"
```

<details>
<summary><strong>Antigravity (<code>~/.gemini/antigravity/mcp_config.json</code>) &amp; Cursor (<code>.cursor/mcp.json</code>)</strong></summary>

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

</details>

> Or open **Sync → Connect (MCP)** inside Quire to copy your exact local paths or write config files in one click.

---

## 3. Just tell your agent

No manual forms needed. Say any of these directly inside Claude Code, Codex, Antigravity, or Cursor:

| Goal | Say this |
|---|---|
| **Create a skill** | *"Create a skill in Quire called `api-error-guard` with strict Zod checks and save a snapshot."* |
| **Edit + add proof** | *"Update `strict-json-review` in Quire to forbid null fallbacks, then attach our before and after outputs as proof."* |
| **Scan your repo** | *"Scan this project folder with Quire and show me every installed skill and `.md` file."* |
| **Run stack + log** | *"Load my `pr-review-strict` stack from Quire on this diff, then log a pass receipt and pin a note."* |
| **Fix & sync rules** | *"Run Quire health audit, copy the missing rule section into Cursor rules, and sync it to this folder."* |

---

## 4. Studio at a glance

| Tab | What it gives you |
|---|---|
| **Library** | Pure Markdown editor (CodeMirror 6 + `{{var}}` chips), Git word-diff scrubber, Before/After Proof, side-by-side Compare, Diff Card export |
| **Stacks** | Bundle `prompt + skills + active rules` per tool, Short/Full copy, optional local model test (LM Studio / Ollama), SHA-pinned Run Receipts, Stack Card export |
| **Sync** | **Connect (MCP)** for all 4 tools, **In Folder** scanner for installed `.claude/` / `.agents/` / `.cursor/` skills and root `.md` docs (with 1-click import), **Sync Files** copy/symlink matrix |
| **Health** | Deterministic cold-start token weight per tool, TF-IDF skill trigger overlap Venn diagram, 4-tool rule coverage matrix |
| **Guide** | Interactive quickstart, prompt playbook, and shortcuts |

**Shortcuts:** `⌘/Ctrl + K` Quick open · `⌘/Ctrl + Shift + S` Save version · `⌘/Ctrl + Shift + L` Log receipt · `⌘/Ctrl + Shift + E` Export card

---

## 5. All 18 MCP tools

| Group | Tools |
|---|---|
| **Files & Git** | `list_library`, `get_entry`, `create_entry`, `update_entry`, `save_snapshot`, `list_revisions` |
| **Proof & Memory** | `add_proof`, `list_proof`, `add_note`, `save_test_case`, `get_sidecar` |
| **Stacks & Runs** | `get_stack`, `save_stack`, `log_receipt`, `list_receipts` |
| **Sync & Health** | `sync_target`, `scan_project`, `run_health_audit` |

---

## 6. Deploy privately on Vercel

Quire builds statically (`pnpm build`) with a built-in server-side login gate (`middleware.ts` + `api/auth/login.ts`) using Web Crypto HMAC `HttpOnly` cookies.

1. Import this repo in Vercel (Framework: **Astro**, Output: `dist`).
2. Add three encrypted Environment Variables in **Settings → Environment Variables**:
   - `QUIRE_USERNAME`
   - `QUIRE_PASSCODE`
   - `QUIRE_AUTH_SECRET` (random 32+ char hex string)
3. *(Optional)* Add a subdomain under **Settings → Domains** and point its `CNAME` record at Vercel.

<details>
<summary><strong>Vault layout &amp; development scripts</strong></summary>

```text
.quire-local-vault/
├── skills/<name>/SKILL.md        # 100% pure Markdown
├── rules/{claude,codex,agy,cursor}/
├── prompts/<name>.md
└── .quire/{config.yaml,recipes/,receipts/,notes/,cases/,evidence/}
```

```bash
pnpm dev:local               # Local studio (127.0.0.1:4321) with FS, Git, SSE watcher
pnpm dev:demo                # Static sandbox preview
pnpm build                   # Static production build
node scripts/build-mcp.mjs   # Re-bundle bin/quire-mcp.mjs
pnpm test && pnpm typecheck  # 35 Vitest specs + astro check
```

</details>
