import fs from "node:fs/promises";
import { watch, type FSWatcher } from "node:fs";
import os from "node:os";
import path from "node:path";
import YAML from "yaml";
import {
  ALL_AGENT_TARGETS,
  EntrySidecarSchema,
  EvidenceItemSchema,
  QuireConfigSchema,
  RecipeSchema,
  UsageReceiptSchema,
  type AgentTarget,
  type AuditReport,
  type CreateEntryInput,
  type EntryDocument,
  type EntryKind,
  type EntrySidecar,
  type EvidenceItem,
  type EvidenceUpload,
  type LinkState,
  type ProjectFileKind,
  type ProjectInstalledFile,
  type ProjectScanResult,
  type QuireConfig,
  type Recipe,
  type Revision,
  type TargetLinkStatus,
  type UsageReceipt,
  type VaultEntry,
  type VaultWatchEvent,
} from "../adapters/types";
import { inferAgentOwnerFromPath, runVaultAudit } from "../core/audit";
import { getFrontmatterString, parseFrontmatter } from "../core/frontmatter";
import {
  classifyLinkStatus,
  DEFAULT_QUIRE_CONFIG,
  resolveTargetDestination,
} from "../core/targets";
import { analyzeEntryTokens } from "../core/tokens";
import { createInitialDemoFixture } from "../demo-fixtures/vault";
import {
  commitEntrySnapshot,
  getDirtyPathSet,
  getFileAtRevision,
  getFileRevisions,
  isGitRepo,
} from "./git-ops";
import { assertNoSecretsInValue, resolveContainedPath } from "./security";

function toEntryKey(entryId: string): string {
  return entryId
    .replace(/\\/g, "/")
    .replace(/\/SKILL\.md$/i, "")
    .replace(/\.(md|mdc)$/i, "")
    .replace(/\//g, "__")
    .replace(/[^a-zA-Z0-9_-]+/g, "-");
}

function expandHomePath(p: string, vaultRoot: string): string {
  if (p.startsWith("~/") || p === "~") {
    return path.resolve(os.homedir(), p.slice(2));
  }
  if (path.isAbsolute(p)) return path.resolve(p);
  return path.resolve(vaultRoot, p);
}

/**
 * Resolves the local vault directory from QUIRE_VAULT_PATH or defaults to ./vault-local.
 * If the default directory doesn't exist yet, seeds a clean starter vault from fixtures (pure Markdown + .quire/).
 */
export async function getVaultRoot(): Promise<string> {
  const configured = process.env.QUIRE_VAULT_PATH;
  const root = configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), ".quire-local-vault");

  try {
    await fs.access(root);
  } catch {
    await seedStarterVault(root);
  }
  return root;
}

async function seedStarterVault(vaultRoot: string): Promise<void> {
  const fixture = createInitialDemoFixture();
  await fs.mkdir(path.join(vaultRoot, ".quire", "recipes"), { recursive: true });
  await fs.mkdir(path.join(vaultRoot, ".quire", "receipts"), { recursive: true });
  await fs.mkdir(path.join(vaultRoot, ".quire", "notes"), { recursive: true });
  await fs.mkdir(path.join(vaultRoot, ".quire", "cases"), { recursive: true });
  await fs.mkdir(path.join(vaultRoot, ".quire", "evidence"), { recursive: true });

  await fs.writeFile(
    path.join(vaultRoot, ".gitignore"),
    ".quire/runs/\n",
    "utf8"
  );
  await fs.writeFile(
    path.join(vaultRoot, ".quire", "config.yaml"),
    YAML.stringify(fixture.config),
    "utf8"
  );

  for (const entry of fixture.entries) {
    const abs = path.join(vaultRoot, ...entry.id.split("/"));
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, entry.revisions[0]?.content ?? "", "utf8");

    const key = toEntryKey(entry.id);
    if (entry.notes.length > 0) {
      await fs.writeFile(
        path.join(vaultRoot, ".quire", "notes", `${key}.yaml`),
        YAML.stringify({ entryId: entry.id, notes: entry.notes }),
        "utf8"
      );
    }
    if (entry.cases.length > 0) {
      await fs.writeFile(
        path.join(vaultRoot, ".quire", "cases", `${key}.yaml`),
        YAML.stringify({ entryId: entry.id, cases: entry.cases }),
        "utf8"
      );
    }
    if (entry.evidence.length > 0) {
      const evDir = path.join(vaultRoot, ".quire", "evidence", key);
      await fs.mkdir(evDir, { recursive: true });
      await fs.writeFile(
        path.join(evDir, "meta.yaml"),
        YAML.stringify({ entryId: entry.id, items: entry.evidence }),
        "utf8"
      );
    }
  }

  for (const recipe of fixture.recipes) {
    await fs.writeFile(
      path.join(vaultRoot, ".quire", "recipes", `${recipe.id}.yaml`),
      YAML.stringify(recipe),
      "utf8"
    );
  }
  for (const receipt of fixture.receipts) {
    await fs.writeFile(
      path.join(vaultRoot, ".quire", "receipts", `${receipt.id}.yaml`),
      YAML.stringify(receipt),
      "utf8"
    );
  }
}

export async function readConfig(vaultRoot: string): Promise<QuireConfig> {
  const cfgPath = path.join(vaultRoot, ".quire", "config.yaml");
  try {
    const raw = await fs.readFile(cfgPath, "utf8");
    const parsed = YAML.parse(raw);
    return QuireConfigSchema.parse({
      ...DEFAULT_QUIRE_CONFIG,
      ...parsed,
      targets: { ...DEFAULT_QUIRE_CONFIG.targets, ...(parsed?.targets ?? {}) },
      budgets: { ...DEFAULT_QUIRE_CONFIG.budgets, ...(parsed?.budgets ?? {}) },
    });
  } catch {
    return structuredClone(DEFAULT_QUIRE_CONFIG);
  }
}

async function walkMarkdownFiles(
  dir: string,
  baseRoot: string,
  results: string[] = []
): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const ent of entries) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      await walkMarkdownFiles(full, baseRoot, results);
    } else if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
      const rel = path.relative(baseRoot, full).replace(/\\/g, "/");
      results.push(rel);
    }
  }
  return results;
}

function classifyEntryKind(relPath: string): EntryKind {
  if (relPath.startsWith("skills/")) return "skill";
  if (relPath.startsWith("rules/")) return "rule";
  return "prompt";
}

function deriveTitle(relPath: string, kind: EntryKind, content: string): string {
  const parsed = parseFrontmatter(content);
  if (kind === "skill") {
    const fmName = getFrontmatterString(parsed.data, "name");
    if (fmName) return fmName;
    const parts = relPath.split("/");
    return parts.length >= 2 ? parts[1] : relPath;
  }
  return relPath.split("/").pop() ?? relPath;
}

export interface VaultEntryRef {
  id: string;
  title: string;
  kind: EntryKind;
  description?: string;
  tokensTotal: number;
  tokensDescription: number;
  tokensBody: number;
}

/**
 * Fast, Git-free vault entry index for instant MCP lookups and stack rendering.
 */
export async function listVaultEntryRefs(vaultRoot: string): Promise<VaultEntryRef[]> {
  const relPaths = [
    ...(await walkMarkdownFiles(path.join(vaultRoot, "skills"), vaultRoot)),
    ...(await walkMarkdownFiles(path.join(vaultRoot, "rules"), vaultRoot)),
    ...(await walkMarkdownFiles(path.join(vaultRoot, "prompts"), vaultRoot)),
  ];

  return Promise.all(
    relPaths.map(async (rel) => {
      const abs = await resolveContainedPath(vaultRoot, rel);
      const content = await fs.readFile(abs, "utf8");
      const kind = classifyEntryKind(rel);
      const parsed = parseFrontmatter(content);
      const tokens = analyzeEntryTokens(content);
      return {
        id: rel,
        title: deriveTitle(rel, kind, content),
        kind,
        description: getFrontmatterString(parsed.data, "description"),
        tokensTotal: tokens.total,
        tokensDescription: tokens.description,
        tokensBody: tokens.body,
      };
    })
  );
}

export async function writeConfig(
  vaultRoot: string,
  config: QuireConfig
): Promise<QuireConfig> {
  const validated = QuireConfigSchema.parse(config);
  assertNoSecretsInValue(validated);
  const cfgDir = path.join(vaultRoot, ".quire");
  await fs.mkdir(cfgDir, { recursive: true });
  await fs.writeFile(
    path.join(cfgDir, "config.yaml"),
    YAML.stringify(validated),
    "utf8"
  );
  return validated;
}

/**
 * Validate and register a user-selected project folder so Quire can save/link
 * skills, rules, and prompts directly inside that project directory.
 */
export async function setActiveProjectDirectory(
  vaultRoot: string,
  projectDir: string
): Promise<QuireConfig> {
  const trimmed = projectDir.trim();
  if (!trimmed || trimmed.includes("\0") || trimmed.includes("..")) {
    throw new Error("Invalid project folder path");
  }
  const abs = path.resolve(trimmed);
  const stat = await fs.stat(abs);
  if (!stat.isDirectory()) {
    throw new Error(`Not a directory: ${abs}`);
  }
  const realDir = (await fs.realpath(abs)).replace(/\\/g, "/");
  const config = await readConfig(vaultRoot);
  config.active_project_dir = realDir;
  if (!config.project_dirs.some((d) => d.toLowerCase() === realDir.toLowerCase())) {
    config.project_dirs = [realDir, ...config.project_dirs];
  }
  return writeConfig(vaultRoot, config);
}

export async function inspectEntryTargets(
  vaultRoot: string,
  entryId: string,
  kind: EntryKind,
  config: QuireConfig,
  scope: "global" | "project" = "project"
): Promise<TargetLinkStatus[]> {
  const sourceAbs = await resolveContainedPath(vaultRoot, entryId);
  let sourceContent = "";
  try {
    sourceContent = await fs.readFile(sourceAbs, "utf8");
  } catch {
    sourceContent = "";
  }

  const statuses: TargetLinkStatus[] = [];
  for (const target of ALL_AGENT_TARGETS) {
    const resolved = resolveTargetDestination(entryId, kind, target, config, scope);
    const destAbs = expandHomePath(resolved.destinationPath, vaultRoot);

    let exists = false;
    let isSymlink = false;
    let symlinkMatchesSource = false;
    let contentMatchesSource = false;

    try {
      const lst = await fs.lstat(destAbs);
      exists = true;
      isSymlink = lst.isSymbolicLink();
      if (isSymlink) {
        const realDest = await fs.realpath(destAbs);
        const realSrc = await fs.realpath(sourceAbs);
        symlinkMatchesSource =
          process.platform === "win32"
            ? realDest.toLowerCase() === realSrc.toLowerCase()
            : realDest === realSrc;
      } else if (lst.isFile()) {
        const destContent = await fs.readFile(destAbs, "utf8");
        contentMatchesSource = destContent === sourceContent;
      }
    } catch {
      exists = false;
    }

    const classified = classifyLinkStatus({
      exists,
      isSymlink,
      symlinkMatchesSource,
      contentMatchesSource,
    });

    statuses.push({
      entryId,
      target,
      scope: resolved.scope,
      state: classified.state,
      sourcePath: `./${entryId}`,
      destinationPath: resolved.destinationPath,
      driftReason: classified.driftReason,
    });
  }
  return statuses;
}

export async function listVaultEntries(vaultRoot: string): Promise<VaultEntry[]> {
  const [config, dirtySet] = await Promise.all([
    readConfig(vaultRoot),
    getDirtyPathSet(vaultRoot),
  ]);

  const relPaths = [
    ...(await walkMarkdownFiles(path.join(vaultRoot, "skills"), vaultRoot)),
    ...(await walkMarkdownFiles(path.join(vaultRoot, "rules"), vaultRoot)),
    ...(await walkMarkdownFiles(path.join(vaultRoot, "prompts"), vaultRoot)),
  ];

  const entries: VaultEntry[] = [];
  for (const rel of relPaths) {
    const abs = await resolveContainedPath(vaultRoot, rel);
    const [content, stat, revs, sidecar, evidence] = await Promise.all([
      fs.readFile(abs, "utf8"),
      fs.stat(abs),
      getFileRevisions(vaultRoot, rel),
      readEntrySidecar(vaultRoot, rel),
      listEntryEvidence(vaultRoot, rel),
    ]);

    const kind = classifyEntryKind(rel);
    const parsed = parseFrontmatter(content);
    const tokens = analyzeEntryTokens(content);
    const targetStatuses = await inspectEntryTargets(vaultRoot, rel, kind, config);
    const targetStates = Object.fromEntries(
      targetStatuses.map((t) => [t.target, t.state])
    ) as Record<AgentTarget, LinkState>;

    entries.push({
      id: rel,
      title: deriveTitle(rel, kind, content),
      kind,
      path: rel,
      agentOwner: kind === "rule" ? inferAgentOwnerFromPath(rel) : undefined,
      description: getFrontmatterString(parsed.data, "description"),
      headSha: revs[0]?.sha ?? "untracked",
      dirty: dirtySet.has(rel),
      updatedAt: revs[0]?.date ?? stat.mtime.toISOString(),
      revisionCount: revs.length,
      evidenceCount: evidence.length,
      noteCount: sidecar.notes.length,
      tokensTotal: tokens.total,
      tokensDescription: tokens.description,
      tokensBody: tokens.body,
      targetStates,
    });
  }

  return entries;
}

export async function readVaultEntry(
  vaultRoot: string,
  entryId: string
): Promise<EntryDocument> {
  const abs = await resolveContainedPath(vaultRoot, entryId);
  const [content, stat, dirtySet, revs] = await Promise.all([
    fs.readFile(abs, "utf8"),
    fs.stat(abs),
    getDirtyPathSet(vaultRoot),
    getFileRevisions(vaultRoot, entryId),
  ]);

  return {
    id: entryId,
    kind: classifyEntryKind(entryId),
    content,
    mtimeMs: Math.trunc(stat.mtimeMs),
    headSha: revs[0]?.sha ?? "untracked",
    dirty: dirtySet.has(entryId),
  };
}

export class MtimeConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MtimeConflictError";
  }
}

export async function writeVaultEntry(
  vaultRoot: string,
  entryId: string,
  content: string,
  expectedMtimeMs?: number
): Promise<EntryDocument> {
  const abs = await resolveContainedPath(vaultRoot, entryId);
  if (expectedMtimeMs !== undefined) {
    const stat = await fs.stat(abs);
    if (Math.trunc(stat.mtimeMs) !== Math.trunc(expectedMtimeMs)) {
      throw new MtimeConflictError(
        `External modification detected on ${entryId}; reload before saving.`
      );
    }
  }
  await fs.writeFile(abs, content, "utf8");
  return readVaultEntry(vaultRoot, entryId);
}

export async function createVaultEntry(
  vaultRoot: string,
  input: CreateEntryInput
): Promise<VaultEntry> {
  const safeSlug =
    input.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "untitled";

  let relId: string;
  let content: string;
  if (input.kind === "skill") {
    relId = `skills/${safeSlug}/SKILL.md`;
    content =
      input.content ??
      `---\nname: ${safeSlug}\ndescription: Describe the narrow trigger condition for ${safeSlug}.\n---\n\nFollow these steps when \`${safeSlug}\` is active:\n\n1. Inspect {{input}}.\n2. Return a minimal verified change.\n`;
  } else if (input.kind === "rule") {
    const owner = input.agentOwner ?? "claude";
    const ext = owner === "cursor" ? ".mdc" : ".md";
    relId = `rules/${owner}/${safeSlug}${ext}`;
    content =
      input.content ??
      (owner === "cursor"
        ? `---\ndescription: "${safeSlug}"\nglobs: ["src/**/*.ts"]\nalwaysApply: true\n---\n\n## Code Style & Type Safety\n- Keep changes deterministic.\n`
        : `# Standing Rules — ${safeSlug}\n\n## Code Style & Type Safety\n- Keep changes deterministic.\n`);
  } else {
    relId = `prompts/${safeSlug}.md`;
    content =
      input.content ??
      `Describe the task for {{target}}.\n\nContext:\n{{context}}\n`;
  }

  const abs = await resolveContainedPath(vaultRoot, relId);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, { encoding: "utf8", flag: "wx" });

  const entries = await listVaultEntries(vaultRoot);
  return entries.find((e) => e.id === relId)!;
}

export async function readEntrySidecar(
  vaultRoot: string,
  entryId: string
): Promise<EntrySidecar> {
  const key = toEntryKey(entryId);
  const notesPath = path.join(vaultRoot, ".quire", "notes", `${key}.yaml`);
  const casesPath = path.join(vaultRoot, ".quire", "cases", `${key}.yaml`);

  let notes: EntrySidecar["notes"] = [];
  let cases: EntrySidecar["cases"] = [];

  try {
    const raw = await fs.readFile(notesPath, "utf8");
    const parsed = YAML.parse(raw);
    if (Array.isArray(parsed?.notes)) notes = parsed.notes;
  } catch {
    // No notes file yet
  }

  try {
    const raw = await fs.readFile(casesPath, "utf8");
    const parsed = YAML.parse(raw);
    if (Array.isArray(parsed?.cases)) cases = parsed.cases;
  } catch {
    // No cases file yet
  }

  return EntrySidecarSchema.parse({ entryId, notes, cases });
}

export async function writeEntrySidecar(
  vaultRoot: string,
  entryId: string,
  sidecar: EntrySidecar
): Promise<void> {
  const validated = EntrySidecarSchema.parse({ ...sidecar, entryId });
  assertNoSecretsInValue(validated);
  const key = toEntryKey(entryId);

  const notesDir = path.join(vaultRoot, ".quire", "notes");
  const casesDir = path.join(vaultRoot, ".quire", "cases");
  await fs.mkdir(notesDir, { recursive: true });
  await fs.mkdir(casesDir, { recursive: true });

  await fs.writeFile(
    path.join(notesDir, `${key}.yaml`),
    YAML.stringify({ entryId, notes: validated.notes }),
    "utf8"
  );
  await fs.writeFile(
    path.join(casesDir, `${key}.yaml`),
    YAML.stringify({ entryId, cases: validated.cases }),
    "utf8"
  );
}

export async function listVaultRecipes(vaultRoot: string): Promise<Recipe[]> {
  const dir = path.join(vaultRoot, ".quire", "recipes");
  let files: string[] = [];
  try {
    files = (await fs.readdir(dir)).filter((f) => /\.ya?ml$/i.test(f));
  } catch {
    return [];
  }
  const recipes: Recipe[] = [];
  for (const file of files) {
    try {
      const raw = await fs.readFile(path.join(dir, file), "utf8");
      recipes.push(RecipeSchema.parse(YAML.parse(raw)));
    } catch {
      // Skip malformed recipe file safely
    }
  }
  return recipes;
}

export async function saveVaultRecipe(
  vaultRoot: string,
  recipe: Recipe
): Promise<Recipe> {
  const validated = RecipeSchema.parse(recipe);
  assertNoSecretsInValue(validated);
  const dir = path.join(vaultRoot, ".quire", "recipes");
  await fs.mkdir(dir, { recursive: true });
  const safeId = validated.id.replace(/[^a-zA-Z0-9_-]+/g, "-");
  await fs.writeFile(
    path.join(dir, `${safeId}.yaml`),
    YAML.stringify(validated),
    "utf8"
  );
  return validated;
}

export async function listVaultReceipts(
  vaultRoot: string,
  filter?: { entryId?: string; recipeId?: string }
): Promise<UsageReceipt[]> {
  const dir = path.join(vaultRoot, ".quire", "receipts");
  let files: string[] = [];
  try {
    files = (await fs.readdir(dir))
      .filter((f) => /\.ya?ml$/i.test(f))
      .sort()
      .reverse();
  } catch {
    return [];
  }

  const receipts: UsageReceipt[] = [];
  for (const file of files) {
    try {
      const raw = await fs.readFile(path.join(dir, file), "utf8");
      const rec = UsageReceiptSchema.parse(YAML.parse(raw));
      if (filter?.recipeId && rec.recipe_id !== filter.recipeId) continue;
      if (filter?.entryId) {
        const id = filter.entryId;
        const match =
          rec.prompt.id === id ||
          rec.skills_used.some((s) => s.id === id) ||
          rec.rules_active.some((r) => r.id === id);
        if (!match) continue;
      }
      receipts.push(rec);
    } catch {
      // Skip malformed receipt
    }
  }
  return receipts;
}

export async function appendVaultReceipt(
  vaultRoot: string,
  receipt: Omit<UsageReceipt, "id" | "created_at">
): Promise<UsageReceipt> {
  const created_at = new Date().toISOString();
  const slug = (receipt.recipe_id ?? receipt.prompt.id.split("/").pop() ?? "run")
    .replace(/\.md$/, "")
    .replace(/[^a-z0-9-]+/gi, "-")
    .toLowerCase();
  const id = `${created_at.slice(0, 19).replace(/:/g, "-")}-${slug}`;

  const validated = UsageReceiptSchema.parse({ ...receipt, id, created_at });
  assertNoSecretsInValue(validated);

  const dir = path.join(vaultRoot, ".quire", "receipts");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, `${id}.yaml`),
    YAML.stringify(validated),
    "utf8"
  );
  return validated;
}

export async function listEntryEvidence(
  vaultRoot: string,
  entryId: string
): Promise<EvidenceItem[]> {
  const key = toEntryKey(entryId);
  const metaPath = path.join(vaultRoot, ".quire", "evidence", key, "meta.yaml");
  try {
    const raw = await fs.readFile(metaPath, "utf8");
    const parsed = YAML.parse(raw);
    if (!Array.isArray(parsed?.items)) return [];
    return parsed.items.map((it: unknown) => EvidenceItemSchema.parse(it));
  } catch {
    return [];
  }
}

export async function appendEntryEvidence(
  vaultRoot: string,
  item: EvidenceUpload
): Promise<EvidenceItem> {
  const existing = await listEntryEvidence(vaultRoot, item.entryId);
  const created = EvidenceItemSchema.parse({
    ...item,
    id: `ev-${String(existing.length + 1).padStart(3, "0")}-${Date.now().toString(36)}`,
    created_at: new Date().toISOString(),
  });
  assertNoSecretsInValue(created);

  const key = toEntryKey(item.entryId);
  const evDir = path.join(vaultRoot, ".quire", "evidence", key);
  await fs.mkdir(evDir, { recursive: true });
  await fs.writeFile(
    path.join(evDir, "meta.yaml"),
    YAML.stringify({ entryId: item.entryId, items: [created, ...existing] }),
    "utf8"
  );
  return created;
}

export async function syncEntryTarget(
  vaultRoot: string,
  entryId: string,
  target: AgentTarget,
  confirmBackup = false,
  scope: "global" | "project" = "project",
  strategy: "symlink" | "copy" = "copy"
): Promise<TargetLinkStatus> {
  const config = await readConfig(vaultRoot);
  const kind = classifyEntryKind(entryId);
  const sourceAbs = await resolveContainedPath(vaultRoot, entryId);
  const resolved = resolveTargetDestination(entryId, kind, target, config, scope);
  const destAbs = expandHomePath(resolved.destinationPath, vaultRoot);

  // Containment check: destination must stay inside active project dir, vaultRoot, or user home
  const allowedRoots = [
    vaultRoot,
    os.homedir(),
    ...(config.active_project_dir ? [path.resolve(config.active_project_dir)] : []),
  ];
  const destNorm = process.platform === "win32" ? destAbs.toLowerCase() : destAbs;
  const insideAllowed = allowedRoots.some((root) => {
    const r = process.platform === "win32" ? path.resolve(root).toLowerCase() : path.resolve(root);
    return destNorm.startsWith(r.endsWith(path.sep) ? r : r + path.sep);
  });
  if (!insideAllowed) {
    throw new Error(`Destination outside allowed project or home directories: ${destAbs}`);
  }

  await fs.mkdir(path.dirname(destAbs), { recursive: true });

  const sourceContent = await fs.readFile(sourceAbs, "utf8");

  try {
    const lst = await fs.lstat(destAbs);
    if (lst.isSymbolicLink()) {
      await fs.unlink(destAbs);
    } else {
      const existingContent = await fs.readFile(destAbs, "utf8");
      if (existingContent !== sourceContent) {
        if (!confirmBackup) {
          throw new Error(
            `Refused to overwrite differing file at ${resolved.destinationPath} without confirmBackup=true`
          );
        }
        const backupPath = `${destAbs}.quire-backup-${Date.now()}`;
        await fs.rename(destAbs, backupPath);
      } else if (strategy === "symlink") {
        await fs.unlink(destAbs);
      }
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") throw err;
  }

  if (strategy === "copy") {
    await fs.writeFile(destAbs, sourceContent, "utf8");
  } else {
    try {
      await fs.symlink(sourceAbs, destAbs, "file");
    } catch {
      // On Windows without Developer Mode symlink privilege, fall back cleanly to pure file copy
      await fs.writeFile(destAbs, sourceContent, "utf8");
    }
  }

  const statuses = await inspectEntryTargets(vaultRoot, entryId, kind, config, scope);
  return statuses.find((s) => s.target === target)!;
}

export async function unlinkEntryTarget(
  vaultRoot: string,
  entryId: string,
  target: AgentTarget,
  scope: "global" | "project" = "project"
): Promise<TargetLinkStatus> {
  const config = await readConfig(vaultRoot);
  const kind = classifyEntryKind(entryId);
  const resolved = resolveTargetDestination(entryId, kind, target, config, scope);
  const destAbs = expandHomePath(resolved.destinationPath, vaultRoot);

  try {
    const lst = await fs.lstat(destAbs);
    if (!lst.isSymbolicLink()) {
      throw new Error(
        `Refused to delete regular file at ${resolved.destinationPath}; only symlinks can be unlinked automatically.`
      );
    }
    await fs.unlink(destAbs);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") throw err;
  }

  const statuses = await inspectEntryTargets(vaultRoot, entryId, kind, config, scope);
  return statuses.find((s) => s.target === target)!;
}

const MAX_SCAN_FILE_BYTES = 120 * 1024;

async function collectMarkdownInSubdir(
  rootDir: string,
  subDir: string,
  maxDepth = 3
): Promise<string[]> {
  const start = path.join(rootDir, ...subDir.split("/"));
  const out: string[] = [];

  async function walk(curr: string, depth: number) {
    let items;
    try {
      items = await fs.readdir(curr, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of items) {
      if (ent.name === "node_modules" || ent.name === ".git" || ent.name === "dist") continue;
      const full = path.join(curr, ent.name);
      if (ent.isDirectory()) {
        if (depth < maxDepth) await walk(full, depth + 1);
      } else if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
        out.push(path.relative(rootDir, full).replace(/\\/g, "/"));
      }
    }
  }

  await walk(start, 0);
  return out;
}

function classifyProjectFile(relPath: string): {
  kind: ProjectFileKind;
  tool: AgentTarget | "shared";
} {
  const lower = relPath.toLowerCase();
  if (lower.startsWith(".claude/skills/")) return { kind: "skill", tool: "claude" };
  if (lower.startsWith(".agents/skills/")) return { kind: "skill", tool: "codex" };
  if (lower.startsWith(".agent/skills/")) return { kind: "skill", tool: "agy" };
  if (lower.startsWith(".cursor/skills/")) return { kind: "skill", tool: "cursor" };

  if (lower.startsWith(".claude/commands/")) return { kind: "prompt", tool: "claude" };
  if (lower.startsWith(".agents/prompts/")) return { kind: "prompt", tool: "codex" };
  if (lower.startsWith(".agent/workflows/")) return { kind: "prompt", tool: "agy" };
  if (lower.startsWith(".cursor/prompts/")) return { kind: "prompt", tool: "cursor" };

  if (lower.startsWith(".cursor/rules/") || lower.endsWith(".mdc")) {
    return { kind: "rule", tool: "cursor" };
  }
  if (lower.startsWith(".claude/rules/") || lower === "claude.md") {
    return { kind: "rule", tool: "claude" };
  }
  if (lower === "agents.md") return { kind: "rule", tool: "codex" };
  if (lower.startsWith(".agent/rules/") || lower === "gemini.md") {
    return { kind: "rule", tool: "agy" };
  }

  return { kind: "doc", tool: "shared" };
}

/**
 * Scans a project directory to discover all installed AI skills (SKILL.md),
 * standing rules (CLAUDE.md, AGENTS.md, GEMINI.md, .cursor/rules/*.mdc),
 * reusable commands/prompts, and root Markdown documentation files.
 */
export async function scanProjectDirectory(
  vaultRoot: string,
  projectDirOverride?: string
): Promise<ProjectScanResult> {
  const config = await readConfig(vaultRoot);
  const rawDir = (projectDirOverride?.trim() || config.active_project_dir || process.cwd()).trim();
  if (!rawDir || rawDir.includes("\0") || rawDir.includes("..")) {
    throw new Error("Invalid project directory path");
  }

  const realRoot = await fs.realpath(path.resolve(rawDir));
  const stat = await fs.stat(realRoot);
  if (!stat.isDirectory()) {
    throw new Error(`Not a directory: ${realRoot}`);
  }

  // 1. Scan well-known agent directories
  const agentDirs = [
    ".claude/skills",
    ".claude/commands",
    ".claude/rules",
    ".agents/skills",
    ".agents/prompts",
    ".agent/skills",
    ".agent/rules",
    ".agent/workflows",
    ".cursor/skills",
    ".cursor/rules",
    ".cursor/prompts",
  ];
  const nestedLists = await Promise.all(
    agentDirs.map((sub) => collectMarkdownInSubdir(realRoot, sub, 3))
  );

  // 2. Scan root-level Markdown files (CLAUDE.md, AGENTS.md, GEMINI.md, README.md, BACKBONE.md, etc.)
  const rootFiles: string[] = [];
  try {
    const topItems = await fs.readdir(realRoot, { withFileTypes: true });
    for (const ent of topItems) {
      if (ent.isFile() && /\.(md|mdc)$/i.test(ent.name)) {
        rootFiles.push(ent.name);
      }
    }
  } catch {
    // Ignore read error
  }

  const relSet = new Set<string>([...nestedLists.flat(), ...rootFiles]);
  // For skills directories, prefer SKILL.md entry files over auxiliary reference markdown unless standalone
  const orderedRels = [...relSet]
    .filter((rel) => {
      const lower = rel.toLowerCase();
      if (lower.includes("/skills/")) {
        const parts = rel.split("/");
        // Keep skills/<name>/SKILL.md or direct skills/<file>.md; skip deep sub-docs like skills/<name>/references/foo.md
        return parts.length <= 4 && (lower.endsWith("/skill.md") || parts.length === 3);
      }
      return true;
    })
    .sort((a, b) => a.localeCompare(b));

  const vaultRefs = await listVaultEntryRefs(vaultRoot);
  const vaultTitleSet = new Set(vaultRefs.map((v) => v.title.toLowerCase()));

  const files: ProjectInstalledFile[] = [];
  for (const relPath of orderedRels) {
    try {
      const abs = await resolveContainedPath(realRoot, relPath);
      const st = await fs.stat(abs);
      if (st.size > MAX_SCAN_FILE_BYTES) continue;
      const content = await fs.readFile(abs, "utf8");
      const { kind, tool } = classifyProjectFile(relPath);
      const parsed = parseFrontmatter(content);
      const fmName = getFrontmatterString(parsed.data, "name");
      const fmDesc = getFrontmatterString(parsed.data, "description");
      const tokens = analyzeEntryTokens(content);

      let title: string;
      if (kind === "skill") {
        const parts = relPath.split("/");
        title = fmName || (parts.length >= 2 ? parts[parts.length - 2] : relPath);
      } else {
        title = relPath.split("/").pop() ?? relPath;
      }

      files.push({
        relPath,
        title,
        kind,
        tool,
        description: fmDesc,
        tokensTotal: tokens.total,
        updatedAt: st.mtime.toISOString(),
        inVault: vaultTitleSet.has(title.toLowerCase()),
        content,
      });
    } catch {
      // Skip unreadable or symlink-escaped files safely
    }
  }

  const kindOrder: Record<ProjectFileKind, number> = {
    skill: 0,
    rule: 1,
    prompt: 2,
    doc: 3,
  };
  files.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.title.localeCompare(b.title));

  const displayDir = realRoot.replace(/\\/g, "/");
  return {
    projectDir: displayDir,
    projectName: displayDir.split("/").filter(Boolean).pop() ?? "project",
    scannedAt: new Date().toISOString(),
    counts: {
      total: files.length,
      skills: files.filter((f) => f.kind === "skill").length,
      rules: files.filter((f) => f.kind === "rule").length,
      prompts: files.filter((f) => f.kind === "prompt").length,
      docs: files.filter((f) => f.kind === "doc").length,
    },
    files,
  };
}

/**
 * Imports an installed skill, rule, prompt, or Markdown doc from a project folder
 * directly into Quire's vault so it can be edited, versioned, bundled, and synced.
 */
export async function importProjectFileToVault(
  vaultRoot: string,
  projectDir: string,
  relPath: string
): Promise<VaultEntry> {
  if (!projectDir.trim() || projectDir.includes("\0") || projectDir.includes("..")) {
    throw new Error("Invalid project directory");
  }
  const realRoot = await fs.realpath(path.resolve(projectDir));
  const abs = await resolveContainedPath(realRoot, relPath);
  const content = await fs.readFile(abs, "utf8");
  const { kind, tool } = classifyProjectFile(relPath.replace(/\\/g, "/"));
  const parsed = parseFrontmatter(content);
  const fmName = getFrontmatterString(parsed.data, "name");

  let slugSource: string;
  if (kind === "skill") {
    const parts = relPath.replace(/\\/g, "/").split("/");
    slugSource = fmName || parts[parts.length - 2] || "skill";
  } else {
    slugSource = (relPath.replace(/\\/g, "/").split("/").pop() ?? "imported").replace(
      /\.(md|mdc)$/i,
      ""
    );
  }

  const safeSlug =
    slugSource
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "imported";

  const entryKind: EntryKind = kind === "doc" ? "prompt" : kind;
  const agentOwner: AgentTarget = tool === "shared" ? "claude" : tool;

  try {
    return await createVaultEntry(vaultRoot, {
      kind: entryKind,
      slug: safeSlug,
      agentOwner,
      content,
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "EEXIST") {
      // Update existing entry if already in vault
      const relId =
        entryKind === "skill"
          ? `skills/${safeSlug}/SKILL.md`
          : entryKind === "rule"
          ? `rules/${agentOwner}/${safeSlug}${agentOwner === "cursor" ? ".mdc" : ".md"}`
          : `prompts/${safeSlug}.md`;
      await writeVaultEntry(vaultRoot, relId, content);
      const entries = await listVaultEntries(vaultRoot);
      return entries.find((e) => e.id === relId)!;
    }
    throw err;
  }
}

export async function runLocalAudit(vaultRoot: string): Promise<AuditReport> {
  const [config, entries] = await Promise.all([
    readConfig(vaultRoot),
    listVaultEntries(vaultRoot),
  ]);

  const inputs = await Promise.all(
    entries.map(async (e) => {
      const abs = await resolveContainedPath(vaultRoot, e.id);
      const content = await fs.readFile(abs, "utf8");
      return {
        id: e.id,
        title: e.title,
        kind: e.kind,
        content,
        agentOwner: e.agentOwner,
        targetStates: e.targetStates,
      };
    })
  );

  return runVaultAudit(inputs, config.budgets);
}

export async function getEnrichedRevisions(
  vaultRoot: string,
  entryId: string
): Promise<Revision[]> {
  const [revs, sidecar, evidence] = await Promise.all([
    getFileRevisions(vaultRoot, entryId),
    readEntrySidecar(vaultRoot, entryId),
    listEntryEvidence(vaultRoot, entryId),
  ]);

  return revs.map((rev) => ({
    ...rev,
    noteAgents: [
      ...new Set(sidecar.notes.filter((n) => n.sha === rev.sha).map((n) => n.agent)),
    ],
    evidenceIds: evidence
      .filter((ev) => ev.before_sha === rev.sha || ev.after_sha === rev.sha)
      .map((ev) => ev.id),
  }));
}

export { commitEntrySnapshot, getFileAtRevision, isGitRepo };

// Debounced vault filesystem watcher for SSE /api/events
type WatchListener = (ev: VaultWatchEvent) => void;
const listeners = new Set<WatchListener>();
let activeWatcher: FSWatcher | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export async function subscribeVaultWatch(listener: WatchListener): Promise<() => void> {
  listeners.add(listener);
  if (!activeWatcher) {
    const vaultRoot = await getVaultRoot();
    try {
      activeWatcher = watch(vaultRoot, { recursive: true }, (_event, filename) => {
        if (!filename) return;
        const rel = filename.toString().replace(/\\/g, "/");
        if (rel.startsWith(".git/")) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const ev: VaultWatchEvent = rel.startsWith(".quire/")
            ? { type: "sidecar-changed" }
            : { type: "entry-changed", entryId: rel };
          for (const fn of listeners) fn(ev);
        }, 180);
      });
    } catch {
      // Fallback if OS watcher limit is reached
    }
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && activeWatcher) {
      activeWatcher.close();
      activeWatcher = null;
    }
  };
}
