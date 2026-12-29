import {
  ALL_AGENT_TARGETS,
  RecipeSchema,
  UsageReceiptSchema,
  type AgentTarget,
  type AuditReport,
  type CreateEntryInput,
  type EntryDocument,
  type EntrySidecar,
  type EvidenceItem,
  type EvidenceUpload,
  type ProjectInstalledFile,
  type ProjectScanResult,
  type QuireConfig,
  type Recipe,
  type Revision,
  type TargetLinkStatus,
  type UsageReceipt,
  type VaultAdapter,
  type VaultEntry,
  type VaultWatchEvent,
} from "./types";
import { runVaultAudit } from "../core/audit";
import { getFrontmatterString, parseFrontmatter } from "../core/frontmatter";
import { buildTargetLinkStatuses } from "../core/targets";
import { analyzeEntryTokens } from "../core/tokens";
import {
  createInitialDemoFixture,
  type DemoVaultFixture,
  type FixtureEntry,
} from "../demo-fixtures/vault";

function syntheticSha(seed: string): string {
  // Deterministic 12-char hex digest for clean in-memory Demo Mode snapshots
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
  return hex;
}

function buildEntryTemplate(input: CreateEntryInput): { id: string; title: string; content: string } {
  const safeSlug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "") || "untitled";

  if (input.kind === "skill") {
    const id = `skills/${safeSlug}/SKILL.md`;
    const title = input.title?.trim() || safeSlug;
    const content =
      input.content ??
      `---\nname: ${safeSlug}\ndescription: Describe the narrow trigger condition and exact output contract for ${safeSlug}.\n---\n\nFollow these steps when \`${safeSlug}\` is active:\n\n1. Inspect {{input}} carefully.\n2. Keep changes minimal and verifiable.\n`;
    return { id, title, content };
  }

  if (input.kind === "rule") {
    const owner = input.agentOwner ?? "claude";
    const fileName =
      owner === "claude"
        ? "CLAUDE.md"
        : owner === "codex"
        ? "AGENTS.md"
        : owner === "agy"
        ? "GEMINI.md"
        : `${safeSlug}.mdc`;
    const id = `rules/${owner}/${safeSlug === "untitled" ? fileName : `${safeSlug}${owner === "cursor" ? ".mdc" : ".md"}`}`;
    const title = input.title?.trim() || id.split("/").pop() || safeSlug;
    const content =
      input.content ??
      (owner === "cursor"
        ? `---\ndescription: "${title}"\nglobs: ["src/**/*.ts"]\nalwaysApply: true\n---\n\n## Code Style & Type Safety\n- Keep changes strict and deterministic.\n`
        : `# Standing Rules — ${title}\n\n## Code Style & Type Safety\n- Keep changes strict and deterministic.\n`);
    return { id, title, content };
  }

  const id = `prompts/${safeSlug}.md`;
  const title = input.title?.trim() || `${safeSlug}.md`;
  const content =
    input.content ??
    `Describe the task for {{target}} below.\n\nContext:\n{{context}}\n\nReturn concise, actionable findings.\n`;
  return { id, title, content };
}

/**
 * Interactive in-memory sandbox VaultAdapter for Static Demo Mode (`QUIRE_MODE=demo`).
 * Supports live editing, forward snapshots, Recipe authoring, SHA-pinned Receipts (including dirty:<sha>),
 * simulated symlink syncing, live Audit recomputation, and one-click Reset Demo.
 */
export class DemoSnapshotAdapter implements VaultAdapter {
  readonly mode = "demo-sandbox" as const;
  vaultName: string;

  private state: DemoVaultFixture;
  private mtimeMap = new Map<string, number>();
  private listeners = new Set<(ev: VaultWatchEvent) => void>();
  private snapshotCounter = 0;

  constructor(initial?: DemoVaultFixture) {
    this.state = structuredClone(initial ?? createInitialDemoFixture());
    this.vaultName = this.state.vaultName;
    this.initMtimes();
  }

  private initMtimes(): void {
    this.mtimeMap.clear();
    const now = Date.now();
    for (const entry of this.state.entries) {
      this.mtimeMap.set(entry.id, now);
    }
  }

  private emit(ev: VaultWatchEvent): void {
    for (const fn of this.listeners) {
      fn(ev);
    }
  }

  private getFixtureEntry(id: string): FixtureEntry {
    const found = this.state.entries.find((e) => e.id === id);
    if (!found) {
      throw new Error(`Entry not found in demo vault: ${id}`);
    }
    return found;
  }

  private getCurrentContent(entry: FixtureEntry): string {
    return entry.workingContent ?? entry.revisions[0]?.content ?? "";
  }

  private isDirty(entry: FixtureEntry): boolean {
    const headContent = entry.revisions[0]?.content ?? "";
    return this.getCurrentContent(entry) !== headContent;
  }

  private toVaultEntry(entry: FixtureEntry): VaultEntry {
    const content = this.getCurrentContent(entry);
    const parsed = parseFrontmatter(content);
    const tokens = analyzeEntryTokens(content);
    const head = entry.revisions[0];

    return {
      id: entry.id,
      title: entry.title,
      kind: entry.kind,
      path: entry.id,
      agentOwner: entry.agentOwner,
      description: getFrontmatterString(parsed.data, "description"),
      headSha: head?.sha ?? "0000000",
      dirty: this.isDirty(entry),
      updatedAt: head?.date ?? new Date().toISOString(),
      revisionCount: entry.revisions.length,
      evidenceCount: entry.evidence.length,
      noteCount: entry.notes.length,
      tokensTotal: tokens.total,
      tokensDescription: tokens.description,
      tokensBody: tokens.body,
      targetStates: { ...entry.targetStates },
    };
  }

  async getConfig(): Promise<QuireConfig> {
    return structuredClone(this.state.config);
  }

  async listEntries(): Promise<VaultEntry[]> {
    return this.state.entries.map((e) => this.toVaultEntry(e));
  }

  async readEntry(id: string): Promise<EntryDocument> {
    const entry = this.getFixtureEntry(id);
    return {
      id: entry.id,
      kind: entry.kind,
      content: this.getCurrentContent(entry),
      mtimeMs: this.mtimeMap.get(entry.id) ?? Date.now(),
      headSha: entry.revisions[0]?.sha ?? "0000000",
      dirty: this.isDirty(entry),
    };
  }

  async writeEntry(
    id: string,
    content: string,
    expectedMtimeMs?: number
  ): Promise<EntryDocument> {
    const entry = this.getFixtureEntry(id);
    const currentMtime = this.mtimeMap.get(id);
    if (
      expectedMtimeMs !== undefined &&
      currentMtime !== undefined &&
      expectedMtimeMs !== currentMtime
    ) {
      throw new Error(
        `Conflict: ${id} changed since last read (expected ${expectedMtimeMs}, got ${currentMtime})`
      );
    }

    entry.workingContent = content;
    const nextMtime = Date.now();
    this.mtimeMap.set(id, nextMtime);
    this.emit({ type: "entry-changed", entryId: id });
    return this.readEntry(id);
  }

  async createEntry(input: CreateEntryInput): Promise<VaultEntry> {
    const tpl = buildEntryTemplate(input);
    if (this.state.entries.some((e) => e.id === tpl.id)) {
      throw new Error(`An entry already exists at ${tpl.id}`);
    }

    const now = new Date().toISOString();
    const sha = syntheticSha(`${tpl.id}:${now}:${this.state.entries.length}`);
    const targetStates: Record<AgentTarget, "linked" | "unlinked"> = {
      claude: "unlinked",
      codex: "unlinked",
      agy: "unlinked",
      cursor: "unlinked",
    };
    if (input.kind === "rule" && input.agentOwner) {
      targetStates[input.agentOwner] = "linked";
    }

    const next: FixtureEntry = {
      id: tpl.id,
      title: tpl.title,
      kind: input.kind,
      agentOwner: input.kind === "rule" ? input.agentOwner ?? "claude" : undefined,
      targetStates,
      revisions: [
        {
          sha,
          date: now,
          author: "demo-user",
          message: `quire(${tpl.title}): initial creation`,
          content: tpl.content,
        },
      ],
      workingContent: tpl.content,
      notes: [],
      cases: [],
      evidence: [],
    };

    this.state.entries.unshift(next);
    this.mtimeMap.set(next.id, Date.now());
    this.emit({ type: "entry-changed", entryId: next.id });
    return this.toVaultEntry(next);
  }

  async getRevisions(id: string): Promise<Revision[]> {
    const entry = this.getFixtureEntry(id);
    return entry.revisions.map((rev) => {
      const noteAgents = [
        ...new Set(entry.notes.filter((n) => n.sha === rev.sha).map((n) => n.agent)),
      ];
      const evidenceIds = entry.evidence
        .filter((ev) => ev.before_sha === rev.sha || ev.after_sha === rev.sha)
        .map((ev) => ev.id);

      return {
        sha: rev.sha,
        shortSha: rev.sha.slice(0, 7),
        date: rev.date,
        author: rev.author,
        message: rev.message,
        noteAgents,
        evidenceIds,
      };
    });
  }

  async getRevisionContent(id: string, sha: string): Promise<string> {
    const entry = this.getFixtureEntry(id);
    const rev = entry.revisions.find(
      (r) => r.sha === sha || r.sha.startsWith(sha)
    );
    if (!rev) {
      throw new Error(`Revision ${sha} not found for ${id}`);
    }
    return rev.content;
  }

  async createSnapshot(id: string, message: string): Promise<Revision> {
    const entry = this.getFixtureEntry(id);
    const content = this.getCurrentContent(entry);
    const now = new Date().toISOString();
    this.snapshotCounter += 1;
    const sha = syntheticSha(`${id}:${content}:${this.snapshotCounter}:${now}`);
    const cleanMessage =
      message.trim() || `quire(${entry.title}): update content`;

    const rev = {
      sha,
      date: now,
      author: "demo-user",
      message: cleanMessage,
      content,
    };

    entry.revisions.unshift(rev);
    entry.workingContent = content;
    this.mtimeMap.set(id, Date.now());
    this.emit({ type: "git-updated", entryId: id });

    return {
      sha: rev.sha,
      shortSha: rev.sha.slice(0, 7),
      date: rev.date,
      author: rev.author,
      message: rev.message,
      noteAgents: [],
      evidenceIds: [],
    };
  }

  async readSidecar(id: string): Promise<EntrySidecar> {
    const entry = this.getFixtureEntry(id);
    return {
      entryId: entry.id,
      notes: structuredClone(entry.notes),
      cases: structuredClone(entry.cases),
    };
  }

  async writeSidecar(id: string, sidecar: EntrySidecar): Promise<void> {
    const entry = this.getFixtureEntry(id);
    entry.notes = structuredClone(sidecar.notes);
    entry.cases = structuredClone(sidecar.cases);
    this.emit({ type: "sidecar-changed", entryId: id });
  }

  async listRecipes(): Promise<Recipe[]> {
    return structuredClone(this.state.recipes);
  }

  async saveRecipe(recipe: Recipe): Promise<Recipe> {
    const validated = RecipeSchema.parse(recipe);
    const idx = this.state.recipes.findIndex((r) => r.id === validated.id);
    if (idx >= 0) {
      this.state.recipes[idx] = structuredClone(validated);
    } else {
      this.state.recipes.unshift(structuredClone(validated));
    }
    this.emit({ type: "sidecar-changed" });
    return structuredClone(validated);
  }

  async listReceipts(filter?: {
    entryId?: string;
    recipeId?: string;
  }): Promise<UsageReceipt[]> {
    return structuredClone(
      this.state.receipts.filter((rec) => {
        if (filter?.recipeId && rec.recipe_id !== filter.recipeId) return false;
        if (filter?.entryId) {
          const id = filter.entryId;
          const matches =
            rec.prompt.id === id ||
            rec.skills_used.some((s) => s.id === id) ||
            rec.rules_active.some((r) => r.id === id);
          if (!matches) return false;
        }
        return true;
      })
    );
  }

  async createReceipt(
    receipt: Omit<UsageReceipt, "id" | "created_at">
  ): Promise<UsageReceipt> {
    const created_at = new Date().toISOString();
    const slug = (receipt.recipe_id ?? receipt.prompt.id.split("/").pop() ?? "run")
      .replace(/\.md$/, "")
      .replace(/[^a-z0-9-]+/gi, "-")
      .toLowerCase();
    const id = `${created_at.slice(0, 19).replace(/:/g, "-")}-${slug}`;

    const full = UsageReceiptSchema.parse({
      ...receipt,
      id,
      created_at,
    });

    this.state.receipts.unshift(full);
    this.emit({ type: "sidecar-changed" });
    return structuredClone(full);
  }

  async listEvidence(entryId: string): Promise<EvidenceItem[]> {
    const entry = this.getFixtureEntry(entryId);
    return structuredClone(entry.evidence);
  }

  async uploadEvidence(item: EvidenceUpload): Promise<EvidenceItem> {
    const entry = this.getFixtureEntry(item.entryId);
    const created: EvidenceItem = {
      ...item,
      id: `ev-${String(entry.evidence.length + 1).padStart(3, "0")}-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
    };
    entry.evidence.unshift(created);
    this.emit({ type: "sidecar-changed", entryId: entry.id });
    return structuredClone(created);
  }

  async inspectTargets(
    id?: string,
    scope: "global" | "project" = "project"
  ): Promise<TargetLinkStatus[]> {
    if (id) {
      const entry = this.getFixtureEntry(id);
      return buildTargetLinkStatuses(
        entry.id,
        entry.kind,
        entry.targetStates,
        this.state.config,
        entry.driftReasons,
        scope
      );
    }

    const all: TargetLinkStatus[] = [];
    for (const entry of this.state.entries) {
      all.push(
        ...buildTargetLinkStatuses(
          entry.id,
          entry.kind,
          entry.targetStates,
          this.state.config,
          entry.driftReasons,
          scope
        )
      );
    }
    return all;
  }

  async syncTarget(
    id: string,
    target: AgentTarget,
    scope: "global" | "project",
    _strategy: "symlink" | "copy" = "copy"
  ): Promise<TargetLinkStatus> {
    const entry = this.getFixtureEntry(id);
    entry.targetStates[target] = "linked";
    if (entry.driftReasons) {
      delete entry.driftReasons[target];
    }
    this.emit({ type: "sidecar-changed", entryId: id });
    const statuses = await this.inspectTargets(id, scope);
    return statuses.find((s) => s.target === target)!;
  }

  async unlinkTarget(
    id: string,
    target: AgentTarget,
    scope: "global" | "project"
  ): Promise<TargetLinkStatus> {
    const entry = this.getFixtureEntry(id);
    entry.targetStates[target] = "unlinked";
    if (entry.driftReasons) {
      delete entry.driftReasons[target];
    }
    this.emit({ type: "sidecar-changed", entryId: id });
    const statuses = await this.inspectTargets(id, scope);
    return statuses.find((s) => s.target === target)!;
  }

  async setActiveProjectDir(projectDir: string): Promise<QuireConfig> {
    const clean = projectDir.trim().replace(/\\/g, "/");
    if (!clean) throw new Error("Project folder path cannot be empty");
    this.state.config.active_project_dir = clean;
    if (!this.state.config.project_dirs.includes(clean)) {
      this.state.config.project_dirs.unshift(clean);
    }
    this.emit({ type: "sidecar-changed" });
    return structuredClone(this.state.config);
  }

  async addProjectDir(projectDir: string): Promise<QuireConfig> {
    return this.setActiveProjectDir(projectDir);
  }

  async scanProject(projectDir?: string): Promise<ProjectScanResult> {
    const dir = (projectDir || this.state.config.active_project_dir || "D:/Quire").replace(
      /\\/g,
      "/"
    );
    const projectName = dir.split("/").filter(Boolean).pop() ?? "project";
    const existingTitles = new Set(
      this.state.entries.map((e) => e.title.toLowerCase())
    );

    const sampleFiles: ProjectInstalledFile[] = [
      {
        relPath: ".claude/skills/strict-json-review/SKILL.md",
        title: "strict-json-review",
        kind: "skill",
        tool: "claude",
        description: "Audit a JSON extraction prompt for null fallbacks and schema drift.",
        tokensTotal: 148,
        updatedAt: new Date().toISOString(),
        inVault: existingTitles.has("strict-json-review"),
        content: this.getCurrentContent(this.state.entries[0]),
      },
      {
        relPath: ".agents/skills/better-motion/SKILL.md",
        title: "better-motion",
        kind: "skill",
        tool: "codex",
        description: "Decides what should animate with exact duration, easing, and spring recipes.",
        tokensTotal: 420,
        updatedAt: new Date().toISOString(),
        inVault: existingTitles.has("better-motion"),
        content:
          "---\nname: better-motion\ndescription: Decides what should animate with exact duration, easing, and spring recipes.\n---\n\n# Motion\n- Press scales to 0.96 over 150ms ease-out.\n- Springs use duration with bounce: 0.\n",
      },
      {
        relPath: ".agents/skills/design-taste-frontend/SKILL.md",
        title: "design-taste-frontend",
        kind: "skill",
        tool: "agy",
        description: "Anti-slop frontend craft with visual micro-diagrams and quiet micro-interactions.",
        tokensTotal: 510,
        updatedAt: new Date().toISOString(),
        inVault: existingTitles.has("design-taste-frontend"),
        content:
          "---\nname: design-taste-frontend\ndescription: Anti-slop frontend craft with visual micro-diagrams and quiet micro-interactions.\n---\n\n# Design Taste\n- Use real visual explanations instead of text walls.\n",
      },
      {
        relPath: "CLAUDE.md",
        title: "CLAUDE.md",
        kind: "rule",
        tool: "claude",
        tokensTotal: 210,
        updatedAt: new Date().toISOString(),
        inVault: existingTitles.has("claude.md"),
        content: "# Claude Code Rules\n\n## Testing\n- Run vitest after every change.\n",
      },
      {
        relPath: ".cursor/rules/core-conventions.mdc",
        title: "core-conventions.mdc",
        kind: "rule",
        tool: "cursor",
        description: "Core TypeScript and UI conventions",
        tokensTotal: 165,
        updatedAt: new Date().toISOString(),
        inVault: existingTitles.has("core-conventions.mdc"),
        content:
          "---\ndescription: Core TypeScript and UI conventions\nalwaysApply: true\n---\n\n- Keep components deterministic and accessible.\n",
      },
      {
        relPath: "BACKBONE.md",
        title: "BACKBONE.md",
        kind: "doc",
        tool: "shared",
        tokensTotal: 1280,
        updatedAt: new Date().toISOString(),
        inVault: existingTitles.has("backbone.md"),
        content:
          "# BACKBONE.md\n\nLocal-first context-stack & run-receipt studio for Claude Code, Codex, Antigravity, and Cursor.\n",
      },
    ];

    return {
      projectDir: dir,
      projectName,
      scannedAt: new Date().toISOString(),
      counts: {
        total: sampleFiles.length,
        skills: sampleFiles.filter((f) => f.kind === "skill").length,
        rules: sampleFiles.filter((f) => f.kind === "rule").length,
        prompts: sampleFiles.filter((f) => f.kind === "prompt").length,
        docs: sampleFiles.filter((f) => f.kind === "doc").length,
      },
      files: sampleFiles,
    };
  }

  async importProjectFile(
    projectDir: string,
    relPath: string
  ): Promise<VaultEntry> {
    const scan = await this.scanProject(projectDir);
    const found = scan.files.find((f) => f.relPath === relPath);
    if (!found) throw new Error(`File not found in project: ${relPath}`);
    const slug = found.title
      .toLowerCase()
      .replace(/\.(md|mdc)$/i, "")
      .replace(/[^a-z0-9-_]+/g, "-");
    return this.createEntry({
      kind: found.kind === "doc" ? "prompt" : found.kind,
      slug,
      agentOwner: found.tool === "shared" ? "claude" : found.tool,
      content: found.content,
    });
  }

  async runAudit(): Promise<AuditReport> {
    return runVaultAudit(
      this.state.entries.map((e) => ({
        id: e.id,
        title: e.title,
        kind: e.kind,
        content: this.getCurrentContent(e),
        agentOwner: e.agentOwner,
        targetStates: e.targetStates,
      })),
      this.state.config.budgets
    );
  }

  subscribeChanges(onEvent: (ev: VaultWatchEvent) => void): () => void {
    this.listeners.add(onEvent);
    return () => {
      this.listeners.delete(onEvent);
    };
  }

  async resetDemo(): Promise<void> {
    this.state = structuredClone(createInitialDemoFixture());
    this.vaultName = this.state.vaultName;
    this.snapshotCounter = 0;
    this.initMtimes();
    this.emit({ type: "reset" });
  }
}

export function getAgentLabel(target: AgentTarget): string {
  return ALL_AGENT_TARGETS.includes(target) ? target : "claude";
}
