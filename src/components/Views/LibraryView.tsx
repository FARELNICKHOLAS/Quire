import React, { useMemo, useState } from "react";
import { ArrowRight, Check, Copy, Plus, RotateCcw, Save } from "lucide-react";
import {
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type EntryDocument,
  type EntryKind,
  type EntrySidecar,
  type EvidenceItem,
  type EvidenceUpload,
  type ReceiptOutcome,
  type Revision,
  type VaultEntry,
} from "../../adapters/types";
import { computeWordDiff } from "../../core/diff";
import { analyzeEntryTokens } from "../../core/tokens";
import { MarkdownEditor } from "../Editor/MarkdownEditor";
import { AgentPill, OutcomeBadge, formatShortDate } from "../shared/AgentBadge";

export type LibraryTab = "write" | "history" | "proof" | "compare";

interface LibraryViewProps {
  entries: VaultEntry[];
  entryContents: Record<string, string>;
  selectedEntryId: string | null;
  activeEntry: VaultEntry | null;
  activeDoc: EntryDocument | null;
  revisions: Revision[];
  selectedSha: string;
  revisionTextCache: Record<string, string>;
  sidecar: EntrySidecar | null;
  evidence: EvidenceItem[];
  variableValues: Record<string, string>;
  activeTab: LibraryTab;
  compareBaseId: string | null;
  activeProjectName: string;
  onSelectEntry: (id: string) => void;
  onTabChange: (tab: LibraryTab) => void;
  onSelectSha: (sha: string) => void;
  onEditorChange: (next: string) => void;
  onSaveVersion: () => void;
  onSaveToProject: () => void;
  onRestoreRevision: (sha: string) => void;
  onUseInStack: () => void;
  onCopyRaw: (text: string) => Promise<void>;
  onAddNote: (agent: AgentTarget, outcome: ReceiptOutcome, text: string) => Promise<void>;
  onAddEvidence: (item: EvidenceUpload) => Promise<void>;
}

const KIND_FILTERS: Array<{ id: "all" | EntryKind; label: string }> = [
  { id: "all", label: "All" },
  { id: "skill", label: "Skills" },
  { id: "rule", label: "Rules" },
  { id: "prompt", label: "Prompts" },
];

export function LibraryView({
  entries,
  entryContents,
  selectedEntryId,
  activeEntry,
  activeDoc,
  revisions,
  selectedSha,
  revisionTextCache,
  sidecar,
  evidence,
  variableValues,
  activeTab,
  compareBaseId,
  activeProjectName,
  onSelectEntry,
  onTabChange,
  onSelectSha,
  onEditorChange,
  onSaveVersion,
  onSaveToProject,
  onRestoreRevision,
  onUseInStack,
  onCopyRaw,
  onAddNote,
  onAddEvidence,
}: LibraryViewProps) {
  const [kindFilter, setKindFilter] = useState<"all" | EntryKind>("all");
  const [copied, setCopied] = useState(false);

  // Quick note state in History tab
  const [noteAgent, setNoteAgent] = useState<AgentTarget>("claude");
  const [noteOutcome, setNoteOutcome] = useState<ReceiptOutcome>("pass");
  const [noteText, setNoteText] = useState("");

  // Quick proof form state
  const [addingProof, setAddingProof] = useState(false);
  const [proofTitle, setProofTitle] = useState("");
  const [proofAgent, setProofAgent] = useState<AgentTarget>("claude");
  const [proofBefore, setProofBefore] = useState("");
  const [proofAfter, setProofAfter] = useState("");
  const [proofNote, setProofNote] = useState("");

  const filteredEntries = useMemo(() => {
    if (kindFilter === "all") return entries;
    return entries.filter((e) => e.kind === kindFilter);
  }, [entries, kindFilter]);

  const displayedContent = useMemo(() => {
    if (!activeDoc) return "";
    if (selectedSha === "WORKING") return activeDoc.content;
    return revisionTextCache[selectedSha] ?? activeDoc.content;
  }, [activeDoc, selectedSha, revisionTextCache]);

  const tokens = useMemo(() => analyzeEntryTokens(displayedContent), [displayedContent]);
  const chronological = useMemo(() => [...revisions].reverse(), [revisions]);

  const selectedRev = useMemo(() => {
    if (selectedSha === "WORKING") return revisions[0] ?? null;
    return revisions.find((r) => r.sha === selectedSha) ?? revisions[0] ?? null;
  }, [revisions, selectedSha]);

  const isViewingOlder =
    selectedSha !== "WORKING" &&
    revisions.length > 0 &&
    selectedSha !== revisions[0].sha;

  // Word diff against previous revision (or comparing two entries)
  const diffInfo = useMemo(() => {
    if (activeTab === "compare" && compareBaseId && activeEntry) {
      const baseEntry = entries.find((e) => e.id === compareBaseId);
      const before = entryContents[compareBaseId] ?? "";
      const after = activeDoc?.content ?? "";
      return {
        beforeLabel: baseEntry?.title ?? compareBaseId,
        afterLabel: activeEntry.title,
        diff: computeWordDiff(before, after),
      };
    }

    const idx =
      selectedSha === "WORKING"
        ? 0
        : Math.max(
            0,
            revisions.findIndex((r) => r.sha === selectedSha)
          );

    if (selectedSha === "WORKING" && activeDoc?.dirty && revisions[0]) {
      return {
        beforeLabel: `v${revisions.length} (${revisions[0].shortSha})`,
        afterLabel: "Unsaved draft",
        diff: computeWordDiff(revisionTextCache[revisions[0].sha] ?? "", displayedContent),
      };
    }

    const prev = revisions[idx + 1] ?? revisions[idx];
    const curr = revisions[idx];
    return {
      beforeLabel: prev ? `v${revisions.length - (idx + 1 > revisions.length - 1 ? idx : idx + 1)} (${prev.shortSha})` : "Start",
      afterLabel: curr ? `v${revisions.length - idx} (${curr.shortSha})` : "Current",
      diff: computeWordDiff(
        prev ? revisionTextCache[prev.sha] ?? "" : "",
        displayedContent
      ),
    };
  }, [
    activeTab,
    compareBaseId,
    activeEntry,
    entries,
    entryContents,
    activeDoc,
    selectedSha,
    revisions,
    revisionTextCache,
    displayedContent,
  ]);

  const notesForSelected = useMemo(() => {
    const sha = selectedSha === "WORKING" ? revisions[0]?.sha : selectedSha;
    if (!sha || !sidecar) return [];
    return sidecar.notes.filter((n) => n.sha === sha);
  }, [selectedSha, revisions, sidecar]);

  return (
    <div className="container-studio py-8 sm:py-10">
      {/* Calm Orientation Header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="type-title text-[var(--color-text-primary)]">Library</h1>
          <p className="type-note mt-1.5 max-w-[54ch] text-[var(--color-text-secondary)]">
            Plain Markdown files for your AI tools. Edit freely, compare older versions, and save proof of what worked.
          </p>
        </div>

        {/* Simple Kind Filter */}
        <div className="flex items-center gap-1" role="tablist" aria-label="Filter library">
          {KIND_FILTERS.map((f) => {
            const active = kindFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setKindFilter(f.id)}
                className={`pressable rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                  active
                    ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                    : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Spacious 2-Column Editorial Layout */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left File List — Borderless, spacious, zero dots */}
        <aside className="lg:col-span-4 xl:col-span-3" aria-label="Files">
          <div className="space-y-1">
            {filteredEntries.map((entry) => {
              const active = entry.id === selectedEntryId;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectEntry(entry.id)}
                  className={`pressable flex w-full flex-col rounded-xl px-3.5 py-3 text-left transition-colors ${
                    active
                      ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[15px] font-medium">
                      {entry.title}
                    </span>
                    <span className="shrink-0 font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                      {entry.tokensTotal} tok
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 type-caption text-[var(--color-text-tertiary)]">
                    <span className="capitalize">{entry.kind}</span>
                    {entry.dirty ? (
                      <span style={{ color: "var(--color-warn-ink)" }}>Unsaved</span>
                    ) : (
                      <span className="tabular-nums">
                        {entry.revisionCount} {entry.revisionCount === 1 ? "version" : "versions"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Primary Canvas — Generous whitespace, clear hierarchy */}
        <section className="min-w-0 lg:col-span-8 xl:col-span-9">
          {activeEntry ? (
            <div className="space-y-6">
              {/* Open File Heading + Actions */}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <h2 className="type-title text-[var(--color-text-primary)]">
                    {activeEntry.title}
                  </h2>
                  <p className="type-note max-w-[58ch] text-[var(--color-text-secondary)]">
                    {activeEntry.description ||
                      (activeEntry.kind === "rule"
                        ? "Standing instructions loaded automatically at the start of every session."
                        : "Reusable prompt template ready to combine in Stacks.")}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                    <span>{activeEntry.id}</span>
                    <span>{tokens.total} tokens</span>
                    {activeEntry.kind === "skill" && (
                      <span>{tokens.description} in description</span>
                    )}
                  </div>
                </div>

                {/* Single Primary CTA + Calm Secondary */}
                <div className="flex flex-wrap items-center gap-2">
                  {activeDoc?.dirty ? (
                    <button
                      type="button"
                      onClick={onSaveVersion}
                      className="pressable btn-primary inline-flex items-center gap-2 rounded-full py-2 ps-4 pe-4 text-sm font-medium"
                    >
                      <Save className="h-4 w-4" strokeWidth={1.75} />
                      Save Version
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSaveToProject}
                      className="pressable btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
                      title={`Save this file directly into ${activeProjectName}`}
                    >
                      Save to {activeProjectName}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onUseInStack}
                    className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium"
                  >
                    Use in Stack
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await onCopyRaw(displayedContent);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-2 ps-3.5 pe-4 text-sm font-medium"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" strokeWidth={1.75} />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" strokeWidth={1.75} />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Clean Mode Switcher: Write / History / Proof */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1" role="tablist" aria-label="Document view">
                  {(
                    [
                      { id: "write", label: "Write" },
                      {
                        id: "history",
                        label: `History (${revisions.length})`,
                      },
                      {
                        id: "proof",
                        label: evidence.length > 0 ? `Proof (${evidence.length})` : "Proof",
                      },
                      ...(compareBaseId ? [{ id: "compare" as const, label: "Compare" }] : []),
                    ] as const
                  ).map((t) => {
                    const active = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onTabChange(t.id)}
                        className={`pressable rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                          active
                            ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                            : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {isViewingOlder && selectedRev && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onRestoreRevision(selectedRev.sha)}
                      className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Restore this version
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSha("WORKING")}
                      className="type-caption font-medium text-[var(--color-accent-ink)] hover:underline"
                    >
                      Back to latest
                    </button>
                  </div>
                )}
              </div>

              {/* MODE 1: WRITE */}
              {activeTab === "write" && (
                <MarkdownEditor
                  value={displayedContent}
                  readOnly={isViewingOlder}
                  filledVars={variableValues}
                  onChange={onEditorChange}
                />
              )}

              {/* MODE 2: HISTORY (Clean horizontal version chips + readable word diff) */}
              {activeTab === "history" && (
                <div className="space-y-6">
                  {chronological.length > 0 ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        {chronological.map((rev, idx) => {
                          const vNum = idx + 1;
                          const isHead = idx === chronological.length - 1;
                          const active =
                            (selectedSha === "WORKING" && !activeDoc?.dirty && isHead) ||
                            selectedSha === rev.sha;
                          return (
                            <button
                              key={rev.sha}
                              type="button"
                              onClick={() => onSelectSha(rev.sha)}
                              className={`pressable rounded-full px-3.5 py-1.5 font-mono type-caption tabular-nums transition-colors ${
                                active
                                  ? "btn-primary font-medium"
                                  : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                              }`}
                              title={rev.message}
                            >
                              v{vNum} {isHead ? "latest" : ""}
                            </button>
                          );
                        })}
                        {activeDoc?.dirty && (
                          <button
                            type="button"
                            onClick={() => onSelectSha("WORKING")}
                            className={`pressable rounded-full px-3.5 py-1.5 type-caption font-medium ${
                              selectedSha === "WORKING"
                                ? "btn-primary"
                                : "bg-[var(--color-warn-tint)] text-[var(--color-warn-ink)]"
                            }`}
                          >
                            Unsaved draft
                          </button>
                        )}
                      </div>

                      {/* Selected Version Summary */}
                      {selectedRev && (
                        <div className="flex flex-wrap items-baseline justify-between gap-3">
                          <div className="space-y-1">
                            <p className="type-body font-medium text-[var(--color-text-primary)]">
                              {selectedSha === "WORKING" && activeDoc?.dirty
                                ? "Unsaved changes in your editor"
                                : selectedRev.message}
                            </p>
                            <p className="font-mono type-caption text-[var(--color-text-tertiary)] tabular-nums">
                              {diffInfo.beforeLabel} to {diffInfo.afterLabel} on{" "}
                              {formatShortDate(selectedRev.date)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 font-mono type-caption tabular-nums">
                            <span style={{ color: "var(--color-ok-ink)" }}>
                              +{diffInfo.diff.addedWords} words
                            </span>
                            <span style={{ color: "var(--color-danger-ink)" }}>
                              -{diffInfo.diff.removedWords} words
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Readable Inline Word Diff */}
                      <div className="rounded-2xl bg-[var(--color-bg-surface)] p-6">
                        <pre className="max-w-[74ch] whitespace-pre-wrap break-words font-mono text-[14px] leading-[1.75] text-[var(--color-text-primary)]">
                          {diffInfo.diff.spans.map((span, i) => {
                            if (span.type === "added") {
                              return (
                                <ins
                                  key={i}
                                  className="rounded px-1 no-underline"
                                  style={{
                                    backgroundColor: "var(--color-ok-tint)",
                                    color: "var(--color-ok-ink)",
                                  }}
                                >
                                  {span.value}
                                </ins>
                              );
                            }
                            if (span.type === "removed") {
                              return (
                                <del
                                  key={i}
                                  className="rounded px-1 line-through"
                                  style={{
                                    backgroundColor: "var(--color-danger-tint)",
                                    color: "var(--color-danger-ink)",
                                  }}
                                >
                                  {span.value}
                                </del>
                              );
                            }
                            return <React.Fragment key={i}>{span.value}</React.Fragment>;
                          })}
                        </pre>
                      </div>

                      {/* Notes pinned to this version */}
                      <div className="space-y-4 pt-2">
                        <h3 className="type-h3 text-[var(--color-text-primary)]">
                          Notes on this version
                        </h3>
                        {notesForSelected.length > 0 && (
                          <div className="space-y-3">
                            {notesForSelected.map((n) => (
                              <div
                                key={n.id}
                                className="rounded-2xl bg-[var(--color-bg-surface)] p-4"
                              >
                                <div className="mb-2 flex items-center gap-2">
                                  <AgentPill agent={n.agent} compact />
                                  <OutcomeBadge outcome={n.outcome} />
                                </div>
                                <p className="type-note text-[var(--color-text-primary)]">
                                  {n.text}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!noteText.trim()) return;
                            await onAddNote(noteAgent, noteOutcome, noteText.trim());
                            setNoteText("");
                          }}
                          className="space-y-3 rounded-2xl bg-[var(--color-bg-surface)] p-4"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={noteAgent}
                              onChange={(e) => setNoteAgent(e.target.value as AgentTarget)}
                              aria-label="Agent for note"
                              className="rounded-full bg-[var(--color-bg-subtle)] px-3 py-1.5 type-caption text-[var(--color-text-primary)] outline-none"
                            >
                              {ALL_AGENT_TARGETS.map((ag) => (
                                <option key={ag} value={ag}>
                                  {ag}
                                </option>
                              ))}
                            </select>
                            <select
                              value={noteOutcome}
                              onChange={(e) => setNoteOutcome(e.target.value as ReceiptOutcome)}
                              aria-label="Outcome for note"
                              className="rounded-full bg-[var(--color-bg-subtle)] px-3 py-1.5 type-caption text-[var(--color-text-primary)] outline-none"
                            >
                              <option value="pass">Worked</option>
                              <option value="warning">Mixed</option>
                              <option value="regression">Broke</option>
                            </select>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={noteText}
                              onChange={(e) => setNoteText(e.target.value)}
                              placeholder="Add a note about how this version performed..."
                              className="flex-1 rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] outline-none"
                            />
                            <button
                              type="submit"
                              disabled={!noteText.trim()}
                              className="pressable btn-secondary rounded-full px-4 py-2 text-sm font-medium disabled:opacity-40"
                            >
                              Add note
                            </button>
                          </div>
                        </form>
                      </div>
                    </>
                  ) : (
                    <p className="type-note text-[var(--color-text-secondary)]">
                      No saved versions yet. Edit the file and click Save Version to record its first snapshot.
                    </p>
                  )}
                </div>
              )}

              {/* MODE 3: PROOF (Before / After Evidence) */}
              {activeTab === "proof" && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between gap-4">
                    <p className="type-note text-[var(--color-text-secondary)]">
                      Real before and after outputs showing why an edit made the AI better.
                    </p>
                    <button
                      type="button"
                      onClick={() => setAddingProof((v) => !v)}
                      className="pressable btn-secondary inline-flex shrink-0 items-center gap-1.5 rounded-full py-1.5 ps-3 pe-3.5 type-caption font-medium"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Add proof
                    </button>
                  </div>

                  {addingProof && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!proofTitle.trim() || !proofBefore.trim() || !proofAfter.trim()) return;
                        await onAddEvidence({
                          entryId: activeEntry.id,
                          title: proofTitle.trim(),
                          agent: proofAgent,
                          before_sha: revisions[1]?.sha ?? revisions[0]?.sha ?? "0000000",
                          before_content: proofBefore.trim(),
                          before_kind: proofBefore.includes("@@") ? "diff" : "text",
                          after_sha: revisions[0]?.sha ?? "0000000",
                          after_content: proofAfter.trim(),
                          after_kind: proofAfter.includes("@@") ? "diff" : "text",
                          caption: proofNote.trim() || "Saved comparison.",
                        });
                        setProofTitle("");
                        setProofBefore("");
                        setProofAfter("");
                        setProofNote("");
                        setAddingProof(false);
                      }}
                      className="space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-5"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          value={proofTitle}
                          onChange={(e) => setProofTitle(e.target.value)}
                          placeholder="What improved?"
                          className="rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] outline-none sm:col-span-2"
                        />
                        <select
                          value={proofAgent}
                          onChange={(e) => setProofAgent(e.target.value as AgentTarget)}
                          className="rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] outline-none"
                        >
                          {ALL_AGENT_TARGETS.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <textarea
                          rows={4}
                          required
                          value={proofBefore}
                          onChange={(e) => setProofBefore(e.target.value)}
                          placeholder="Before output..."
                          className="rounded-xl bg-[var(--color-bg-canvas)] p-3 font-mono type-caption text-[var(--color-text-primary)] outline-none"
                        />
                        <textarea
                          rows={4}
                          required
                          value={proofAfter}
                          onChange={(e) => setProofAfter(e.target.value)}
                          placeholder="After output..."
                          className="rounded-xl bg-[var(--color-bg-canvas)] p-3 font-mono type-caption text-[var(--color-text-primary)] outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          value={proofNote}
                          onChange={(e) => setProofNote(e.target.value)}
                          placeholder="Short takeaway..."
                          className="flex-1 rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2 text-sm text-[var(--color-text-primary)] outline-none"
                        />
                        <button
                          type="submit"
                          className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  )}

                  {evidence.length === 0 ? (
                    <p className="rounded-2xl bg-[var(--color-bg-surface)] p-8 text-center type-note text-[var(--color-text-secondary)]">
                      No before and after proof attached to this file yet.
                    </p>
                  ) : (
                    <div className="space-y-6">
                      {evidence.map((ev) => (
                        <article
                          key={ev.id}
                          className="space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <AgentPill agent={ev.agent} compact />
                              <h3 className="type-h3 text-[var(--color-text-primary)]">
                                {ev.title}
                              </h3>
                            </div>
                            <div className="flex items-center gap-2 font-mono type-caption">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectSha(ev.before_sha);
                                  onTabChange("history");
                                }}
                                className="rounded-full px-2.5 py-0.5"
                                style={{
                                  backgroundColor: "var(--color-danger-tint)",
                                  color: "var(--color-danger-ink)",
                                }}
                              >
                                {ev.before_sha.slice(0, 7)}
                              </button>
                              <ArrowRight className="h-3.5 w-3.5 text-[var(--color-text-tertiary)]" />
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectSha(ev.after_sha);
                                  onTabChange("history");
                                }}
                                className="rounded-full px-2.5 py-0.5"
                                style={{
                                  backgroundColor: "var(--color-ok-tint)",
                                  color: "var(--color-ok-ink)",
                                }}
                              >
                                {ev.after_sha.slice(0, 7)}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                            <div className="rounded-xl bg-[var(--color-bg-canvas)] p-4">
                              <p
                                className="mb-2 type-caption font-medium"
                                style={{ color: "var(--color-danger-ink)" }}
                              >
                                Before
                              </p>
                              <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono type-caption leading-relaxed text-[var(--color-text-secondary)]">
                                {ev.before_content}
                              </pre>
                            </div>
                            <div className="rounded-xl bg-[var(--color-bg-canvas)] p-4">
                              <p
                                className="mb-2 type-caption font-medium"
                                style={{ color: "var(--color-ok-ink)" }}
                              >
                                After
                              </p>
                              <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono type-caption leading-relaxed text-[var(--color-text-primary)]">
                                {ev.after_content}
                              </pre>
                            </div>
                          </div>

                          {ev.caption && (
                            <p className="type-note text-[var(--color-text-secondary)]">
                              {ev.caption}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* MODE 4: SIDE-BY-SIDE COMPARE (when jumping from Health overlaps or parity gaps) */}
              {activeTab === "compare" && compareBaseId && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="type-note text-[var(--color-text-secondary)]">
                      Comparing <strong className="text-[var(--color-text-primary)]">{diffInfo.beforeLabel}</strong> and{" "}
                      <strong className="text-[var(--color-text-primary)]">{diffInfo.afterLabel}</strong>
                    </p>
                    <div className="flex items-center gap-3 font-mono type-caption tabular-nums">
                      <span style={{ color: "var(--color-ok-ink)" }}>
                        +{diffInfo.diff.addedWords}
                      </span>
                      <span style={{ color: "var(--color-danger-ink)" }}>
                        -{diffInfo.diff.removedWords}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-2xl bg-[var(--color-bg-surface)] p-5">
                      <p className="mb-3 font-mono type-caption text-[var(--color-text-tertiary)]">
                        {diffInfo.beforeLabel}
                      </p>
                      <pre className="whitespace-pre-wrap break-words font-mono type-caption leading-relaxed text-[var(--color-text-secondary)]">
                        {entryContents[compareBaseId] ?? ""}
                      </pre>
                    </div>
                    <div className="rounded-2xl bg-[var(--color-bg-surface)] p-5">
                      <p className="mb-3 font-mono type-caption text-[var(--color-text-primary)]">
                        {diffInfo.afterLabel}
                      </p>
                      <pre className="whitespace-pre-wrap break-words font-mono type-caption leading-relaxed text-[var(--color-text-primary)]">
                        {activeDoc?.content ?? ""}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="type-note text-[var(--color-text-secondary)]">
              Choose a file on the left to read or edit it.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
