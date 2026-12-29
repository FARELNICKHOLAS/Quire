import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toPng } from "html-to-image";
import { Check, Copy, Download, X } from "lucide-react";
import { AgentLogo } from "../shared/AgentLogo";
import { APPLE_SPRING } from "../shared/ApplePopup";
import { QuireMark } from "../shared/QuireLogo";
import { AGENT_META, type AgentTarget } from "../../adapters/types";
import {
  CARD_THEMES,
  renderCardSvg,
  type CardKind,
  type CardThemeId,
} from "../../core/card-svg";
import type { DiffSpan } from "../../core/diff";

interface CardExporterModalProps {
  open: boolean;
  initialKind: CardKind;
  stackTitle: string;
  stackSubtitle: string;
  stackItems: Array<{ role: string; name: string; sha: string; tokens: number }>;
  stackTokens: number;
  diffTitle: string;
  diffSubtitle: string;
  diffVersionTag: string;
  diffTokens: number;
  diffSpans: DiffSpan[];
  diffStats: { added: number; removed: number };
  agents: AgentTarget[];
  evidenceSummary?: string;
  onClose: () => void;
  onExported: (message: string) => void;
}

export function CardExporterModal({
  open,
  initialKind,
  stackTitle,
  stackSubtitle,
  stackItems,
  stackTokens,
  diffTitle,
  diffSubtitle,
  diffVersionTag,
  diffTokens,
  diffSpans,
  diffStats,
  agents,
  evidenceSummary,
  onClose,
  onExported,
}: CardExporterModalProps) {
  const [kind, setKind] = useState<CardKind>(initialKind);
  const [theme, setTheme] = useState<CardThemeId>("carbon");
  const [showAgents, setShowAgents] = useState(true);
  const [showVersions, setShowVersions] = useState(true);
  const [showTokens, setShowTokens] = useState(true);
  const [showEvidence, setShowEvidence] = useState(Boolean(evidenceSummary));
  const [exporting, setExporting] = useState(false);
  const [copiedPng, setCopiedPng] = useState(false);

  const previewRef = useRef<HTMLDivElement | null>(null);

  // Sync kind when opening from Library (diff) vs Stacks (stack)
  const prevOpen = useRef(false);
  if (open && !prevOpen.current) {
    if (kind !== initialKind) setKind(initialKind);
  }
  prevOpen.current = open;

  const palette = CARD_THEMES[theme];
  const title = kind === "stack" ? stackTitle : diffTitle;
  const subtitle = kind === "stack" ? stackSubtitle : diffSubtitle;
  const tokenCount = kind === "stack" ? stackTokens : diffTokens;
  const versionTag =
    kind === "stack"
      ? `${stackItems.length} files`
      : diffVersionTag;

  const svgMarkup = useMemo(
    () =>
      renderCardSvg({
        kind,
        theme,
        title,
        subtitle,
        agents,
        versionTag,
        tokenCount,
        evidenceSummary,
        showAgents,
        showVersions,
        showTokens,
        showEvidence,
        stackItems,
        diffSpans,
        diffStats,
      }),
    [
      kind,
      theme,
      title,
      subtitle,
      agents,
      versionTag,
      tokenCount,
      evidenceSummary,
      showAgents,
      showVersions,
      showTokens,
      showEvidence,
      stackItems,
      diffSpans,
      diffStats,
    ]
  );

  function downloadFile(url: string, filename: string) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function handleDownloadSvg() {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const slug = title.toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "quire-card";
    downloadFile(url, `${slug}-${kind}.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onExported("Downloaded SVG card");
  }

  async function handleDownloadPng() {
    if (!previewRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(previewRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: palette.bg,
      });
      const slug = title.toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "quire-card";
      downloadFile(dataUrl, `${slug}-${kind}@2x.png`);
      onExported("Downloaded 2x PNG card");
    } catch {
      onExported("Could not render PNG; try downloading SVG instead");
    } finally {
      setExporting(false);
    }
  }

  async function handleCopyPng() {
    if (!previewRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(previewRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: palette.bg,
      });
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopiedPng(true);
        setTimeout(() => setCopiedPng(false), 1600);
        onExported("Copied 2x PNG card to clipboard");
      } else {
        downloadFile(dataUrl, "quire-card@2x.png");
        onExported("Downloaded 2x PNG card");
      }
    } catch {
      onExported("Clipboard image copy blocked; use Download PNG or SVG");
    } finally {
      setExporting(false);
    }
  }

  const reduced = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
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
            className="apple-dialog-glass scroll-contain max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[24px] p-6"
            onMouseDown={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Export shareable card"
          >
            {/* Header */}
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="type-h3 text-[var(--color-text-primary)]">
                  Export Card
                </h2>
                <p className="type-caption mt-0.5 text-[var(--color-text-secondary)]">
                  Create a clean PNG or SVG card for READMEs, docs, and posts.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="pressable rounded-full p-1.5 text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]"
                aria-label="Close card exporter"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Controls Row: Card Kind & Theme */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: "stack", label: "Stack Card" },
                    { id: "diff", label: "Prompt Diff Card" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setKind(item.id)}
                    className={`pressable rounded-full px-3.5 py-1.5 type-caption font-medium ${
                      kind === item.id
                        ? "btn-primary"
                        : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {(["carbon", "slate", "paper"] as CardThemeId[]).map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setTheme(tid)}
                    className={`pressable rounded-full px-3 py-1.5 type-caption font-medium ${
                      theme === tid
                        ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                        : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]"
                    }`}
                  >
                    {CARD_THEMES[tid].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle Pills */}
            <div className="mb-5 flex flex-wrap items-center gap-3 type-caption text-[var(--color-text-secondary)]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showAgents}
                  onChange={(e) => setShowAgents(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--color-accent-solid)]"
                />
                Agent badges
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showVersions}
                  onChange={(e) => setShowVersions(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--color-accent-solid)]"
                />
                Version SHAs
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showTokens}
                  onChange={(e) => setShowTokens(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--color-accent-solid)]"
                />
                Token count
              </label>
              {evidenceSummary && (
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={showEvidence}
                    onChange={(e) => setShowEvidence(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--color-accent-solid)]"
                  />
                  Proof summary
                </label>
              )}
            </div>

            {/* Live Visual Card Canvas (captured at 2x PNG by html-to-image) */}
            <div className="mb-6 overflow-x-auto rounded-2xl bg-[var(--color-bg-canvas)] p-4">
              <div
                ref={previewRef}
                className="mx-auto w-full min-w-[540px] max-w-[780px] rounded-[20px] p-8"
                style={{
                  backgroundColor: palette.bg,
                  color: palette.ink,
                  border: `1px solid ${palette.border}`,
                }}
              >
                <div className="space-y-1.5">
                  <h3
                    className="text-2xl font-semibold tracking-[-0.02em]"
                    style={{ color: palette.ink }}
                  >
                    {title}
                  </h3>
                  <p className="text-sm" style={{ color: palette.muted }}>
                    {subtitle}
                  </p>
                </div>

                {/* Metadata line */}
                {(showVersions || showTokens || kind === "diff") && (
                  <div
                    className="mt-4 flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums"
                    style={{ color: palette.subtle }}
                  >
                    {showVersions && <span>{versionTag}</span>}
                    {showTokens && (
                      <span>{tokenCount.toLocaleString("en-US")} est. tokens</span>
                    )}
                    {kind === "diff" && (
                      <>
                        <span style={{ color: palette.addInk }}>
                          +{diffStats.added} words
                        </span>
                        <span style={{ color: palette.remInk }}>
                          -{diffStats.removed} words
                        </span>
                      </>
                    )}
                  </div>
                )}

                {/* Card Body */}
                <div className="mt-5">
                  {kind === "stack" ? (
                    <div className="space-y-2.5">
                      {stackItems.slice(0, 6).map((item) => (
                        <div
                          key={`${item.role}:${item.name}`}
                          className="flex items-center justify-between gap-4 rounded-xl px-4 py-3"
                          style={{
                            backgroundColor: palette.surface,
                            border: `1px solid ${palette.border}`,
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="truncate text-sm font-semibold"
                              style={{ color: palette.ink }}
                            >
                              {item.name}
                            </span>
                            <span
                              className="font-mono text-xs"
                              style={{ color: palette.subtle }}
                            >
                              {item.role}
                            </span>
                          </div>
                          <div
                            className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums"
                            style={{ color: palette.muted }}
                          >
                            {showVersions && <span>{item.sha}</span>}
                            {showTokens && <span>{item.tokens} tok</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="max-h-64 overflow-hidden rounded-xl p-4"
                      style={{
                        backgroundColor: palette.surface,
                        border: `1px solid ${palette.border}`,
                      }}
                    >
                      <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed">
                        {diffSpans.slice(0, 60).map((s, idx) => {
                          if (s.type === "added") {
                            return (
                              <span
                                key={idx}
                                className="rounded px-0.5"
                                style={{
                                  backgroundColor: palette.addBg,
                                  color: palette.addInk,
                                }}
                              >
                                {s.value}
                              </span>
                            );
                          }
                          if (s.type === "removed") {
                            return (
                              <span
                                key={idx}
                                className="rounded px-0.5 line-through"
                                style={{
                                  backgroundColor: palette.remBg,
                                  color: palette.remInk,
                                }}
                              >
                                {s.value}
                              </span>
                            );
                          }
                          return (
                            <span key={idx} style={{ color: palette.muted }}>
                              {s.value}
                            </span>
                          );
                        })}
                      </pre>
                    </div>
                  )}
                </div>

                {/* Proof Summary */}
                {showEvidence && evidenceSummary && (
                  <div
                    className="mt-4 rounded-xl px-4 py-3 text-sm"
                    style={{
                      backgroundColor: palette.accentBg,
                      color: palette.accent,
                    }}
                  >
                    {evidenceSummary}
                  </div>
                )}

                {/* Footer: Agent Badges + Quire mark */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {showAgents &&
                      agents.map((ag) => (
                        <span
                          key={ag}
                          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
                          style={{
                            backgroundColor: palette.surface,
                            color: palette.ink,
                            border: `1px solid ${palette.border}`,
                          }}
                        >
                          <AgentLogo agent={ag} size={12} />
                          <span>{AGENT_META[ag].label}</span>
                        </span>
                      ))}
                  </div>
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-[-0.01em]"
                    style={{ color: palette.subtle }}
                  >
                    <QuireMark size={15} />
                    Quire
                  </span>
                </div>
              </div>
            </div>

            {/* Export Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-2 ps-3.5 pe-4 text-sm font-medium"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                Download SVG
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleCopyPng()}
                className="pressable btn-secondary inline-flex items-center gap-1.5 rounded-full py-2 ps-3.5 pe-4 text-sm font-medium disabled:opacity-40"
              >
                {copiedPng ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2} />
                    Copied PNG
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" strokeWidth={1.75} />
                    Copy PNG
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownloadPng()}
                className="pressable btn-primary inline-flex items-center gap-1.5 rounded-full py-2 ps-4 pe-4 text-sm font-medium disabled:opacity-40"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                Download 2x PNG
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
