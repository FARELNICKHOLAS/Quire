import {
  AGENT_META,
  type AgentTarget,
  type LinkState,
  type ReceiptAgent,
  type ReceiptOutcome,
} from "../../adapters/types";
import { AgentLogo } from "./AgentLogo";

/**
 * Clean agent pill with authentic tool logo (Claude, Codex, Antigravity, Cursor).
 */
export function AgentPill({
  agent,
  compact = false,
  active = true,
  className = "",
}: {
  agent: AgentTarget;
  compact?: boolean;
  active?: boolean;
  className?: string;
}) {
  const meta = AGENT_META[agent];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 type-caption font-medium select-none ${
        active
          ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
          : "text-[var(--color-text-tertiary)] opacity-55"
      } ${className}`}
      title={meta.label}
    >
      <AgentLogo agent={agent} size={13} />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  );
}

export function ReceiptAgentPill({ agent }: { agent: ReceiptAgent }) {
  if (agent === "local") {
    return (
      <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[var(--color-bg-subtle)] px-2.5 py-0.5 type-caption font-medium text-[var(--color-text-secondary)]">
        Local
      </span>
    );
  }
  return <AgentPill agent={agent} compact />;
}

export function LinkStateBadge({ state }: { state: LinkState }) {
  const map: Record<LinkState, { label: string; style: React.CSSProperties }> = {
    linked: {
      label: "Linked",
      style: {
        backgroundColor: "var(--color-ok-tint)",
        color: "var(--color-ok-ink)",
      },
    },
    "copied-drifted": {
      label: "Out of sync",
      style: {
        backgroundColor: "var(--color-warn-tint)",
        color: "var(--color-warn-ink)",
      },
    },
    conflict: {
      label: "Conflict",
      style: {
        backgroundColor: "var(--color-danger-tint)",
        color: "var(--color-danger-ink)",
      },
    },
    unlinked: {
      label: "Not linked",
      style: {
        backgroundColor: "var(--color-bg-subtle)",
        color: "var(--color-text-tertiary)",
      },
    },
  };
  const cfg = map[state];
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 type-caption font-medium"
      style={cfg.style}
    >
      {cfg.label}
    </span>
  );
}

export function OutcomeBadge({ outcome }: { outcome: ReceiptOutcome }) {
  const map: Record<ReceiptOutcome, { label: string; style: React.CSSProperties }> = {
    pass: {
      label: "Worked",
      style: {
        backgroundColor: "var(--color-ok-tint)",
        color: "var(--color-ok-ink)",
      },
    },
    warning: {
      label: "Mixed",
      style: {
        backgroundColor: "var(--color-warn-tint)",
        color: "var(--color-warn-ink)",
      },
    },
    regression: {
      label: "Broke",
      style: {
        backgroundColor: "var(--color-danger-tint)",
        color: "var(--color-danger-ink)",
      },
    },
  };
  const cfg = map[outcome];
  return (
    <span
      className="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 type-caption font-medium"
      style={cfg.style}
    >
      {cfg.label}
    </span>
  );
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
