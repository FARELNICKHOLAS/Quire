import { useState } from "react";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type AuditReport,
  type VaultEntry,
} from "../../adapters/types";
import { AgentPill } from "../shared/AgentBadge";

interface HealthViewProps {
  audit: AuditReport | null;
  entries: VaultEntry[];
  onOpenEntry: (entryId: string) => void;
  onCompareEntries: (baseId: string, targetId: string) => void;
}

export function HealthView({
  audit,
  entries,
  onOpenEntry,
  onCompareEntries,
}: HealthViewProps) {
  const [selectedAgent, setSelectedAgent] = useState<AgentTarget>("claude");

  if (!audit) return null;
  const agentReport = audit.byAgent[selectedAgent];
  const driftSections = audit.ruleParity.filter((s) => s.status === "partial");

  return (
    <div className="container-studio py-8 sm:py-10">
      <div className="mb-8">
        <h1 className="type-title text-[var(--color-text-primary)]">Health</h1>
        <p className="type-note mt-1.5 max-w-[56ch] text-[var(--color-text-secondary)]">
          Checks what slows your AI down before your first message, finds skills with overlapping triggers, and spots missing rules across tools.
        </p>
      </div>

      {/* Big Calm Figures (ResultStats style, zero progress bars) */}
      <div className="mb-10 grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-2xl bg-[var(--color-bg-surface)] p-6">
          <div className="type-figure text-[var(--color-text-primary)]">
            {agentReport.totalAlwaysOnTokens.toLocaleString()}
          </div>
          <p className="type-caption mt-1.5 text-[var(--color-text-secondary)]">
            Always-on tokens for {AGENT_META[selectedAgent].label} (limit{" "}
            {audit.budgets.always_on_rules_warn.toLocaleString()})
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--color-bg-surface)] p-6">
          <div
            className="type-figure"
            style={{
              color:
                audit.collisions.length > 0
                  ? "var(--color-warn-ink)"
                  : "var(--color-ok-ink)",
            }}
          >
            {audit.collisions.length}
          </div>
          <p className="type-caption mt-1.5 text-[var(--color-text-secondary)]">
            {audit.collisions.length === 1
              ? "Overlapping skill pair"
              : "Overlapping skill pairs"}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--color-bg-surface)] p-6">
          <div
            className="type-figure"
            style={{
              color:
                driftSections.length > 0
                  ? "var(--color-warn-ink)"
                  : "var(--color-ok-ink)",
            }}
          >
            {driftSections.length}
          </div>
          <p className="type-caption mt-1.5 text-[var(--color-text-secondary)]">
            {driftSections.length === 1
              ? "Rule missing on another AI tool"
              : "Rules missing on other AI tools"}
          </p>
        </div>
      </div>

      <div className="space-y-10">
        {/* 1. Overlapping Skill Triggers */}
        <section className="space-y-4">
          <h2 className="type-h3 text-[var(--color-text-primary)]">
            Skills that may confuse the AI
          </h2>
          {audit.collisions.length === 0 ? (
            <p className="type-note text-[var(--color-text-secondary)]">
              Every skill description is clearly distinct.
            </p>
          ) : (
            <div className="space-y-4">
              {audit.collisions.map((col) => (
                <div
                  key={`${col.skillAId}:${col.skillBId}`}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--color-bg-surface)] p-6"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-base font-semibold text-[var(--color-text-primary)]">
                        {col.skillATitle} and {col.skillBTitle}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 font-mono type-caption font-medium tabular-nums"
                        style={{
                          backgroundColor: "var(--color-warn-tint)",
                          color: "var(--color-warn-ink)",
                        }}
                      >
                        {Math.round(col.similarity * 100)}% similar
                      </span>
                    </div>
                    <p className="type-note text-[var(--color-text-secondary)]">
                      Shared trigger words: {col.sharedTerms.join(", ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCompareEntries(col.skillAId, col.skillBId)}
                      className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
                    >
                      Compare both
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEntry(col.skillBId)}
                      className="pressable btn-secondary rounded-full px-4 py-2 text-sm font-medium"
                    >
                      Edit {col.skillBTitle}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Missing Rules Across Tools */}
        <section className="space-y-4">
          <h2 className="type-h3 text-[var(--color-text-primary)]">
            Rule coverage across tools
          </h2>
          <div className="space-y-3">
            {audit.ruleParity.map((sec) => (
              <div
                key={sec.topicKey}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--color-bg-surface)] p-5"
              >
                <div className="space-y-2">
                  <div className="text-base font-medium text-[var(--color-text-primary)]">
                    {sec.heading}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ALL_AGENT_TARGETS.map((ag) => (
                      <AgentPill
                        key={ag}
                        agent={ag}
                        compact
                        active={sec.presentIn.includes(ag)}
                      />
                    ))}
                  </div>
                </div>

                {sec.missingIn.length > 0 ? (
                  <div className="flex items-center gap-3">
                    <span
                      className="type-caption font-medium"
                      style={{ color: "var(--color-warn-ink)" }}
                    >
                      Missing in {sec.missingIn.map((a) => AGENT_META[a].short).join(" and ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const baseRule = entries.find(
                          (e) => e.kind === "rule" && e.agentOwner === sec.presentIn[0]
                        );
                        const missRule = entries.find(
                          (e) => e.kind === "rule" && e.agentOwner === sec.missingIn[0]
                        );
                        if (baseRule && missRule) {
                          onCompareEntries(baseRule.id, missRule.id);
                        }
                      }}
                      className="pressable btn-secondary rounded-full px-3.5 py-1.5 type-caption font-medium"
                    >
                      Compare
                    </button>
                  </div>
                ) : (
                  <span
                    className="type-caption font-medium"
                    style={{ color: "var(--color-ok-ink)" }}
                  >
                    Synced everywhere
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 3. Always-On Weight per Tool */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="type-h3 text-[var(--color-text-primary)]">
              Always-on files by tool
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {ALL_AGENT_TARGETS.map((ag) => {
                const active = selectedAgent === ag;
                return (
                  <button
                    key={ag}
                    type="button"
                    onClick={() => setSelectedAgent(ag)}
                    className={`pressable rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                      active
                        ? "bg-[var(--color-accent-tint)] text-[var(--color-accent-ink)]"
                        : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {AGENT_META[ag].short} ({audit.byAgent[ag].totalAlwaysOnTokens})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            {agentReport.items.map((item) => (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                onClick={() => onOpenEntry(item.id)}
                className="pressable flex w-full items-center justify-between rounded-xl bg-[var(--color-bg-surface)] px-5 py-3.5 text-left hover:bg-[var(--color-bg-subtle)]"
              >
                <div>
                  <div className="text-sm font-medium text-[var(--color-text-primary)]">
                    {item.title}
                  </div>
                  <div className="type-caption text-[var(--color-text-tertiary)]">
                    {item.kind === "rule" ? "Standing rule" : "Skill description"}
                  </div>
                </div>
                <span className="font-mono text-sm font-medium text-[var(--color-text-primary)] tabular-nums">
                  {item.tokens} tok
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
