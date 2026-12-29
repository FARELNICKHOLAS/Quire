import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { APPLE_EASE, APPLE_SPRING } from "./shared/ApplePopup";
import { DemoSnapshotAdapter } from "../adapters/demo-adapter";
import { HttpVaultAdapter } from "../adapters/http-adapter";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type AuditReport,
  type CreateEntryInput,
  type DispatchMode,
  type EntryDocument,
  type EntrySidecar,
  type EvidenceItem,
  type EvidenceUpload,
  type QuireConfig,
  type ReceiptAgent,
  type ReceiptOutcome,
  type Recipe,
  type Revision,
  type TargetLinkStatus,
  type UsageReceipt,
  type VaultAdapter,
  type VaultEntry,
} from "../adapters/types";
import { computeWordDiff } from "../core/diff";
import { formatReceiptSha, getRecipeRuleIds } from "../core/recipes";
import { CardExporterModal } from "./CardExporter/CardExporterModal";
import { CommandPalette } from "./Modals/CommandPalette";
import {
  LogReceiptModal,
  NewEntryModal,
  SafeSyncConfirmModal,
  SnapshotModal,
} from "./Modals/StudioModals";
import { TopNav, type StudioSpace } from "./TopNav";
import { GuideView } from "./Views/GuideView";
import { HealthView } from "./Views/HealthView";
import { LibraryView, type LibraryTab } from "./Views/LibraryView";
import { StacksView } from "./Views/StacksView";
import { SyncView } from "./Views/SyncView";

interface ToastNotice {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function Workspace({
  initialMode,
  sessionToken = "",
}: {
  initialMode: "demo" | "local";
  sessionToken?: string;
}) {
  const adapterRef = useRef<VaultAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current =
      initialMode === "local"
        ? new HttpVaultAdapter(sessionToken)
        : new DemoSnapshotAdapter();
  }
  const adapter = adapterRef.current;
  const reduced = useReducedMotion();
  const spaceMotion = reduced
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.14 },
      }
    : {
        initial: { opacity: 0, y: 10, scale: 0.99, filter: "blur(3px)" },
        animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
        exit: { opacity: 0, y: -6, scale: 0.995, filter: "blur(2px)" },
        transition: { duration: 0.24, ease: APPLE_EASE },
      };

  const [activeSpace, setActiveSpace] = useState<StudioSpace>("library");
  const [libraryTab, setLibraryTab] = useState<LibraryTab>("write");
  const [compareBaseId, setCompareBaseId] = useState<string | null>(null);

  const [config, setConfig] = useState<QuireConfig | null>(null);
  const [syncScope, setSyncScope] = useState<"project" | "global">("project");
  const [customPromptId, setCustomPromptId] = useState<string | null>(null);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [entryContents, setEntryContents] = useState<Record<string, string>>({});
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [receipts, setReceipts] = useState<UsageReceipt[]>([]);
  const [allTargets, setAllTargets] = useState<TargetLinkStatus[]>([]);
  const [audit, setAudit] = useState<AuditReport | null>(null);

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(
    "skills/strict-json-review/SKILL.md"
  );
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(
    "pr-review-strict"
  );
  const [activeDoc, setActiveDoc] = useState<EntryDocument | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [selectedSha, setSelectedSha] = useState<string>("WORKING");
  const [revisionTextCache, setRevisionTextCache] = useState<Record<string, string>>({});
  const [sidecar, setSidecar] = useState<EntrySidecar | null>(null);
  const [promptSidecar, setPromptSidecar] = useState<EntrySidecar | null>(null);
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);

  // Stack composer state
  const [bundleAgent, setBundleAgent] = useState<AgentTarget>("claude");
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>("reference");
  const [attachedSkillIds, setAttachedSkillIds] = useState<string[]>([
    "skills/strict-json-review/SKILL.md",
  ]);
  const [attachedRuleIds, setAttachedRuleIds] = useState<string[]>([
    "rules/claude/CLAUDE.md",
  ]);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({
    pr_ref: "PR #412 (feat/invoice-v2-extractor)",
    schema: "InvoiceV2 { invoice_id: string (req), currency: 'USD'|'EUR', total_cents: int }",
    prompt: "Extract invoice JSON. On missing fields, emit null so downstream Zod doesn't throw.",
    output: '{"invoice_id": null, "currency": "usd", "total_cents": "14900"}',
  });

  // Modals & Toast
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptDefaults, setReceiptDefaults] = useState<{
    agent?: ReceiptAgent;
    modelLabel?: string;
    note?: string;
  }>({});
  const [newEntryModalOpen, setNewEntryModalOpen] = useState(false);
  const [cardExporterState, setCardExporterState] = useState<{
    open: boolean;
    kind: "stack" | "diff";
  }>({ open: false, kind: "stack" });
  const [pendingSafeSync, setPendingSafeSync] = useState<{
    status: TargetLinkStatus;
    strategy: "copy" | "symlink";
  } | null>(null);
  const [lastCopiedMeta, setLastCopiedMeta] = useState<{
    tokens: number;
    prompt: { id: string; sha: string };
    skills: Array<{ id: string; sha: string }>;
    rules: Array<{ id: string; sha: string }>;
  } | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, actionLabel, onAction });
      toastTimerRef.current = window.setTimeout(() => setToast(null), 5000);
    },
    []
  );

  const refreshVault = useCallback(async (scopeOverride?: "project" | "global") => {
    const scopeToUse = scopeOverride ?? syncScope;
    const [cfg, list, recList, recptList, targets, auditRep] = await Promise.all([
      adapter.getConfig(),
      adapter.listEntries(),
      adapter.listRecipes(),
      adapter.listReceipts(),
      adapter.inspectTargets(undefined, scopeToUse),
      adapter.runAudit(),
    ]);
    setConfig(cfg);
    setEntries(list);
    setRecipes(recList);
    setReceipts(recptList);
    setAllTargets(targets);
    setAudit(auditRep);

    if (list.length > 0) {
      setSelectedEntryId((curr) =>
        curr && list.some((e) => e.id === curr) ? curr : list[0].id
      );
    }

    const contentPairs = await Promise.all(
      list.map(async (e) => {
        const d = await adapter.readEntry(e.id);
        return [e.id, d.content] as const;
      })
    );
    setEntryContents(Object.fromEntries(contentPairs));
  }, [adapter, syncScope]);

  const refreshEntryDetails = useCallback(
    async (entryId: string) => {
      const [doc, revs, sc, evs] = await Promise.all([
        adapter.readEntry(entryId),
        adapter.getRevisions(entryId),
        adapter.readSidecar(entryId),
        adapter.listEvidence(entryId),
      ]);
      setActiveDoc(doc);
      setRevisions(revs);
      setSidecar(sc);
      setEvidence(evs);

      const cacheEntries = await Promise.all(
        revs.map(async (r) => [r.sha, await adapter.getRevisionContent(entryId, r.sha)] as const)
      );
      setRevisionTextCache(Object.fromEntries(cacheEntries));
    },
    [adapter]
  );

  useEffect(() => {
    void refreshVault();
  }, [refreshVault]);

  useEffect(() => {
    if (!adapter.subscribeChanges || adapter.mode !== "astro-local") return;
    return adapter.subscribeChanges((ev) => {
      if (ev.entryId && ev.entryId === selectedEntryId) {
        showToast(
          `File updated on disk (${ev.entryId})`,
          "Reload",
          () => {
            void refreshVault();
            void refreshEntryDetails(ev.entryId!);
          }
        );
      } else {
        void refreshVault();
      }
    });
  }, [adapter, selectedEntryId, refreshVault, refreshEntryDetails, showToast]);

  useEffect(() => {
    if (!selectedEntryId) return;
    setSelectedSha("WORKING");
    void refreshEntryDetails(selectedEntryId);
  }, [selectedEntryId, refreshEntryDetails]);

  const activeEntry = useMemo(
    () => entries.find((e) => e.id === selectedEntryId) ?? null,
    [entries, selectedEntryId]
  );

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0] ?? null,
    [recipes, selectedRecipeId]
  );

  const activeProjectName = useMemo(() => {
    const dir = config?.active_project_dir ?? "";
    return dir.split(/[\\/]/).filter(Boolean).pop() ?? "project";
  }, [config]);

  useEffect(() => {
    const promptId = customPromptId ?? activeRecipe?.prompt;
    if (!promptId) return;
    adapter
      .readSidecar(promptId)
      .then(setPromptSidecar)
      .catch(() => setPromptSidecar(null));
  }, [adapter, activeRecipe, customPromptId]);

  const handleSelectRecipe = useCallback(
    async (recipeId: string) => {
      const rec = recipes.find((r) => r.id === recipeId);
      if (!rec) return;
      setCustomPromptId(null);
      setSelectedRecipeId(rec.id);
      setBundleAgent(rec.default_agent);
      setDispatchMode(rec.dispatch_mode);
      setAttachedSkillIds([...rec.skills]);
      setAttachedRuleIds(getRecipeRuleIds(rec, rec.default_agent));

      try {
        const sc = await adapter.readSidecar(rec.prompt);
        setPromptSidecar(sc);
        if (sc.cases[0]) {
          setVariableValues({ ...sc.cases[0].values });
        }
      } catch {
        // Prompt may have no saved cases yet
      }
    },
    [recipes, adapter]
  );

  const handleSaveNewStack = useCallback(
    async (title: string) => {
      const promptId = customPromptId ?? activeRecipe?.prompt ?? activeEntry?.id;
      if (!promptId) return;
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "") || `stack-${Date.now().toString(36)}`;
      const saved = await adapter.saveRecipe({
        id: slug,
        title,
        default_agent: bundleAgent,
        prompt: promptId,
        skills: [...attachedSkillIds],
        rules: {
          claude: bundleAgent === "claude" ? [...attachedRuleIds] : ["rules/claude/CLAUDE.md"],
          codex: bundleAgent === "codex" ? [...attachedRuleIds] : ["rules/codex/AGENTS.md"],
          agy: bundleAgent === "agy" ? [...attachedRuleIds] : ["rules/agy/GEMINI.md"],
          cursor:
            bundleAgent === "cursor"
              ? [...attachedRuleIds]
              : ["rules/cursor/core-conventions.mdc"],
        },
        dispatch_mode: dispatchMode,
      });
      setCustomPromptId(null);
      setSelectedRecipeId(saved.id);
      await refreshVault();
      showToast(`Saved stack "${saved.title}"`);
    },
    [
      adapter,
      customPromptId,
      activeRecipe,
      activeEntry,
      bundleAgent,
      attachedSkillIds,
      attachedRuleIds,
      dispatchMode,
      refreshVault,
      showToast,
    ]
  );

  const handleSaveEntryToProject = useCallback(
    async (entryId: string, target: AgentTarget = bundleAgent) => {
      const saved = await adapter.syncTarget(entryId, target, "project", "copy");
      await refreshVault("project");
      showToast(`Saved to ${saved.destinationPath}`);
    },
    [adapter, bundleAgent, refreshVault, showToast]
  );

  const handleSaveStackToProject = useCallback(async () => {
    const promptId = customPromptId ?? activeRecipe?.prompt ?? activeEntry?.id;
    const idsToSave = [
      ...(promptId ? [promptId] : []),
      ...attachedSkillIds,
      ...attachedRuleIds,
    ];
    const unique = [...new Set(idsToSave)];
    for (const id of unique) {
      await adapter.syncTarget(id, bundleAgent, "project", "copy");
    }
    await refreshVault("project");
    showToast(
      `Saved ${unique.length} ${unique.length === 1 ? "file" : "files"} into ${activeProjectName} for ${AGENT_META[bundleAgent].short}`
    );
  }, [
    adapter,
    customPromptId,
    activeRecipe,
    activeEntry,
    attachedSkillIds,
    attachedRuleIds,
    bundleAgent,
    refreshVault,
    activeProjectName,
    showToast,
  ]);

  const handleBundleAgentChange = useCallback(
    (ag: AgentTarget) => {
      setBundleAgent(ag);
      if (activeRecipe) {
        setAttachedRuleIds(getRecipeRuleIds(activeRecipe, ag));
      } else {
        const ownerRules = entries
          .filter((e) => e.kind === "rule" && e.agentOwner === ag)
          .map((e) => e.id);
        setAttachedRuleIds(ownerRules);
      }
    },
    [activeRecipe, entries]
  );

  const handleEditorChange = useCallback(
    async (nextContent: string) => {
      if (!selectedEntryId || !activeDoc) return;
      try {
        const updated = await adapter.writeEntry(
          selectedEntryId,
          nextContent,
          activeDoc.mtimeMs
        );
        setActiveDoc(updated);
        setEntryContents((prev) => ({ ...prev, [selectedEntryId]: nextContent }));
        const [list, auditRep] = await Promise.all([
          adapter.listEntries(),
          adapter.runAudit(),
        ]);
        setEntries(list);
        setAudit(auditRep);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "File changed externally",
          "Reload",
          () => void refreshEntryDetails(selectedEntryId)
        );
      }
    },
    [adapter, selectedEntryId, activeDoc, refreshEntryDetails, showToast]
  );

  const handleCommitSnapshot = useCallback(
    async (message: string) => {
      if (!selectedEntryId) return;
      const rev = await adapter.createSnapshot(selectedEntryId, message);
      await Promise.all([refreshVault(), refreshEntryDetails(selectedEntryId)]);
      setSelectedSha(rev.sha);
      showToast(`Saved version ${rev.shortSha}`);
    },
    [adapter, selectedEntryId, refreshVault, refreshEntryDetails, showToast]
  );

  const handleRestoreRevision = useCallback(
    async (sha: string) => {
      if (!selectedEntryId) return;
      const historical = revisionTextCache[sha];
      if (historical === undefined) return;
      const updated = await adapter.writeEntry(selectedEntryId, historical);
      setActiveDoc(updated);
      setSelectedSha("WORKING");
      setLibraryTab("write");
      await refreshVault();
      showToast(
        `Restored ${sha.slice(0, 7)} into editor`,
        "Save Version",
        () => setSnapshotModalOpen(true)
      );
    },
    [adapter, selectedEntryId, revisionTextCache, refreshVault, showToast]
  );

  const handleCopyStack = useCallback(
    async (
      rendered: string,
      tokens: number,
      components: {
        prompt: { id: string; sha: string };
        skills: Array<{ id: string; sha: string }>;
        rules: Array<{ id: string; sha: string }>;
      }
    ) => {
      try {
        await navigator.clipboard.writeText(rendered);
      } catch {
        // Fallback when clipboard unavailable
      }
      setLastCopiedMeta({ tokens, ...components });
      showToast(
        `Copied ${tokens.toLocaleString()} tokens for ${AGENT_META[bundleAgent].short}`,
        "Log Run",
        () => setReceiptModalOpen(true)
      );
    },
    [bundleAgent, showToast]
  );

  const handleCreateReceipt = useCallback(
    async (data: {
      agent: ReceiptAgent;
      model_label?: string;
      outcome: ReceiptOutcome;
      note: string;
    }) => {
      const promptEntry =
        (activeRecipe && entries.find((e) => e.id === activeRecipe.prompt)) ||
        activeEntry;
      if (!promptEntry) return;

      const promptRef = lastCopiedMeta?.prompt ?? {
        id: promptEntry.id,
        sha: formatReceiptSha(promptEntry.headSha, promptEntry.dirty),
      };
      const skillRefs =
        lastCopiedMeta?.skills ??
        entries
          .filter((e) => attachedSkillIds.includes(e.id) && e.id !== promptEntry.id)
          .map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) }));
      const ruleRefs =
        lastCopiedMeta?.rules ??
        entries
          .filter((e) => attachedRuleIds.includes(e.id))
          .map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) }));

      await adapter.createReceipt({
        recipe_id: activeRecipe?.id,
        agent: data.agent,
        model_label: data.model_label,
        prompt: promptRef,
        skills_used: skillRefs,
        rules_active: ruleRefs,
        combined_tokens_est: lastCopiedMeta?.tokens ?? promptEntry.tokensTotal,
        outcome: data.outcome,
        note: data.note,
      });

      setReceipts(await adapter.listReceipts());
      showToast("Saved run receipt");
    },
    [
      adapter,
      activeRecipe,
      activeEntry,
      entries,
      attachedSkillIds,
      attachedRuleIds,
      lastCopiedMeta,
      showToast,
    ]
  );

  const executeSync = useCallback(
    async (status: TargetLinkStatus, strategy: "copy" | "symlink") => {
      const updated = await adapter.syncTarget(
        status.entryId,
        status.target,
        status.scope,
        strategy
      );
      await refreshVault(status.scope);
      showToast(
        strategy === "copy"
          ? `Saved to ${updated.destinationPath}`
          : `Linked to ${updated.destinationPath}`
      );
    },
    [adapter, refreshVault, showToast]
  );

  const handleSyncClick = useCallback(
    (status: TargetLinkStatus, strategy: "copy" | "symlink") => {
      if (status.state === "copied-drifted") {
        setPendingSafeSync({ status, strategy });
        return;
      }
      void executeSync(status, strategy);
    },
    [executeSync]
  );

  const handleUnlink = useCallback(
    async (status: TargetLinkStatus) => {
      await adapter.unlinkTarget(status.entryId, status.target, status.scope);
      await refreshVault(status.scope);
      showToast(`Removed link from ${AGENT_META[status.target].label}`);
    },
    [adapter, refreshVault, showToast]
  );

  const handleSelectProjectDir = useCallback(
    async (dir: string) => {
      const nextCfg = await adapter.setActiveProjectDir(dir);
      setConfig(nextCfg);
      await refreshVault("project");
      const short = dir.split(/[\\/]/).filter(Boolean).pop() ?? dir;
      showToast(`Active project set to ${short}`);
    },
    [adapter, refreshVault, showToast]
  );

  const handleAddNote = useCallback(
    async (agent: AgentTarget, outcome: ReceiptOutcome, text: string) => {
      if (!selectedEntryId || !sidecar) return;
      const targetSha =
        selectedSha === "WORKING" ? revisions[0]?.sha ?? "" : selectedSha;
      const next: EntrySidecar = {
        ...sidecar,
        notes: [
          {
            id: `note-${Date.now().toString(36)}`,
            sha: targetSha,
            agent,
            outcome,
            text,
            createdAt: new Date().toISOString(),
          },
          ...sidecar.notes,
        ],
      };
      await adapter.writeSidecar(selectedEntryId, next);
      await Promise.all([refreshVault(), refreshEntryDetails(selectedEntryId)]);
      showToast("Note saved");
    },
    [
      adapter,
      selectedEntryId,
      sidecar,
      selectedSha,
      revisions,
      refreshVault,
      refreshEntryDetails,
      showToast,
    ]
  );

  const handleAddEvidence = useCallback(
    async (item: EvidenceUpload) => {
      if (!adapter.uploadEvidence || !selectedEntryId) return;
      await adapter.uploadEvidence(item);
      await Promise.all([refreshVault(), refreshEntryDetails(selectedEntryId)]);
      showToast("Saved before and after proof");
    },
    [adapter, selectedEntryId, refreshVault, refreshEntryDetails, showToast]
  );

  const handleCreateEntry = useCallback(
    async (input: CreateEntryInput) => {
      const created = await adapter.createEntry(input);
      await refreshVault();
      setSelectedEntryId(created.id);
      setActiveSpace("library");
      setLibraryTab("write");
      showToast(`Created ${created.title}`);
    },
    [adapter, refreshVault, showToast]
  );

  const handleResetDemo = useCallback(async () => {
    if (!adapter.resetDemo) return;
    await adapter.resetDemo();
    await refreshVault();
    setSelectedEntryId("skills/strict-json-review/SKILL.md");
    setSelectedRecipeId("pr-review-strict");
    setActiveSpace("library");
    setLibraryTab("write");
    await refreshEntryDetails("skills/strict-json-review/SKILL.md");
    showToast("Demo reset");
  }, [adapter, refreshVault, refreshEntryDetails, showToast]);

  // Global keyboard shortcuts (Cmd/Ctrl+K, Cmd/Ctrl+Shift+L, Cmd/Ctrl+Shift+S, Cmd/Ctrl+Shift+E)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (meta && e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setReceiptDefaults({});
        setReceiptModalOpen(true);
      } else if (meta && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setCardExporterState((prev) => ({
          open: !prev.open,
          kind: activeSpace === "stacks" ? "stack" : "diff",
        }));
      } else if (meta && e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (activeDoc?.dirty) setSnapshotModalOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeDoc, activeSpace]);

  const activePromptForReceipt = useMemo(() => {
    const p =
      (activeRecipe && entries.find((e) => e.id === activeRecipe.prompt)) ||
      activeEntry;
    return {
      id: p?.id ?? "prompts/pr-review-strict.md",
      sha: p ? formatReceiptSha(p.headSha, p.dirty) : "HEAD",
    };
  }, [activeRecipe, entries, activeEntry]);

  // Card Exporter live payload data (Stack Card & Prompt Diff Card)
  const cardData = useMemo(() => {
    const promptEntry =
      (customPromptId && entries.find((e) => e.id === customPromptId)) ||
      (activeRecipe && entries.find((e) => e.id === activeRecipe.prompt)) ||
      activeEntry;

    const stackItems: Array<{ role: string; name: string; sha: string; tokens: number }> = [];
    if (promptEntry) {
      stackItems.push({
        role: "Prompt",
        name: promptEntry.title,
        sha: formatReceiptSha(promptEntry.headSha, promptEntry.dirty),
        tokens: promptEntry.tokensTotal,
      });
    }
    for (const s of entries.filter((e) => attachedSkillIds.includes(e.id) && e.id !== promptEntry?.id)) {
      stackItems.push({
        role: "Skill",
        name: s.title,
        sha: formatReceiptSha(s.headSha, s.dirty),
        tokens: s.tokensTotal,
      });
    }
    for (const r of entries.filter((e) => attachedRuleIds.includes(e.id))) {
      stackItems.push({
        role: "Rule",
        name: r.title,
        sha: formatReceiptSha(r.headSha, r.dirty),
        tokens: r.tokensTotal,
      });
    }

    const latestContent = activeDoc?.content ?? "";
    const prevRev = revisions[1] ?? revisions[0];
    const prevContent = prevRev ? revisionTextCache[prevRev.sha] ?? latestContent : latestContent;
    const diff = computeWordDiff(prevContent, latestContent);

    const linkedAgents = activeEntry
      ? ALL_AGENT_TARGETS.filter((ag) => activeEntry.targetStates[ag] === "linked")
      : [bundleAgent];

    return {
      stackTitle: activeRecipe?.title ?? promptEntry?.title ?? "Quire Stack",
      stackSubtitle:
        activeRecipe?.description ??
        "Plain-file context stack composed in Quire across your AI coding tools.",
      stackItems,
      stackTokens: stackItems.reduce((sum, item) => sum + item.tokens, 0),
      diffTitle: activeEntry?.title ?? "Revision Diff",
      diffSubtitle:
        revisions[0]?.message ?? activeEntry?.description ?? "Word-level revision comparison",
      diffVersionTag:
        prevRev && revisions[0]
          ? `${prevRev.shortSha} to ${revisions[0].shortSha}`
          : activeEntry?.headSha.slice(0, 7) ?? "HEAD",
      diffTokens: activeEntry?.tokensTotal ?? 0,
      diffSpans: diff.spans,
      diffStats: { added: diff.addedWords, removed: diff.removedWords },
      agents: linkedAgents.length > 0 ? linkedAgents : [bundleAgent],
      evidenceSummary: evidence[0]?.caption ?? evidence[0]?.title,
    };
  }, [
    customPromptId,
    activeRecipe,
    activeEntry,
    entries,
    attachedSkillIds,
    attachedRuleIds,
    activeDoc,
    revisions,
    revisionTextCache,
    bundleAgent,
    evidence,
  ]);

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      <TopNav
        activeSpace={activeSpace}
        healthAlertCount={audit?.totalAlerts ?? 0}
        mode={adapter.mode}
        onChangeSpace={setActiveSpace}
        onOpenSearch={() => setPaletteOpen(true)}
        onOpenNew={() => setNewEntryModalOpen(true)}
        onResetDemo={adapter.resetDemo ? handleResetDemo : undefined}
      />

      <main>
        <AnimatePresence mode="wait" initial={false}>
        {activeSpace === "library" && (
          <motion.div key="space-library" {...spaceMotion}>
          <LibraryView
            entries={entries}
            entryContents={entryContents}
            selectedEntryId={selectedEntryId}
            activeEntry={activeEntry}
            activeDoc={activeDoc}
            revisions={revisions}
            selectedSha={selectedSha}
            revisionTextCache={revisionTextCache}
            sidecar={sidecar}
            evidence={evidence}
            variableValues={variableValues}
            activeTab={libraryTab}
            compareBaseId={compareBaseId}
            activeProjectName={activeProjectName}
            onSelectEntry={(id) => {
              setSelectedEntryId(id);
              setCompareBaseId(null);
              if (libraryTab === "compare") setLibraryTab("write");
            }}
            onTabChange={(tab) => {
              setLibraryTab(tab);
              if (tab !== "compare") setCompareBaseId(null);
            }}
            onSelectSha={setSelectedSha}
            onEditorChange={handleEditorChange}
            onSaveVersion={() => setSnapshotModalOpen(true)}
            onSaveToProject={() => {
              if (!activeEntry) return;
              const target = activeEntry.agentOwner ?? bundleAgent;
              void handleSaveEntryToProject(activeEntry.id, target);
            }}
            onExportDiffCard={() =>
              setCardExporterState({ open: true, kind: "diff" })
            }
            onRestoreRevision={handleRestoreRevision}
            onUseInStack={() => {
              if (activeEntry?.kind === "prompt") {
                setCustomPromptId(activeEntry.id);
              } else if (
                activeEntry?.kind === "skill" &&
                !attachedSkillIds.includes(activeEntry.id)
              ) {
                setAttachedSkillIds((prev) => [...prev, activeEntry.id]);
              }
              setActiveSpace("stacks");
            }}
            onCopyRaw={async (text) => {
              try {
                await navigator.clipboard.writeText(text);
              } catch {
                // ignore
              }
              showToast("Copied Markdown to clipboard");
            }}
            onAddNote={handleAddNote}
            onAddEvidence={handleAddEvidence}
          />
          </motion.div>
        )}

        {activeSpace === "stacks" && (
          <motion.div key="space-stacks" {...spaceMotion}>
          <StacksView
            mode={adapter.mode}
            sessionToken={sessionToken}
            config={config}
            entries={entries}
            entryContents={entryContents}
            recipes={recipes}
            receipts={receipts}
            activeRecipe={activeRecipe}
            activeEntry={activeEntry}
            customPromptId={customPromptId}
            promptSidecar={promptSidecar}
            bundleAgent={bundleAgent}
            dispatchMode={dispatchMode}
            attachedSkillIds={attachedSkillIds}
            attachedRuleIds={attachedRuleIds}
            variableValues={variableValues}
            activeProjectName={activeProjectName}
            onSelectRecipe={handleSelectRecipe}
            onSelectCustomPrompt={(id) => setCustomPromptId(id)}
            onSaveNewStack={handleSaveNewStack}
            onSaveStackToProject={handleSaveStackToProject}
            onExportStackCard={() =>
              setCardExporterState({ open: true, kind: "stack" })
            }
            onLogLocalReceipt={(modelLabel, note) => {
              setReceiptDefaults({ agent: "local", modelLabel, note });
              setReceiptModalOpen(true);
            }}
            onBundleAgentChange={handleBundleAgentChange}
            onDispatchModeChange={setDispatchMode}
            onToggleSkill={(id) =>
              setAttachedSkillIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
              )
            }
            onToggleRule={(id) =>
              setAttachedRuleIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
              )
            }
            onVariableChange={(name, val) =>
              setVariableValues((prev) => ({ ...prev, [name]: val }))
            }
            onApplyVariableCase={(vals) => {
              setVariableValues({ ...vals });
              showToast("Loaded saved example");
            }}
            onCopyStack={handleCopyStack}
            onOpenLogReceipt={() => setReceiptModalOpen(true)}
          />
          </motion.div>
        )}

        {activeSpace === "sync" && (
          <motion.div key="space-sync" {...spaceMotion}>
          <SyncView
            mode={adapter.mode}
            sessionToken={sessionToken}
            config={config}
            entries={entries}
            allTargets={allTargets}
            syncScope={syncScope}
            onChangeSyncScope={(next) => {
              setSyncScope(next);
              void refreshVault(next);
            }}
            onSelectProjectDir={handleSelectProjectDir}
            onAddProjectDir={handleSelectProjectDir}
            onScanProject={async (dir) => {
              if (!adapter.scanProject) {
                throw new Error("Project folder scan is not available");
              }
              return adapter.scanProject(dir);
            }}
            onImportProjectFile={async (dir, relPath) => {
              if (!adapter.importProjectFile) return;
              const imported = await adapter.importProjectFile(dir, relPath);
              await refreshVault();
              showToast(`Imported ${imported.title} into Library`, "Open", () => {
                setSelectedEntryId(imported.id);
                setActiveSpace("library");
                setLibraryTab("write");
              });
            }}
            onSyncTarget={handleSyncClick}
            onUnlinkTarget={handleUnlink}
            onOpenEntry={(id) => {
              setSelectedEntryId(id);
              setActiveSpace("library");
              setLibraryTab("write");
            }}
            onNotify={(msg) => showToast(msg)}
          />
          </motion.div>
        )}

        {activeSpace === "health" && (
          <motion.div key="space-health" {...spaceMotion}>
          <HealthView
            audit={audit}
            entries={entries}
            onOpenEntry={(id) => {
              setSelectedEntryId(id);
              setActiveSpace("library");
              setLibraryTab("write");
            }}
            onCompareEntries={(baseId, targetId) => {
              setSelectedEntryId(targetId);
              setCompareBaseId(baseId);
              setActiveSpace("library");
              setLibraryTab("compare");
            }}
          />
          </motion.div>
        )}

        {activeSpace === "guide" && (
          <motion.div key="space-guide" {...spaceMotion}>
          <GuideView
            mode={adapter.mode}
            config={config}
            onGoToSync={() => setActiveSpace("sync")}
            onGoToLibrary={() => setActiveSpace("library")}
            onGoToStacks={() => setActiveSpace("stacks")}
            onNotify={(msg) => showToast(msg)}
          />
          </motion.div>
        )}
        </AnimatePresence>
      </main>

      {/* Modals */}
      <CommandPalette
        open={paletteOpen}
        entries={entries}
        recipes={recipes}
        onClose={() => setPaletteOpen(false)}
        onSelectEntry={(id) => {
          setSelectedEntryId(id);
          setActiveSpace("library");
          setLibraryTab("write");
        }}
        onSelectRecipe={(id) => {
          void handleSelectRecipe(id);
          setActiveSpace("stacks");
        }}
      />

      <SnapshotModal
        open={snapshotModalOpen}
        entryTitle={activeEntry?.title ?? "file"}
        onClose={() => setSnapshotModalOpen(false)}
        onConfirm={handleCommitSnapshot}
      />

      <LogReceiptModal
        open={receiptModalOpen}
        defaultAgent={receiptDefaults.agent ?? bundleAgent}
        defaultModelLabel={receiptDefaults.modelLabel ?? ""}
        defaultNote={receiptDefaults.note ?? ""}
        recipeId={activeRecipe?.id}
        promptRef={lastCopiedMeta?.prompt ?? activePromptForReceipt}
        skillRefs={
          lastCopiedMeta?.skills ??
          entries
            .filter((e) => attachedSkillIds.includes(e.id))
            .map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) }))
        }
        ruleRefs={
          lastCopiedMeta?.rules ??
          entries
            .filter((e) => attachedRuleIds.includes(e.id))
            .map((e) => ({ id: e.id, sha: formatReceiptSha(e.headSha, e.dirty) }))
        }
        combinedTokens={lastCopiedMeta?.tokens ?? activeEntry?.tokensTotal ?? 0}
        onClose={() => {
          setReceiptModalOpen(false);
          setReceiptDefaults({});
        }}
        onConfirm={handleCreateReceipt}
      />

      <CardExporterModal
        open={cardExporterState.open}
        initialKind={cardExporterState.kind}
        stackTitle={cardData.stackTitle}
        stackSubtitle={cardData.stackSubtitle}
        stackItems={cardData.stackItems}
        stackTokens={cardData.stackTokens}
        diffTitle={cardData.diffTitle}
        diffSubtitle={cardData.diffSubtitle}
        diffVersionTag={cardData.diffVersionTag}
        diffTokens={cardData.diffTokens}
        diffSpans={cardData.diffSpans}
        diffStats={cardData.diffStats}
        agents={cardData.agents}
        evidenceSummary={cardData.evidenceSummary}
        onClose={() => setCardExporterState((prev) => ({ ...prev, open: false }))}
        onExported={(msg) => showToast(msg)}
      />

      <NewEntryModal
        open={newEntryModalOpen}
        onClose={() => setNewEntryModalOpen(false)}
        onCreate={handleCreateEntry}
      />

      <SafeSyncConfirmModal
        status={pendingSafeSync?.status ?? null}
        onClose={() => setPendingSafeSync(null)}
        onConfirm={async (st) => {
          await executeSync(st, pendingSafeSync?.strategy ?? "copy");
        }}
      />

      {/* Apple Glass Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: 20, scale: 0.94, filter: "blur(3px)" }
            }
            animate={
              reduced
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
            }
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, y: 10, scale: 0.97, filter: "blur(2px)" }
            }
            transition={reduced ? { duration: 0.14 } : APPLE_SPRING}
            className="apple-dialog-glass fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full py-2.5 ps-5 pe-3 text-sm text-[var(--color-text-primary)]"
          >
            <span>{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  setToast(null);
                }}
                className="pressable btn-primary rounded-full px-3.5 py-1 type-caption font-medium"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-full p-1 text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)]"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
