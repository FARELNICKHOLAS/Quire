import { z } from "zod";

export const AgentTargetSchema = z.enum(["claude", "codex", "agy", "cursor"]);
export type AgentTarget = z.infer<typeof AgentTargetSchema>;

export const ALL_AGENT_TARGETS: readonly AgentTarget[] = [
  "claude",
  "codex",
  "agy",
  "cursor",
] as const;

export const AGENT_META: Record<
  AgentTarget,
  { label: string; short: string; badge: string; colorVar: string; accentHex: string }
> = {
  claude: {
    label: "Claude Code",
    short: "Claude",
    badge: "C",
    colorVar: "var(--color-claude)",
    accentHex: "#e58c5a",
  },
  codex: {
    label: "Codex",
    short: "Codex",
    badge: "X",
    colorVar: "var(--color-codex)",
    accentHex: "#4ec996",
  },
  agy: {
    label: "Antigravity",
    short: "agy",
    badge: "A",
    colorVar: "var(--color-agy)",
    accentHex: "#6ba8ff",
  },
  cursor: {
    label: "Cursor",
    short: "Cursor",
    badge: "Cu",
    colorVar: "var(--color-cursor)",
    accentHex: "#b494ff",
  },
};

export const EntryKindSchema = z.enum(["skill", "rule", "prompt"]);
export type EntryKind = z.infer<typeof EntryKindSchema>;

export const LinkStateSchema = z.enum(["linked", "copied-drifted", "unlinked", "conflict"]);
export type LinkState = z.infer<typeof LinkStateSchema>;

export const TargetLinkStatusSchema = z.object({
  entryId: z.string(),
  target: AgentTargetSchema,
  scope: z.enum(["global", "project"]),
  state: LinkStateSchema,
  sourcePath: z.string(),
  destinationPath: z.string(),
  driftReason: z.string().optional(),
});
export type TargetLinkStatus = z.infer<typeof TargetLinkStatusSchema>;

export const TargetStatesSchema = z.object({
  claude: LinkStateSchema,
  codex: LinkStateSchema,
  agy: LinkStateSchema,
  cursor: LinkStateSchema,
});

export const VaultEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: EntryKindSchema,
  path: z.string(),
  /** For rule files, which agent owns this file */
  agentOwner: AgentTargetSchema.optional(),
  description: z.string().optional(),
  headSha: z.string(),
  dirty: z.boolean(),
  updatedAt: z.string(),
  revisionCount: z.number().int().nonnegative(),
  evidenceCount: z.number().int().nonnegative(),
  noteCount: z.number().int().nonnegative(),
  tokensTotal: z.number().int().nonnegative(),
  tokensDescription: z.number().int().nonnegative(),
  tokensBody: z.number().int().nonnegative(),
  targetStates: TargetStatesSchema,
});
export type VaultEntry = z.infer<typeof VaultEntrySchema>;

export const EntryDocumentSchema = z.object({
  id: z.string(),
  kind: EntryKindSchema,
  content: z.string(),
  mtimeMs: z.number(),
  headSha: z.string(),
  dirty: z.boolean(),
});
export type EntryDocument = z.infer<typeof EntryDocumentSchema>;

export const RevisionSchema = z.object({
  sha: z.string(),
  shortSha: z.string(),
  date: z.string(),
  author: z.string(),
  message: z.string(),
  noteAgents: z.array(AgentTargetSchema).default([]),
  evidenceIds: z.array(z.string()).default([]),
});
export type Revision = z.infer<typeof RevisionSchema>;

export const PinnedNoteSchema = z.object({
  id: z.string(),
  sha: z.string(),
  agent: AgentTargetSchema,
  outcome: z.enum(["pass", "warning", "regression"]).default("pass"),
  text: z.string(),
  createdAt: z.string(),
});
export type PinnedNote = z.infer<typeof PinnedNoteSchema>;

export const SavedVariableCaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  values: z.record(z.string(), z.string()),
  updatedAt: z.string(),
});
export type SavedVariableCase = z.infer<typeof SavedVariableCaseSchema>;

export const EntrySidecarSchema = z.object({
  entryId: z.string(),
  notes: z.array(PinnedNoteSchema),
  cases: z.array(SavedVariableCaseSchema),
});
export type EntrySidecar = z.infer<typeof EntrySidecarSchema>;

export const DispatchModeSchema = z.enum(["reference", "inline"]);
export type DispatchMode = z.infer<typeof DispatchModeSchema>;

export const RecipeSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  default_agent: AgentTargetSchema,
  prompt: z.string(),
  skills: z.array(z.string()),
  rules: z.object({
    claude: z.array(z.string()),
    codex: z.array(z.string()),
    agy: z.array(z.string()),
    cursor: z.array(z.string()),
  }),
  dispatch_mode: DispatchModeSchema,
});
export type Recipe = z.infer<typeof RecipeSchema>;

export const ReceiptComponentRefSchema = z.object({
  id: z.string(),
  sha: z.string(),
});
export type ReceiptComponentRef = z.infer<typeof ReceiptComponentRefSchema>;

export const ReceiptOutcomeSchema = z.enum(["pass", "warning", "regression"]);
export type ReceiptOutcome = z.infer<typeof ReceiptOutcomeSchema>;

export const ReceiptAgentSchema = z.enum(["claude", "codex", "agy", "cursor", "local"]);
export type ReceiptAgent = z.infer<typeof ReceiptAgentSchema>;

export const UsageReceiptSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  recipe_id: z.string().optional(),
  agent: ReceiptAgentSchema,
  model_label: z.string().optional(),
  prompt: ReceiptComponentRefSchema,
  skills_used: z.array(ReceiptComponentRefSchema),
  rules_active: z.array(ReceiptComponentRefSchema),
  combined_tokens_est: z.number().int().nonnegative(),
  outcome: ReceiptOutcomeSchema,
  note: z.string(),
});
export type UsageReceipt = z.infer<typeof UsageReceiptSchema>;

export const EvidenceKindSchema = z.enum(["text", "diff", "image"]);
export type EvidenceKind = z.infer<typeof EvidenceKindSchema>;

export const EvidenceItemSchema = z.object({
  id: z.string(),
  entryId: z.string(),
  title: z.string(),
  agent: AgentTargetSchema,
  before_sha: z.string(),
  before_label: z.string().optional(),
  before_content: z.string(),
  before_kind: EvidenceKindSchema,
  after_sha: z.string(),
  after_label: z.string().optional(),
  after_content: z.string(),
  after_kind: EvidenceKindSchema,
  caption: z.string(),
  created_at: z.string(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const EvidenceUploadSchema = EvidenceItemSchema.omit({ id: true, created_at: true });
export type EvidenceUpload = z.infer<typeof EvidenceUploadSchema>;

export const TargetConfigSchema = z.object({
  label: z.string(),
  skills_dir: z.string(),
  rules_file: z.string().optional(),
  rules_dir: z.string().optional(),
});
export type TargetConfig = z.infer<typeof TargetConfigSchema>;

export const BudgetsConfigSchema = z.object({
  always_on_rules_warn: z.number().int().positive().default(2000),
  skill_description_warn: z.number().int().positive().default(80),
  skill_body_warn: z.number().int().positive().default(1500),
  collision_similarity_warn: z.number().min(0).max(1).default(0.45),
});
export type BudgetsConfig = z.infer<typeof BudgetsConfigSchema>;

export const QuireConfigSchema = z.object({
  server: z
    .object({
      host: z.string().default("127.0.0.1"),
      port: z.number().int().positive().default(4321),
    })
    .default({ host: "127.0.0.1", port: 4321 }),
  active_project_dir: z.string().default(""),
  project_dirs: z.array(z.string()).default([]),
  targets: z.object({
    claude: TargetConfigSchema,
    codex: TargetConfigSchema,
    agy: TargetConfigSchema,
    cursor: TargetConfigSchema,
  }),
  budgets: BudgetsConfigSchema,
  local_runner: z
    .object({
      enabled: z.boolean().default(false),
      presets: z
        .array(
          z.object({
            label: z.string(),
            base_url: z.string(),
          })
        )
        .default([
          { label: "LM Studio", base_url: "http://localhost:1234/v1" },
          { label: "Ollama", base_url: "http://localhost:11434/v1" },
        ]),
    })
    .default({ enabled: false, presets: [] }),
});
export type QuireConfig = z.infer<typeof QuireConfigSchema>;

export interface ColdStartEntryItem {
  id: string;
  title: string;
  kind: "rule" | "skill-description";
  tokens: number;
  overBudget: boolean;
  threshold: number;
}

export interface AgentBudgetReport {
  target: AgentTarget;
  rulesTokens: number;
  skillDescriptionsTokens: number;
  totalAlwaysOnTokens: number;
  budgetLimit: number;
  utilizationRatio: number;
  overBudget: boolean;
  items: ColdStartEntryItem[];
}

export interface TriggerCollision {
  skillAId: string;
  skillATitle: string;
  skillBId: string;
  skillBTitle: string;
  similarity: number;
  sharedTerms: string[];
  sharedBigrams: string[];
  severity: "high" | "warning";
}

export interface RuleParitySection {
  topicKey: string;
  heading: string;
  presentIn: AgentTarget[];
  missingIn: AgentTarget[];
  status: "aligned" | "partial";
}

export interface SkillBudgetAlert {
  entryId: string;
  title: string;
  descriptionTokens: number;
  descriptionWarn: number;
  bodyTokens: number;
  bodyWarn: number;
  descriptionOver: boolean;
  bodyOver: boolean;
}

export interface AuditReport {
  generatedAt: string;
  budgets: BudgetsConfig;
  byAgent: Record<AgentTarget, AgentBudgetReport>;
  collisions: TriggerCollision[];
  ruleParity: RuleParitySection[];
  skillAlerts: SkillBudgetAlert[];
  totalAlerts: number;
}

export interface VaultWatchEvent {
  type: "entry-changed" | "git-updated" | "sidecar-changed" | "reset";
  entryId?: string;
}

export type ProjectFileKind = "skill" | "rule" | "prompt" | "doc";

export interface ProjectInstalledFile {
  relPath: string;
  title: string;
  kind: ProjectFileKind;
  tool: AgentTarget | "shared";
  description?: string;
  tokensTotal: number;
  updatedAt: string;
  inVault: boolean;
  content: string;
}

export interface ProjectScanResult {
  projectDir: string;
  projectName: string;
  scannedAt: string;
  counts: {
    total: number;
    skills: number;
    rules: number;
    prompts: number;
    docs: number;
  };
  files: ProjectInstalledFile[];
}

export interface CreateEntryInput {
  kind: EntryKind;
  slug: string;
  title?: string;
  agentOwner?: AgentTarget;
  content?: string;
}

export interface VaultAdapter {
  mode: "astro-local" | "demo-sandbox";
  vaultName: string;
  getConfig(): Promise<QuireConfig>;
  listEntries(): Promise<VaultEntry[]>;
  readEntry(id: string): Promise<EntryDocument>;
  writeEntry(id: string, content: string, expectedMtimeMs?: number): Promise<EntryDocument>;
  createEntry(input: CreateEntryInput): Promise<VaultEntry>;
  getRevisions(id: string): Promise<Revision[]>;
  getRevisionContent(id: string, sha: string): Promise<string>;
  createSnapshot(id: string, message: string): Promise<Revision>;
  readSidecar(id: string): Promise<EntrySidecar>;
  writeSidecar(id: string, sidecar: EntrySidecar): Promise<void>;
  listRecipes(): Promise<Recipe[]>;
  saveRecipe(recipe: Recipe): Promise<Recipe>;
  listReceipts(filter?: { entryId?: string; recipeId?: string }): Promise<UsageReceipt[]>;
  createReceipt(receipt: Omit<UsageReceipt, "id" | "created_at">): Promise<UsageReceipt>;
  listEvidence(entryId: string): Promise<EvidenceItem[]>;
  uploadEvidence?(item: EvidenceUpload): Promise<EvidenceItem>;
  inspectTargets(id?: string, scope?: "global" | "project"): Promise<TargetLinkStatus[]>;
  syncTarget(
    id: string,
    target: AgentTarget,
    scope: "global" | "project",
    strategy?: "symlink" | "copy"
  ): Promise<TargetLinkStatus>;
  unlinkTarget(id: string, target: AgentTarget, scope: "global" | "project"): Promise<TargetLinkStatus>;
  setActiveProjectDir(projectDir: string): Promise<QuireConfig>;
  addProjectDir(projectDir: string): Promise<QuireConfig>;
  scanProject?(projectDir?: string): Promise<ProjectScanResult>;
  importProjectFile?(projectDir: string, relPath: string): Promise<VaultEntry>;
  runAudit(target?: AgentTarget): Promise<AuditReport>;
  subscribeChanges?(onEvent: (ev: VaultWatchEvent) => void): () => void;
  resetDemo?(): Promise<void>;
}
