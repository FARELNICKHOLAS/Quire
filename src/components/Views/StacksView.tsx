import { useMemo, useState } from "react";
import { Check, ClipboardCopy, Plus, ReceiptText, Save } from "lucide-react";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type DispatchMode,
  type EntrySidecar,
  type Recipe,
  type UsageReceipt,
  type VaultEntry,
} from "../../adapters/types";
import { composeContextStack, type BundleSourceDoc } from "../../core/recipes";
import { OutcomeBadge, ReceiptAgentPill, formatTimestamp } from "../shared/AgentBadge";

interface StacksViewProps {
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
      <div className="mb-8">
        <h1 className="type-title text-[var(--color-text-primary)]">Stacks</h1>
        <p className="type-note mt-1.5 max-w-[56ch] text-[var(--color-text-secondary)]">
          Combine a prompt, skill, and rules for one AI tool, fill in the blanks, copy it, and log whether the run worked.
        </p>
      </div>

      {/* Stack Preset Selector + New Stack */}
      <div className="mb-8 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {recipes.map((r) => {
            const active = !customPromptId && activeRecipe?.id === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRecipe(r.id)}
                className={`pressable rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "btn-primary"
                    : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {r.title}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCreatingStack((v) => !v)}
            className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-2 ps-3.5 pe-4 text-sm font-medium"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} />
            Save as Stack
          </button>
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
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              autoFocus
              required
              value={newStackTitle}
              onChange={(e) => setNewStackTitle(e.target.value)}
              placeholder="Name this stack, e.g. Claude API Review"
              className="min-w-[240px] flex-1 max-w-md rounded-xl bg-[var(--color-bg-surface)] px-4 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] outline-none"
            />
            <button
              type="submit"
              className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
            >
              Save
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        {/* Left: Simple Composer Steps */}
        <div className="space-y-8 lg:col-span-7">
          {/* Base Prompt Picker */}
          {promptsList.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="type-h3 text-[var(--color-text-primary)]">
                Base prompt
              </h2>
              <select
                value={basePromptEntry?.id ?? ""}
                onChange={(e) => e.target.value && onSelectCustomPrompt(e.target.value)}
                aria-label="Choose base prompt"
                className="w-full rounded-xl bg-[var(--color-bg-surface)] px-4 py-2.5 text-sm text-[var(--color-text-primary)] outline-none"
              >
                {promptsList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </section>
          )}
          {/* 1. Pick AI Tool */}
          <section className="space-y-3">
            <h2 className="type-h3 text-[var(--color-text-primary)]">
              Which AI tool are you pasting into?
            </h2>
            <div className="flex flex-wrap gap-2">
              {ALL_AGENT_TARGETS.map((ag) => {
                const active = bundleAgent === ag;
                return (
                  <button
                    key={ag}
                    type="button"
                    onClick={() => onBundleAgentChange(ag)}
                    className={`pressable rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                        : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {AGENT_META[ag].label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Fill Variables */}
          {composed && composed.variables.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="type-h3 text-[var(--color-text-primary)]">
                  Fill in the blanks
                </h2>
                {promptSidecar && promptSidecar.cases.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const found = promptSidecar.cases.find((c) => c.id === e.target.value);
                      if (found) onApplyVariableCase(found.values);
                    }}
                    aria-label="Load saved example"
                    className="rounded-full bg-[var(--color-bg-subtle)] px-3.5 py-1.5 type-caption text-[var(--color-text-secondary)] outline-none"
                  >
                    <option value="">Load saved example</option>
                    {promptSidecar.cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-4">
                {composed.variables.map((varName) => (
                  <div key={varName} className="space-y-1.5">
                    <label className="block font-mono type-caption font-medium text-[var(--color-text-secondary)]">
                      {varName}
                    </label>
                    <textarea
                      rows={2}
                      value={variableValues[varName] ?? ""}
                      onChange={(e) => onVariableChange(varName, e.target.value)}
                      placeholder={`Enter ${varName}...`}
                      className="w-full rounded-xl bg-[var(--color-bg-surface)] px-4 py-3 font-mono text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] outline-none"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Included Files */}
          <section className="space-y-4">
            <h2 className="type-h3 text-[var(--color-text-primary)]">
              Included skills and rules
            </h2>
            <div className="space-y-2">
              {skillsList.map((skill) => {
                const checked = attachedSkillIds.includes(skill.id);
                return (
                  <label
                    key={skill.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--color-bg-surface)] px-4 py-3 text-sm hover:bg-[var(--color-bg-subtle)]"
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
                    className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--color-bg-surface)] px-4 py-3 text-sm hover:bg-[var(--color-bg-subtle)]"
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
        </div>

        {/* Right: Copy Summary + Past Run Receipts */}
        <div className="space-y-8 lg:col-span-5">
          <section className="space-y-5 rounded-2xl bg-[var(--color-bg-surface)] p-6">
            <div>
              <div className="type-figure text-[var(--color-text-primary)]">
                {composed ? composed.combinedTokens.toLocaleString() : 0} tokens
              </div>
              <p className="type-caption mt-1 text-[var(--color-text-secondary)]">
                Ready for {AGENT_META[bundleAgent].label}
              </p>
            </div>

            {/* Short vs Full paste mode */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDispatchModeChange("reference")}
                className={`pressable rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                  dispatchMode === "reference"
                    ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                    : "bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)]"
                }`}
              >
                <div className="text-sm font-medium">Short</div>
                <div className="type-caption opacity-80">Links to files</div>
              </button>
              <button
                type="button"
                onClick={() => onDispatchModeChange("inline")}
                className={`pressable rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                  dispatchMode === "inline"
                    ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                    : "bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)]"
                }`}
              >
                <div className="text-sm font-medium">Full</div>
                <div className="type-caption opacity-80">Paste anywhere</div>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!composed}
                className="pressable btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2} />
                    Copied to clipboard
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-4 w-4" strokeWidth={1.75} />
                    Copy Stack
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenLogReceipt}
                className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-2.5 ps-3.5 pe-4 text-sm font-medium"
              >
                <ReceiptText className="h-4 w-4" strokeWidth={1.75} />
                Log Run
              </button>
            </div>

            <button
              type="button"
              onClick={() => void onSaveStackToProject()}
              className="pressable btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
            >
              <Save className="h-4 w-4" strokeWidth={1.75} />
              Save files to {activeProjectName}
            </button>

            {composed && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="type-caption font-medium text-[var(--color-accent-ink)] hover:underline"
                >
                  {showPreview ? "Hide preview" : "Preview what gets copied"}
                </button>
                {showPreview && (
                  <pre className="mt-3 max-h-60 overflow-auto rounded-xl bg-[var(--color-bg-canvas)] p-4 font-mono type-caption leading-relaxed text-[var(--color-text-secondary)] whitespace-pre-wrap break-words">
                    {composed.renderedText}
                  </pre>
                )}
              </div>
            )}
          </section>

          {/* Past Run Receipts */}
          <section className="space-y-4">
            <h2 className="type-h3 text-[var(--color-text-primary)]">Past runs</h2>
            {receipts.length === 0 ? (
              <p className="type-note text-[var(--color-text-secondary)]">
                No logged runs yet. Copy a stack and save a receipt to remember what worked.
              </p>
            ) : (
              <div className="space-y-3">
                {receipts.slice(0, 6).map((rec) => (
                  <div
                    key={rec.id}
                    className="space-y-2 rounded-2xl bg-[var(--color-bg-surface)] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ReceiptAgentPill agent={rec.agent} />
                        {rec.model_label && (
                          <span className="font-mono type-caption text-[var(--color-text-tertiary)]">
                            {rec.model_label}
                          </span>
                        )}
                      </div>
                      <OutcomeBadge outcome={rec.outcome} />
                    </div>
                    <p className="type-note text-[var(--color-text-primary)]">
                      {rec.note}
                    </p>
                    <p className="font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                      {rec.combined_tokens_est} tokens saved on {formatTimestamp(rec.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
