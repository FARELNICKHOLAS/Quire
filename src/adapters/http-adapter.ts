import type {
  AgentTarget,
  AuditReport,
  CreateEntryInput,
  EntryDocument,
  EntrySidecar,
  EvidenceItem,
  EvidenceUpload,
  ProjectScanResult,
  QuireConfig,
  Recipe,
  Revision,
  TargetLinkStatus,
  UsageReceipt,
  VaultAdapter,
  VaultEntry,
  VaultWatchEvent,
} from "./types";

/**
 * Local-mode client VaultAdapter talking to injected Astro /api/* routes + SSE /api/events.
 * Sends X-Quire-Token on every mutating request to satisfy localhost CSRF guard.
 */
export class HttpVaultAdapter implements VaultAdapter {
  readonly mode = "astro-local" as const;
  vaultName = "local-vault";
  private readonly sessionToken: string;

  constructor(sessionToken: string) {
    this.sessionToken = sessionToken;
  }

  private async requestJson<T>(
    url: string,
    init?: RequestInit
  ): Promise<T> {
    const method = (init?.method ?? "GET").toUpperCase();
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (init?.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (method !== "GET" && method !== "HEAD") {
      headers["X-Quire-Token"] = this.sessionToken;
    }

    const res = await fetch(url, {
      ...init,
      method,
      headers,
      credentials: "same-origin",
    });

    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // Ignore parse failure
      }
      throw new Error(message);
    }

    return (await res.json()) as T;
  }

  async getConfig(): Promise<QuireConfig> {
    const health = await this.requestJson<{
      vaultName: string;
      config: QuireConfig;
    }>("/api/health");
    this.vaultName = health.vaultName;
    return health.config;
  }

  async listEntries(): Promise<VaultEntry[]> {
    const data = await this.requestJson<{ entries: VaultEntry[] }>("/api/vault");
    return data.entries;
  }

  async readEntry(id: string): Promise<EntryDocument> {
    return this.requestJson<EntryDocument>(
      `/api/entries?id=${encodeURIComponent(id)}`
    );
  }

  async writeEntry(
    id: string,
    content: string,
    expectedMtimeMs?: number
  ): Promise<EntryDocument> {
    return this.requestJson<EntryDocument>(
      `/api/entries?id=${encodeURIComponent(id)}`,
      {
        method: "PUT",
        body: JSON.stringify({ content, expectedMtimeMs }),
      }
    );
  }

  async createEntry(input: CreateEntryInput): Promise<VaultEntry> {
    return this.requestJson<VaultEntry>("/api/entries", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  async getRevisions(id: string): Promise<Revision[]> {
    const data = await this.requestJson<{ revisions: Revision[] }>(
      `/api/revisions?id=${encodeURIComponent(id)}`
    );
    return data.revisions;
  }

  async getRevisionContent(id: string, sha: string): Promise<string> {
    const data = await this.requestJson<{ content: string }>(
      `/api/revisions/content?id=${encodeURIComponent(id)}&sha=${encodeURIComponent(sha)}`
    );
    return data.content;
  }

  async createSnapshot(id: string, message: string): Promise<Revision> {
    return this.requestJson<Revision>("/api/snapshots", {
      method: "POST",
      body: JSON.stringify({ id, message }),
    });
  }

  async readSidecar(id: string): Promise<EntrySidecar> {
    return this.requestJson<EntrySidecar>(
      `/api/sidecar?id=${encodeURIComponent(id)}`
    );
  }

  async writeSidecar(id: string, sidecar: EntrySidecar): Promise<void> {
    await this.requestJson(`/api/sidecar?id=${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(sidecar),
    });
  }

  async listRecipes(): Promise<Recipe[]> {
    const data = await this.requestJson<{ recipes: Recipe[] }>("/api/recipes");
    return data.recipes;
  }

  async saveRecipe(recipe: Recipe): Promise<Recipe> {
    return this.requestJson<Recipe>("/api/recipes", {
      method: "POST",
      body: JSON.stringify(recipe),
    });
  }

  async listReceipts(filter?: {
    entryId?: string;
    recipeId?: string;
  }): Promise<UsageReceipt[]> {
    const qs = new URLSearchParams();
    if (filter?.entryId) qs.set("entryId", filter.entryId);
    if (filter?.recipeId) qs.set("recipeId", filter.recipeId);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const data = await this.requestJson<{ receipts: UsageReceipt[] }>(
      `/api/receipts${suffix}`
    );
    return data.receipts;
  }

  async createReceipt(
    receipt: Omit<UsageReceipt, "id" | "created_at">
  ): Promise<UsageReceipt> {
    return this.requestJson<UsageReceipt>("/api/receipts", {
      method: "POST",
      body: JSON.stringify(receipt),
    });
  }

  async listEvidence(entryId: string): Promise<EvidenceItem[]> {
    const data = await this.requestJson<{ items: EvidenceItem[] }>(
      `/api/evidence?id=${encodeURIComponent(entryId)}`
    );
    return data.items;
  }

  async uploadEvidence(item: EvidenceUpload): Promise<EvidenceItem> {
    return this.requestJson<EvidenceItem>("/api/evidence", {
      method: "POST",
      body: JSON.stringify(item),
    });
  }

  async inspectTargets(
    id?: string,
    scope: "global" | "project" = "project"
  ): Promise<TargetLinkStatus[]> {
    const qs = new URLSearchParams();
    if (id) qs.set("id", id);
    qs.set("scope", scope);
    const data = await this.requestJson<{ targets: TargetLinkStatus[] }>(
      `/api/targets?${qs.toString()}`
    );
    return data.targets;
  }

  async syncTarget(
    id: string,
    target: AgentTarget,
    scope: "global" | "project",
    strategy: "symlink" | "copy" = "copy"
  ): Promise<TargetLinkStatus> {
    return this.requestJson<TargetLinkStatus>("/api/targets/sync", {
      method: "POST",
      body: JSON.stringify({ id, target, scope, strategy, action: "link", confirmBackup: true }),
    });
  }

  async unlinkTarget(
    id: string,
    target: AgentTarget,
    scope: "global" | "project"
  ): Promise<TargetLinkStatus> {
    return this.requestJson<TargetLinkStatus>("/api/targets/sync", {
      method: "POST",
      body: JSON.stringify({ id, target, scope, action: "unlink" }),
    });
  }

  async setActiveProjectDir(projectDir: string): Promise<QuireConfig> {
    return this.requestJson<QuireConfig>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ projectDir }),
    });
  }

  async addProjectDir(projectDir: string): Promise<QuireConfig> {
    return this.setActiveProjectDir(projectDir);
  }

  async scanProject(projectDir?: string): Promise<ProjectScanResult> {
    const qs = projectDir ? `?dir=${encodeURIComponent(projectDir)}` : "";
    return this.requestJson<ProjectScanResult>(`/api/projects/scan${qs}`);
  }

  async importProjectFile(
    projectDir: string,
    relPath: string
  ): Promise<VaultEntry> {
    return this.requestJson<VaultEntry>("/api/projects/scan", {
      method: "POST",
      body: JSON.stringify({ projectDir, relPath }),
    });
  }

  async runAudit(): Promise<AuditReport> {
    return this.requestJson<AuditReport>("/api/audit");
  }

  subscribeChanges(onEvent: (ev: VaultWatchEvent) => void): () => void {
    const es = new EventSource("/api/events");
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as VaultWatchEvent;
        onEvent(parsed);
      } catch {
        // Ignore malformed SSE message
      }
    };
    return () => {
      es.close();
    };
  }
}
