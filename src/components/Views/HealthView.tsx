import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Minus } from "lucide-react";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type AuditReport,
  type VaultEntry,
} from "../../adapters/types";
import { AgentLogo } from "../shared/AgentLogo";
import { ApplePopup } from "../shared/ApplePopup";
import { TriggerOverlapVisual } from "../Visuals/TriggerOverlapVisual";

const TAB_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0 };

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
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="type-title text-[var(--color-text-primary)]">Health</h1>

        {/* Tool selector with shared layoutId spring */}
        <div className="inline-flex items-center gap-1 rounded-full bg-[var(--color-bg-surface)] p-1">
          {ALL_AGENT_TARGETS.map((ag) => {
            const active = selectedAgent === ag;
            return (
              <button
                key={ag}
                type="button"
                onClick={() => setSelectedAgent(ag)}
                className={`pressable relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 type-caption font-medium transition-colors ${
                  active
                    ? "text-[var(--color-accent-ink)]"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="health-agent-pill"
                    transition={TAB_SPRING}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--color-accent-tint)]"
                  />
                )}
                <AgentLogo agent={ag} size={13} />
                <span>{AGENT_META[ag].short}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3 Big Visual Numbers — Zero sentences */}
      <div className="mb-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <ApplePopup delay={0.03}>
        <div className="apple-hover-lift rounded-2xl bg-[var(--color-bg-surface)] p-6">
          <div className="type-figure text-[var(--color-text-primary)]">
            {agentReport.totalAlwaysOnTokens.toLocaleString()}
          </div>
          <p className="type-caption mt-1 text-[var(--color-text-secondary)]">
            Always-on tokens ({AGENT_META[selectedAgent].short})
          </p>
        </div>
        </ApplePopup>

        <ApplePopup delay={0.075}>
        <div className="apple-hover-lift rounded-2xl bg-[var(--color-bg-surface)] p-6">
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
          <p className="type-caption mt-1 text-[var(--color-text-secondary)]">
            Skill overlap
          </p>
        </div>
        </ApplePopup>

        <ApplePopup delay={0.12}>
        <div className="apple-hover-lift rounded-2xl bg-[var(--color-bg-surface)] p-6">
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
          <p className="type-caption mt-1 text-[var(--color-text-secondary)]">
            Missing rule
          </p>
        </div>
        </ApplePopup>
      </div>

      <div className="space-y-10">
        {/* 1. Visual Venn Overlap Diagram */}
        {audit.collisions.length > 0 && (
          <section className="space-y-4">
            <h2 className="type-h3 text-[var(--color-text-primary)]">
              Skill trigger overlap
            </h2>
            {audit.collisions.map((col) => (
              <div
                key={`${col.skillAId}:${col.skillBId}`}
                className="grid grid-cols-1 items-center gap-6 rounded-2xl bg-[var(--color-bg-surface)] p-6 md:grid-cols-12"
              >
                <div className="md:col-span-6">
                  <TriggerOverlapVisual collision={col} />
                </div>

                <div className="space-y-5 md:col-span-6">
                  <div className="flex flex-wrap gap-2">
                    {col.sharedTerms.map((term) => (
                      <span
                        key={term}
                        className="rounded-full px-3 py-1 font-mono type-caption"
                        style={{
                          backgroundColor: "var(--color-warn-tint)",
                          color: "var(--color-warn-ink)",
                        }}
                      >
                        {term}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onCompareEntries(col.skillAId, col.skillBId)}
                      className="pressable btn-primary rounded-full px-4 py-2 text-sm font-medium"
                    >
                      Compare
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
              </div>
            ))}
          </section>
        )}

        {/* 2. Clean Visual 4-Tool Coverage Matrix */}
        <section className="space-y-4">
          <h2 className="type-h3 text-[var(--color-text-primary)]">
            Rule matrix
          </h2>

          <div className="overflow-x-auto rounded-2xl bg-[var(--color-bg-surface)] p-5">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr>
                  <th className="pb-4 pe-4 type-caption font-medium text-[var(--color-text-tertiary)]">
                    Section
                  </th>
                  {ALL_AGENT_TARGETS.map((ag) => (
                    <th
                      key={ag}
                      className="pb-4 px-3 text-center type-caption font-medium text-[var(--color-text-secondary)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AgentLogo agent={ag} size={13} />
                        <span>{AGENT_META[ag].short}</span>
                      </span>
                    </th>
                  ))}
                  <th className="pb-4 ps-4 text-right type-caption font-medium text-[var(--color-text-tertiary)]" />
                </tr>
              </thead>
              <tbody>
                {audit.ruleParity.map((sec) => (
                  <tr key={sec.topicKey} className="border-t border-[var(--color-border-subtle)]">
                    <td className="py-3.5 pe-4 text-sm font-medium text-[var(--color-text-primary)]">
                      {sec.heading}
                    </td>
                    {ALL_AGENT_TARGETS.map((ag) => {
                      const hasIt = sec.presentIn.includes(ag);
                      return (
                        <td key={ag} className="px-3 py-3.5 text-center">
                          <span
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full"
                            style={
                              hasIt
                                ? {
                                    backgroundColor: "var(--color-ok-tint)",
                                    color: "var(--color-ok-ink)",
                                  }
                                : {
                                    backgroundColor: "var(--color-warn-tint)",
                                    color: "var(--color-warn-ink)",
                                  }
                            }
                            aria-label={hasIt ? "Present" : "Missing"}
                          >
                            {hasIt ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                            ) : (
                              <Minus className="h-3.5 w-3.5" strokeWidth={2.2} />
                            )}
                          </span>
                        </td>
                      );
                    })}
                    <td className="py-3.5 ps-4 text-right">
                      {sec.missingIn.length > 0 && (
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
                          className="pressable btn-secondary rounded-full px-3 py-1 type-caption font-medium"
                        >
                          Fix
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Always-On Weight List */}
        <section className="space-y-3">
          <h2 className="type-h3 text-[var(--color-text-primary)]">
            Always-on files ({AGENT_META[selectedAgent].short})
          </h2>
          <div className="space-y-2">
            {agentReport.items.map((item) => (
              <button
                key={`${item.kind}:${item.id}`}
                type="button"
                onClick={() => onOpenEntry(item.id)}
                className="pressable flex w-full items-center justify-between rounded-xl bg-[var(--color-bg-surface)] px-5 py-3.5 text-left hover:bg-[var(--color-bg-subtle)]"
              >
                <span className="text-sm font-medium text-[var(--color-text-primary)]">
                  {item.title}
                </span>
                <span className="font-mono text-sm text-[var(--color-text-secondary)] tabular-nums">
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
