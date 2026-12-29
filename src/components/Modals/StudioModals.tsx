import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type CreateEntryInput,
  type EntryKind,
  type ReceiptAgent,
  type ReceiptOutcome,
  type TargetLinkStatus,
} from "../../adapters/types";
import { APPLE_SPRING } from "../shared/ApplePopup";

function ModalShell({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/48 p-4 backdrop-blur-md"
          onMouseDown={onClose}
        >
          <motion.div
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 14, filter: "blur(5px)" }
            }
            animate={
              reduced
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
            }
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.98, y: 6, filter: "blur(2px)" }
            }
            transition={reduced ? { duration: 0.14 } : APPLE_SPRING}
            className="apple-dialog-glass scroll-contain max-h-[85vh] w-full max-w-md overflow-y-auto rounded-[24px] p-6"
            onMouseDown={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={title}
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="type-h3 text-[var(--color-text-primary)]">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="pressable rounded-full p-1.5 text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SnapshotModal({
  open,
  entryTitle,
  onClose,
  onConfirm,
}: {
  open: boolean;
  entryTitle: string;
  onClose: () => void;
  onConfirm: (message: string) => Promise<void>;
}) {
  const defaultMsg = `quire(${entryTitle}): update content`;
  const [message, setMessage] = useState(defaultMsg);

  React.useEffect(() => {
    if (open) setMessage(`quire(${entryTitle}): update content`);
  }, [open, entryTitle]);

  return (
    <ModalShell open={open} title="Save a new version" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onConfirm(message.trim() || defaultMsg);
          onClose();
        }}
        className="space-y-4"
      >
        <p className="type-note text-[var(--color-text-secondary)]">
          Saves your changes as a new Git commit without rewriting older versions.
        </p>
        <div className="space-y-1.5">
          <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
            What changed?
          </label>
          <input
            type="text"
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2.5 font-mono text-sm text-[var(--color-text-primary)] outline-none"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-full px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="pressable btn-primary rounded-full px-5 py-2 text-sm font-medium"
          >
            Save Version
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function LogReceiptModal({
  open,
  defaultAgent,
  defaultModelLabel = "",
  defaultNote = "",
  recipeId,
  promptRef,
  skillRefs,
  ruleRefs,
  combinedTokens,
  onClose,
  onConfirm,
}: {
  open: boolean;
  defaultAgent: ReceiptAgent;
  defaultModelLabel?: string;
  defaultNote?: string;
  recipeId?: string;
  promptRef: { id: string; sha: string };
  skillRefs: Array<{ id: string; sha: string }>;
  ruleRefs: Array<{ id: string; sha: string }>;
  combinedTokens: number;
  onClose: () => void;
  onConfirm: (data: {
    agent: ReceiptAgent;
    model_label?: string;
    outcome: ReceiptOutcome;
    note: string;
  }) => Promise<void>;
}) {
  const [agent, setAgent] = useState<ReceiptAgent>(defaultAgent);
  const [modelLabel, setModelLabel] = useState(defaultModelLabel);
  const [outcome, setOutcome] = useState<ReceiptOutcome>("pass");
  const [note, setNote] = useState(defaultNote);

  React.useEffect(() => {
    if (open) {
      setAgent(defaultAgent);
      setModelLabel(defaultModelLabel);
      setOutcome("pass");
      setNote(defaultNote);
    }
  }, [open, defaultAgent, defaultModelLabel, defaultNote]);

  return (
    <ModalShell open={open} title="Log a run receipt" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onConfirm({
            agent,
            model_label: modelLabel.trim() || undefined,
            outcome,
            note: note.trim() || "Saved run outcome.",
          });
          onClose();
        }}
        className="space-y-4"
      >
        <p className="type-caption text-[var(--color-text-secondary)]">
          Pins exact file versions ({promptRef.id.split("/").pop()}@{promptRef.sha}
          {skillRefs.length > 0 ? `, ${skillRefs.length} skill` : ""}
          {ruleRefs.length > 0 ? `, ${ruleRefs.length} rule` : ""}, {combinedTokens.toLocaleString()} tokens
          {recipeId ? `, ${recipeId}` : ""}).
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
              AI tool
            </label>
            <select
              value={agent}
              onChange={(e) => setAgent(e.target.value as ReceiptAgent)}
              className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)] outline-none"
            >
              {ALL_AGENT_TARGETS.map((a) => (
                <option key={a} value={a}>
                  {AGENT_META[a].label}
                </option>
              ))}
              <option value="local">Local Model</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
              Model (optional)
            </label>
            <input
              type="text"
              value={modelLabel}
              onChange={(e) => setModelLabel(e.target.value)}
              placeholder="opus, gpt-5-codex"
              className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3 py-2 font-mono text-sm text-[var(--color-text-primary)] outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
            How did it go?
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "pass", label: "Worked" },
                { id: "warning", label: "Mixed" },
                { id: "regression", label: "Broke" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOutcome(opt.id)}
                className={`pressable rounded-full py-2 text-sm font-medium ${
                  outcome === opt.id
                    ? "btn-primary"
                    : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
            Short note
          </label>
          <textarea
            rows={2}
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Caught the null bug on the first try."
            className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-full px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="pressable btn-primary rounded-full px-5 py-2 text-sm font-medium"
          >
            Save Receipt
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function NewEntryModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (input: CreateEntryInput) => Promise<void>;
}) {
  const [kind, setKind] = useState<EntryKind>("skill");
  const [slug, setSlug] = useState("");
  const [agentOwner, setAgentOwner] = useState<AgentTarget>("claude");
  const [error, setError] = useState<string | null>(null);

  return (
    <ModalShell open={open} title="Create a new file" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            await onCreate({
              kind,
              slug: slug.trim(),
              agentOwner: kind === "rule" ? agentOwner : undefined,
            });
            setSlug("");
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not create file");
          }
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-3 gap-2">
          {(["skill", "rule", "prompt"] as EntryKind[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`pressable rounded-full py-2 text-sm font-medium capitalize ${
                kind === k
                  ? "btn-primary"
                  : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]"
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        {kind === "rule" && (
          <div className="space-y-1.5">
            <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
              AI tool
            </label>
            <select
              value={agentOwner}
              onChange={(e) => setAgentOwner(e.target.value as AgentTarget)}
              className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)] outline-none"
            >
              {ALL_AGENT_TARGETS.map((a) => (
                <option key={a} value={a}>
                  {AGENT_META[a].label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block type-caption font-medium text-[var(--color-text-secondary)]">
            Name
          </label>
          <input
            type="text"
            required
            autoFocus
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder={
              kind === "skill"
                ? "api-contract-audit"
                : kind === "rule"
                ? "security-guardrails"
                : "release-notes-draft"
            }
            className="w-full rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2.5 font-mono text-sm text-[var(--color-text-primary)] outline-none"
          />
          <p className="font-mono type-caption text-[var(--color-text-tertiary)]">
            {kind === "skill"
              ? `skills/${slug || "name"}/SKILL.md`
              : kind === "rule"
              ? `rules/${agentOwner}/${slug || "name"}${agentOwner === "cursor" ? ".mdc" : ".md"}`
              : `prompts/${slug || "name"}.md`}
          </p>
        </div>

        {error && (
          <p className="type-caption" style={{ color: "var(--color-danger-ink)" }}>
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-full px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="pressable btn-primary rounded-full px-5 py-2 text-sm font-medium"
          >
            Create
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function SafeSyncConfirmModal({
  status,
  onClose,
  onConfirm,
}: {
  status: TargetLinkStatus | null;
  onClose: () => void;
  onConfirm: (status: TargetLinkStatus) => Promise<void>;
}) {
  return (
    <ModalShell
      open={Boolean(status)}
      title="Back up existing file before linking?"
      onClose={onClose}
    >
      {status && (
        <div className="space-y-4">
          <p className="type-note text-[var(--color-text-secondary)]">
            A regular file already exists at this destination. Quire will move it to a backup file before creating the symlink so nothing gets lost.
          </p>
          <div className="space-y-1.5 rounded-xl bg-[var(--color-bg-canvas)] p-4 font-mono type-caption">
            <div className="text-[var(--color-text-secondary)]">
              Destination: {status.destinationPath}
            </div>
            <div style={{ color: "var(--color-warn-ink)" }}>
              Backup: {status.destinationPath}.quire-backup
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="pressable rounded-full px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onConfirm(status);
                onClose();
              }}
              className="pressable btn-primary rounded-full px-5 py-2 text-sm font-medium"
            >
              Back up and link
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
