import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Terminal } from "lucide-react";
import { ALL_AGENT_TARGETS, AGENT_META, type AgentTarget, type QuireConfig } from "../../adapters/types";
import { buildAgentConnectors } from "../../core/connectors";
import { AgentLogo } from "../shared/AgentLogo";
import { AnimatedCopyIcon } from "../shared/AnimatedCopyIcon";
import { ApplePopup } from "../shared/ApplePopup";

const TAB_SPRING = { type: "spring" as const, duration: 0.4, bounce: 0 };

interface GuideViewProps {
  mode: "demo-sandbox" | "astro-local";
  config: QuireConfig | null;
  onGoToSync: () => void;
  onGoToLibrary: () => void;
  onGoToStacks: () => void;
  onNotify: (msg: string) => void;
}

const AGENT_PLAYBOOK: Array<{
  agent: AgentTarget;
  action: string;
  say: string;
  toolUsed: string;
}> = [
  {
    agent: "claude",
    action: "Create or refine a skill",
    say: "Create a skill in Quire called api-error-guard with strict Zod checks and commit a snapshot.",
    toolUsed: "create_entry  save_snapshot",
  },
  {
    agent: "codex",
    action: "Edit and attach before/after proof",
    say: "Update strict-json-review in Quire to forbid null fallbacks, then attach our before and after outputs as proof.",
    toolUsed: "update_entry  add_proof",
  },
  {
    agent: "agy",
    action: "Run a stack and log a receipt",
    say: "Load my pr-review-strict stack from Quire for this diff, then log a pass receipt and pin a note.",
    toolUsed: "get_stack  log_receipt  add_note",
  },
  {
    agent: "cursor",
    action: "Audit and sync rules into your repo",
    say: "Run Quire health audit, copy the missing rule section into Cursor rules, and sync it to this project folder.",
    toolUsed: "run_health_audit  sync_target",
  },
];

const SHORTCUTS: Array<{ keys: string; label: string }> = [
  { keys: "âŒ˜ / Ctrl + K", label: "Quick jump to any skill, rule, prompt, or stack" },
  { keys: "âŒ˜ / Ctrl + Shift + S", label: "Save a forward Git version snapshot" },
  { keys: "âŒ˜ / Ctrl + Shift + L", label: "Log a SHA-pinned run receipt" },
  { keys: "âŒ˜ / Ctrl + Shift + E", label: "Export a Stack or Diff PNG / SVG card" },
];

export function GuideView({
  mode,
  config,
  onGoToSync,
  onGoToLibrary,
  onGoToStacks,
  onNotify,
}: GuideViewProps) {
  const [selectedTool, setSelectedTool] = useState<AgentTarget>("claude");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const connectors = buildAgentConnectors({
    quireRoot: "D:/Quire",
    vaultPath: "D:/Quire/.quire-local-vault",
    projectDir: config?.active_project_dir || "D:/Quire",
  });
  const activeConnector =
    connectors.find((c) => c.target === selectedTool) ?? connectors[0];

  async function copy(key: string, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard restriction
    }
    setCopiedKey(key);
    onNotify(`Copied ${label}`);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  }

  return (
    <div className="container-studio py-8 sm:py-10 space-y-12">
      {/* Header + 4 Tool Brand Strip */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-2 max-w-[58ch]">
          <h1 className="type-title text-[var(--color-text-primary)]">
            How Quire works
          </h1>
          <p className="type-body text-[var(--color-text-secondary)]">
            Connect once over MCP. Your AI agents read, edit, prove, stack, and sync plain Markdown files while Quire tracks versions and health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ALL_AGENT_TARGETS.map((ag) => (
            <span
              key={ag}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--color-bg-surface)] px-3.5 py-1.5 text-sm font-medium text-[var(--color-text-primary)]"
            >
              <AgentLogo agent={ag} size={15} />
              <span>{AGENT_META[ag].label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Visual 3-Step Workflow Diagram */}
      <ApplePopup delay={0.04}>
      <section className="overflow-hidden rounded-2xl bg-[var(--color-bg-surface)] px-4 py-6 sm:px-6">
        <svg
          viewBox="0 0 880 148"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Three step workflow: Connect MCP, Talk to your agent, Inspect in Quire"
        >
          {/* Connecting flow arrows */}
          <path
            d="M 272 74 L 314 74"
            fill="none"
            stroke="var(--color-accent-solid)"
            strokeWidth="1.75"
            opacity="0.6"
          />
          <path
            d="M 272 74 L 314 74"
            fill="none"
            stroke="var(--color-accent-solid)"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="diagram-pulse"
          />
          <path
            d="M 566 74 L 608 74"
            fill="none"
            stroke="var(--color-accent-solid)"
            strokeWidth="1.75"
            opacity="0.6"
          />
          <path
            d="M 566 74 L 608 74"
            fill="none"
            stroke="var(--color-accent-solid)"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="diagram-pulse-slow"
          />

          {[
            {
              x: 16,
              step: "01",
              title: "Connect MCP",
              sub: "One command or JSON block",
              pill: "17 read + write tools",
            },
            {
              x: 314,
              step: "02",
              title: "Ask your agent",
              sub: "Edit skills, add proof, sync",
              pill: "Zero manual forms",
            },
            {
              x: 608,
              step: "03",
              title: "Inspect in Quire",
              sub: "Scrub diffs, check health",
              pill: "100% pure Markdown",
            },
          ].map((card) => (
            <g key={card.step}>
              <rect
                x={card.x}
                y="18"
                width="256"
                height="112"
                rx="18"
                fill="var(--color-bg-elevated)"
                stroke="var(--color-border-subtle)"
              />
              <text
                x={card.x + 20}
                y="45"
                fill="var(--color-accent-ink)"
                fontSize="12"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                {card.step}
              </text>
              <text
                x={card.x + 20}
                y="72"
                fill="var(--color-text-primary)"
                fontSize="16"
                fontWeight="600"
                fontFamily="var(--font-sans)"
              >
                {card.title}
              </text>
              <text
                x={card.x + 20}
                y="94"
                fill="var(--color-text-secondary)"
                fontSize="12.5"
                fontFamily="var(--font-sans)"
              >
                {card.sub}
              </text>
              <text
                x={card.x + 20}
                y="115"
                fill="var(--color-text-tertiary)"
                fontSize="11.5"
                fontFamily="var(--font-mono)"
              >
                {card.pill}
              </text>
            </g>
          ))}
        </svg>
      </section>
      </ApplePopup>

      {/* Step 1: Pick Your Tool & Copy Connect Command */}
      <ApplePopup delay={0.09}>
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="type-h3 text-[var(--color-text-primary)]">
            1. Connect your agent
          </h2>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[var(--color-bg-surface)] p-1">
            {ALL_AGENT_TARGETS.map((ag) => {
              const active = selectedTool === ag;
              return (
                <button
                  key={ag}
                  type="button"
                  onClick={() => setSelectedTool(ag)}
                  className={`pressable relative inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "text-[var(--color-accent-ink)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="guide-tool-pill"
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
        </div>

        <div className="rounded-2xl bg-[var(--color-bg-surface)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AgentLogo agent={activeConnector.target} size={18} />
              <span className="text-[15px] font-semibold text-[var(--color-text-primary)]">
                {activeConnector.label}
              </span>
              <span className="font-mono type-caption text-[var(--color-text-tertiary)]">
                {activeConnector.configPath}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void copy(
                    `setup-${activeConnector.target}`,
                    activeConnector.cliCommand ?? activeConnector.jsonSnippet,
                    `${activeConnector.label} setup`
                  )
                }
                className="pressable btn-primary inline-flex items-center gap-1.5 rounded-full py-1.5 ps-3.5 pe-4 type-caption font-medium"
              >
                <AnimatedCopyIcon copied={copiedKey === `setup-${activeConnector.target}`} />
                <span>
                  {copiedKey === `setup-${activeConnector.target}`
                    ? "Copied"
                    : activeConnector.cliCommand
                    ? "Copy command"
                    : "Copy JSON"}
                </span>
              </button>

              <button
                type="button"
                onClick={onGoToSync}
                className="pressable btn-secondary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 type-caption font-medium"
              >
                <span>Open Sync</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {activeConnector.cliCommand ? (
            <div className="rounded-xl bg-[var(--color-bg-canvas)] p-4 font-mono text-sm text-[var(--color-text-primary)] break-all">
              <Terminal
                className="me-2 inline-block h-4 w-4 align-text-bottom text-[var(--color-text-tertiary)]"
                strokeWidth={1.75}
              />
              {activeConnector.cliCommand}
            </div>
          ) : (
            <pre className="overflow-x-auto rounded-xl bg-[var(--color-bg-canvas)] p-4 font-mono type-caption text-[var(--color-text-secondary)]">
              {activeConnector.jsonSnippet}
            </pre>
          )}
        </div>
      </section>
      </ApplePopup>

      {/* Step 2: Say This To Your Agent (Zero Manual Typing) */}
      <section className="space-y-4">
        <h2 className="type-h3 text-[var(--color-text-primary)]">
          2. Let your agent fill Quire for you
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {AGENT_PLAYBOOK.map((item, idx) => (
            <ApplePopup key={item.agent} delay={0.12 + idx * 0.04}>
            <div
              className="apple-hover-lift flex h-full flex-col justify-between gap-4 rounded-2xl bg-[var(--color-bg-surface)] p-5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-text-primary)]">
                    <AgentLogo agent={item.agent} size={15} />
                    <span>{item.action}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void copy(`say-${item.agent}`, item.say, "prompt")}
                    className="pressable inline-flex items-center gap-1 rounded-full bg-[var(--color-bg-subtle)] px-2.5 py-1 type-caption text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  >
                    <AnimatedCopyIcon copied={copiedKey === `say-${item.agent}`} />
                    <span>{copiedKey === `say-${item.agent}` ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                <p className="rounded-xl bg-[var(--color-bg-canvas)] px-4 py-3 text-sm text-[var(--color-text-primary)]">
                  "{item.say}"
                </p>
              </div>

              <p className="font-mono type-caption text-[var(--color-text-tertiary)]">
                MCP: {item.toolUsed}
              </p>
            </div>
            </ApplePopup>
          ))}
        </div>
      </section>

      {/* Step 3: Local vs Deployed + Keyboard Shortcuts */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="space-y-4 rounded-2xl bg-[var(--color-bg-surface)] p-6 md:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-h3 text-[var(--color-text-primary)]">
              Local studio vs. web
            </h2>
            <span
              className="rounded-full px-2.5 py-0.5 font-mono type-caption"
              style={{
                backgroundColor: "var(--color-accent-tint)",
                color: "var(--color-accent-ink)",
              }}
            >
              {mode === "astro-local" ? "Local mode" : "Web mode"}
            </span>
          </div>

          <div className="space-y-3 type-note text-[var(--color-text-secondary)]">
            <p>
              Run <code className="rounded bg-[var(--color-bg-canvas)] px-1.5 py-0.5 font-mono text-[var(--color-text-primary)]">pnpm dev:local</code> on your machine for live disk watching, real Git commits, and direct project-folder syncing.
            </p>
            <p>
              The hosted site on <span className="font-mono text-[var(--color-text-primary)]">quire.farelnickholas.tech</span> is password-protected for private access and card exports from anywhere.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onGoToLibrary}
              className="pressable btn-secondary rounded-full px-4 py-1.5 type-caption font-medium"
            >
              Open Library
            </button>
            <button
              type="button"
              onClick={onGoToStacks}
              className="pressable btn-secondary rounded-full px-4 py-1.5 type-caption font-medium"
            >
              Open Stacks
            </button>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl bg-[var(--color-bg-surface)] p-6 md:col-span-6">
          <h2 className="type-h3 text-[var(--color-text-primary)]">
            Shortcuts
          </h2>
          <div className="space-y-2.5">
            {SHORTCUTS.map((s) => (
              <div
                key={s.keys}
                className="flex items-center justify-between gap-3 rounded-xl bg-[var(--color-bg-canvas)] px-3.5 py-2.5"
              >
                <span className="type-caption text-[var(--color-text-secondary)]">
                  {s.label}
                </span>
                <kbd className="shrink-0 rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono type-caption text-[var(--color-text-primary)]">
                  {s.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
