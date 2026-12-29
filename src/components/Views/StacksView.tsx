import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plus, ReceiptText, Save } from "lucide-react";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type DispatchMode,
  type EntrySidecar,
  type QuireConfig,
  type Recipe,
  type UsageReceipt,
  type VaultEntry,
} from "../../adapters/types";
import { composeContextStack, type BundleSourceDoc } from "../../core/recipes";
import { LocalTestPanel } from "../LocalTest/LocalTestPanel";
import { AgentLogo } from "../shared/AgentLogo";
import { AnimatedCopyIcon } from "../shared/AnimatedCopyIcon";
import { ApplePopup } from "../shared/ApplePopup";
import { OutcomeBadge, ReceiptAgentPill, formatTimestamp } from "../shared/AgentBadge";
import { StackFlowDiagram } from "../Visuals/StackFlowDiagram";

const TAB_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0 };

interface StacksViewProps {
  mode: "demo-sandbox" | "astro-local";
  sessionToken: string;
  config: QuireConfig | null;
  entries: VaultEntry[];
  entryContents: Record<string, string>;
  recipes: Recipe[];
  receipts: UsageReceipt[];
  activeRecipe: Recipe | null;
  activeEntry: VaultEntry | null;
  customPromptId: string | null;
  promptSidecar: EntrySidecar | null;
  bundleAgent: AgentTarget;
  dispatchMode: DispatchMode;
  attachedSkillIds: string[];
  attachedRuleIds: string[];
  variableValues: Record<string, string>;
  activeProjectName: string;
  onSelectRecipe: (id: string) => void;
  onSelectCustomPrompt: (entryId: string) => void;
  onSaveNewStack: (title: string) => Promise<void>;
  onSaveStackToProject: () => Promise<void>;
  onExportStackCard?: () => void;
  onLogLocalReceipt: (modelLabel: string, outputSummary: string) => void;
  onBundleAgentChange: (ag: AgentTarget) => void;
  onDispatchModeChange: (m: DispatchMode) => void;
  onToggleSkill: (id: string) => void;
  onToggleRule: (id: string) => void;
  onVariableChange: (name: string, val: string) => void;
  onApplyVariableCase: (values: Record<string, string>) => void;
  onCopyStack: (
    rendered: string,
    tokens: number,
    components: {
      prompt: { id: string; sha: string };
      skills: Array<{ id: string; sha: string }>;
      rules: Array<{ id: string; sha: string }>;
    }
  ) => Promise<void>;
  onOpenLogReceipt: () => void;
}

export function StacksView({
  mode,
  sessionToken,
  config,
  entries,
  entryContents,
  recipes,
  receipts,
  activeRecipe,
  activeEntry,
  customPromptId,
  promptSidecar,
  bundleAgent,
  dispatchMode,
  attachedSkillIds,
  attachedRuleIds,
  variableValues,
  activeProjectName,
  onSelectRecipe,
  onSelectCustomPrompt,
  onSaveNewStack,
  onSaveStackToProject,
  onExportStackCard,
  onLogLocalReceipt,
  onBundleAgentChange,
  onDispatchModeChange,
  onToggleSkill,
  onToggleRule,
  onVariableChange,
  onApplyVariableCase,
  onCopyStack,
  onOpenLogReceipt,
}: StacksViewProps) {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [creatingStack, setCreatingStack] = useState(false);
  const [newStackTitle, setNewStackTitle] = useState("");

  const promptsList = useMemo(() => entries.filter((e) => e.kind === "prompt"), [entries]);
  const skillsList = useMemo(() => entries.filter((e) => e.kind === "skill"), [entries]);
  const rulesForAgent = useMemo(
    () =>
      entries.filter(
        (e) =>
          e.kind === "rule" &&
          (e.agentOwner === bundleAgent ||
            e.targetStates[bundleAgent] === "linked" ||
            e.targetStates[bundleAgent] === "copied-drifted")
      ),
    [entries, bundleAgent]
  );

  const basePromptEntry = useMemo(() => {
    if (customPromptId) {
      return entries.find((e) => e.id === customPromptId) ?? activeEntry;
    }
    if (activeRecipe) {
      return entries.find((e) => e.id === activeRecipe.prompt) ?? activeEntry;
    }
    return activeEntry;
  }, [customPromptId, activeRecipe, entries, activeEntry]);

  const composed = useMemo(() => {
    if (!basePromptEntry) return null;
    const toDoc = (e: VaultEntry): BundleSourceDoc => ({
      id: e.id,
      title: e.title,
      content: entryContents[e.id] ?? "",
      sha: e.headSha,
      dirty: e.dirty,
    });
    const skillDocs = entries
      .filter((e) => attachedSkillIds.includes(e.id) && e.id !== basePromptEntry.id)
      .map(toDoc);
    const ruleDocs = entries
      .filter((e) => attachedRuleIds.includes(e.id) && e.id !== basePromptEntry.id)
      .map(toDoc);

    return composeContextStack({
      agent: bundleAgent,
      dispatchMode,
      promptDoc: toDoc(basePromptEntry),
      skillDocs,
      ruleDocs,
      variables: variableValues,
    });
  }, [
    basePromptEntry,
    entries,
    entryContents,
    attachedSkillIds,
    attachedRuleIds,
    bundleAgent,
    dispatchMode,
    variableValues,
  ]);

  async function handleCopy() {
    if (!composed) return;
    const promptComp = composed.components.find((c) => c.role === "prompt")!;
    const skillComps = composed.components
      .filter((c) => c.role === "skill")
      .map((c) => ({ id: c.id, sha: c.sha }));
    const ruleComps = composed.components
      .filter((c) => c.role === "rule")
      .map((c) => ({ id: c.id, sha: c.sha }));

    await onCopyStack(composed.renderedText, composed.combinedTokens, {
      prompt: { id: promptComp.id, sha: promptComp.sha },
      skills: skillComps,
      rules: ruleComps,
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="container-studio py-8 sm:py-10">
      {/* Minimal Header + Preset Pills */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="type-title text-[var(--color-text-primary)]">Stacks</h1>

        <div className="flex flex-wrap items-center gap-1.5">
          {recipes.map((r) => {
            const active = !customPromptId && activeRecipe?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRecipe(r.id)}
                className={`pressable relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="stack-preset-pill"
                    transition={TAB_SPRING}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--color-bg-subtle)]"
                  />
                )}
                {r.title}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCreatingStack((v) => !v)}
            className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            Save Stack
          </button>
        </div>
      </div>

      {creatingStack && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newStackTitle.trim()) return;
            await onSaveNewStack(newStackTitle.trim());
            setNewStackTitle("");
            setCreatingStack(false);
          }}
          className="mb-6 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            autoFocus
            required
            value={newStackTitle}
            onChange={(e) => setNewStackTitle(e.target.value)}
            placeholder="Stack name..."
            className="min-w-[220px] flex-1 max-w-sm rounded-full bg-[var(--color-bg-surface)] px-4 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] outline-none"
          />
          <button
            type="submit"
            className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
          >
            Save
          </button>
        </form>
      )}

      {/* Live Visual Flow Diagram — explains what Stacks does at a single glance */}
      <ApplePopup delay={0.03} className="mb-8">
        <StackFlowDiagram
          promptName={basePromptEntry?.title ?? "prompt.md"}
          skillCount={attachedSkillIds.length}
          ruleCount={attachedRuleIds.length}
          targetAgent={bundleAgent}
          dispatchMode={dispatchMode}
          combinedTokens={composed?.combinedTokens ?? 0}
        />
      </ApplePopup>

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        {/* Left: Interactive Lanes */}
        <div className="space-y-7 lg:col-span-7">
          {/* Target AI Tool with sliding pill */}
          <section className="space-y-3">
            <h2 className="type-h3 text-[var(--color-text-primary)]">Target</h2>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[var(--color-bg-surface)] p-1">
              {ALL_AGENT_TARGETS.map((ag) => {
                const active = bundleAgent === ag;
                return (
                  <button
                    key={ag}
                    type="button"
                    onClick={() => onBundleAgentChange(ag)}
                    className={`pressable relative inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "text-[var(--color-accent-ink)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="stack-agent-pill"
                        transition={TAB_SPRING}
                        className="absolute inset-0 -z-10 rounded-full bg-[var(--color-accent-tint)]"
                      />
                    )}
                    <AgentLogo agent={ag} size={14} />
                    <span>{AGENT_META[ag].short}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Prompt + Skills + Rules */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="type-h3 text-[var(--color-text-primary)]">Files</h2>
              {promptsList.length > 0 && (
                <select
                  value={basePromptEntry?.id ?? ""}
                  onChange={(e) => e.target.value && onSelectCustomPrompt(e.target.value)}
                  aria-label="Prompt file"
                  className="rounded-full bg-[var(--color-bg-surface)] px-3.5 py-1.5 font-mono type-caption text-[var(--color-text-primary)] outline-none"
                >
                  {promptsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-2">
              {skillsList.map((skill) => {
                const checked = attachedSkillIds.includes(skill.id);
                return (
                  <label
                    key={skill.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--color-bg-surface)] px-4 py-3 text-sm transition-colors hover:bg-[var(--color-bg-subtle)]"
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleSkill(skill.id)}
                        className="h-4 w-4 accent-[var(--color-accent-solid)]"
                      />
                      <span className="font-medium text-[var(--color-text-primary)]">
                        {skill.title}
                      </span>
                    </span>
                    <span className="font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                      {skill.tokensBody} tok
                    </span>
                  </label>
                );
              })}

              {rulesForAgent.map((rule) => {
                const checked = attachedRuleIds.includes(rule.id);
                return (
                  <label
                    key={rule.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--color-bg-surface)] px-4 py-3 text-sm transition-colors hover:bg-[var(--color-bg-subtle)]"
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleRule(rule.id)}
                        className="h-4 w-4 accent-[var(--color-accent-solid)]"
                      />
                      <span className="font-mono text-sm text-[var(--color-text-primary)]">
                        {rule.title}
                      </span>
                    </span>
                    <span className="font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                      {rule.tokensTotal} tok
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* Variables */}
          {composed && composed.variables.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="type-h3 text-[var(--color-text-primary)]">Inputs</h2>
                {promptSidecar && promptSidecar.cases.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const found = promptSidecar.cases.find((c) => c.id === e.target.value);
                      if (found) onApplyVariableCase(found.values);
                    }}
                    aria-label="Load example"
                    className="rounded-full bg-[var(--color-bg-subtle)] px-3 py-1.5 type-caption text-[var(--color-text-secondary)] outline-none"
                  >
                    <option value="">Examples</option>
                    {promptSidecar.cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-3">
                {composed.variables.map((varName) => (
                  <div key={varName} className="space-y-1">
                    <label className="block font-mono type-caption text-[var(--color-text-secondary)]">
                      {varName}
                    </label>
                    <textarea
                      rows={2}
                      value={variableValues[varName] ?? ""}
                      onChange={(e) => onVariableChange(varName, e.target.value)}
                      className="w-full rounded-xl bg-[var(--color-bg-surface)] px-4 py-2.5 font-mono text-sm text-[var(--color-text-primary)] outline-none"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Actions + Past Runs */}
        <div className="space-y-8 lg:col-span-5">
          <section className="space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-6">
            {/* Short vs Full sliding switch */}
            <div className="grid grid-cols-2 gap-1 rounded-full bg-[var(--color-bg-canvas)] p-1">
              {(
                [
                  { id: "reference", label: "Short" },
                  { id: "inline", label: "Full" },
                ] as const
              ).map((m) => {
                const active = dispatchMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onDispatchModeChange(m.id)}
                    className={`pressable relative rounded-full py-2 text-sm font-medium transition-colors ${
                      active
                        ? "text-[var(--color-accent-ink)]"
                        : "text-[var(--color-text-secondary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="stack-mode-pill"
                        transition={TAB_SPRING}
                        className="absolute inset-0 -z-10 rounded-full bg-[var(--color-accent-tint)]"
                      />
                    )}
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!composed}
                className="pressable btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium disabled:opacity-40"
              >
                <AnimatedCopyIcon copied={copied} />
                <span>{copied ? "Copied" : "Copy Stack"}</span>
              </button>

              <button
                type="button"
                onClick={onOpenLogReceipt}
                className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-2.5 ps-3.5 pe-4 text-sm font-medium"
              >
                <ReceiptText className="h-4 w-4" strokeWidth={1.75} />
                Log
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onSaveStackToProject()}
                className="pressable btn-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
              >
                <Save className="h-4 w-4" strokeWidth={1.75} />
                Save to {activeProjectName}
              </button>
              {onExportStackCard && (
                <button
                  type="button"
                  onClick={onExportStackCard}
                  className="pressable btn-secondary rounded-full px-4 py-2 text-sm font-medium"
                >
                  Card
                </button>
              )}
            </div>

            {composed && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="type-caption font-medium text-[var(--color-accent-ink)] hover:underline"
                >
                  {showPreview ? "Hide output" : "Preview output"}
                </button>
                {showPreview && (
                  <pre className="mt-3 max-h-56 overflow-auto rounded-xl bg-[var(--color-bg-canvas)] p-4 font-mono type-caption leading-relaxed text-[var(--color-text-secondary)] whitespace-pre-wrap break-words">
                    {composed.renderedText}
                  </pre>
                )}
              </div>
            )}
          </section>

          {composed && (
            <LocalTestPanel
              mode={mode}
              sessionToken={sessionToken}
              config={config}
              renderedPrompt={composed.renderedText}
              entryId={basePromptEntry?.id}
              onLogLocalReceipt={onLogLocalReceipt}
            />
          )}

          <section className="space-y-3">
            <h2 className="type-h3 text-[var(--color-text-primary)]">Runs</h2>
            <div className="space-y-2.5">
              {receipts.slice(0, 5).map((rec) => (
                <div
                  key={rec.id}
                  className="space-y-1.5 rounded-2xl bg-[var(--color-bg-surface)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <ReceiptAgentPill agent={rec.agent} />
                    <OutcomeBadge outcome={rec.outcome} />
                  </div>
                  <p className="type-note text-[var(--color-text-primary)]">{rec.note}</p>
                  <p className="font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                    {rec.combined_tokens_est} tok {formatTimestamp(rec.created_at)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
