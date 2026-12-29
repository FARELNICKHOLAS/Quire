import { motion } from "framer-motion";
import {
  AGENT_META,
  ALL_AGENT_TARGETS,
  type AgentTarget,
  type TargetLinkStatus,
} from "../../adapters/types";
import { AgentLogoSvgNode } from "../shared/AgentLogo";

interface SyncTopologyDiagramProps {
  entryTitle: string;
  destinationLabel: string;
  targets: TargetLinkStatus[];
  onSelectAgent?: (target: AgentTarget) => void;
}

const TARGET_Y: Record<AgentTarget, number> = {
  claude: 34,
  codex: 86,
  agy: 138,
  cursor: 190,
};

/**
 * Hub-and-spoke Sync Visualizer:
 * Single source Markdown file on the left fanning into 4 AI tool folders on the right.
 * Linked branches pulse smoothly; drifted branches highlight in amber.
 */
export function SyncTopologyDiagram({
  entryTitle,
  destinationLabel,
  targets,
  onSelectAgent,
}: SyncTopologyDiagramProps) {
  return (
    <div className="overflow-hidden rounded-2xl bg-[var(--color-bg-surface)] px-4 py-5 sm:px-6">
      <svg
        viewBox="0 0 880 224"
        className="h-auto w-full select-none"
        role="img"
        aria-label={`Sync status for ${entryTitle}`}
      >
        {/* Connectors from central file hub to 4 AI tools */}
        {ALL_AGENT_TARGETS.map((ag) => {
          const st = targets.find((t) => t.target === ag);
          const state = st?.state ?? "unlinked";
          const y = TARGET_Y[ag];
          const path = `M 256 112 C 380 112, 410 ${y}, 548 ${y}`;
          const isLinked = state === "linked";
          const isDrifted = state === "copied-drifted";

          return (
            <g key={ag}>
              <path
                d={path}
                fill="none"
                stroke={
                  isLinked
                    ? "var(--color-ok-ink)"
                    : isDrifted
                    ? "var(--color-warn-ink)"
                    : "var(--color-border-strong)"
                }
                strokeWidth={isLinked || isDrifted ? "1.6" : "1.2"}
                strokeDasharray={isDrifted ? "5 5" : undefined}
                opacity={isLinked ? "0.7" : isDrifted ? "0.85" : "0.3"}
              />
              {isLinked && (
                <path
                  d={path}
                  fill="none"
                  stroke="var(--color-ok-ink)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="diagram-pulse"
                />
              )}
            </g>
          );
        })}

        {/* Source Vault File Hub */}
        <motion.g
          key={entryTitle}
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <rect
            x="16"
            y="68"
            width="240"
            height="88"
            rx="18"
            fill="var(--color-bg-elevated)"
            stroke="var(--color-border-strong)"
            strokeWidth="1.25"
          />
          <text
            x="36"
            y="99"
            fill="var(--color-text-tertiary)"
            fontSize="12"
            fontFamily="var(--font-sans)"
          >
            Source file
          </text>
          <text
            x="36"
            y="123"
            fill="var(--color-text-primary)"
            fontSize="15"
            fontWeight="600"
            fontFamily="var(--font-mono)"
          >
            {entryTitle.length > 20 ? `${entryTitle.slice(0, 19)}…` : entryTitle}
          </text>
          <text
            x="36"
            y="142"
            fill="var(--color-accent-ink)"
            fontSize="11.5"
            fontFamily="var(--font-mono)"
          >
            {destinationLabel.length > 26
              ? `…${destinationLabel.slice(-25)}`
              : destinationLabel}
          </text>
        </motion.g>

        {/* 4 Target Tool Nodes */}
        {ALL_AGENT_TARGETS.map((ag) => {
          const st = targets.find((t) => t.target === ag);
          const state = st?.state ?? "unlinked";
          const y = TARGET_Y[ag];
          const isLinked = state === "linked";
          const isDrifted = state === "copied-drifted";

          return (
            <g
              key={ag}
              className="cursor-pointer"
              onClick={() => onSelectAgent?.(ag)}
            >
              <rect
                x="548"
                y={y - 20}
                width="316"
                height="40"
                rx="12"
                fill={
                  isLinked
                    ? "var(--color-ok-tint)"
                    : isDrifted
                    ? "var(--color-warn-tint)"
                    : "var(--color-bg-canvas)"
                }
                stroke={
                  isLinked
                    ? "var(--color-ok-ink)"
                    : isDrifted
                    ? "var(--color-warn-ink)"
                    : "var(--color-border-subtle)"
                }
                strokeOpacity={isLinked || isDrifted ? "0.45" : "0.9"}
              />
              <AgentLogoSvgNode
                agent={ag}
                x={564}
                y={y - 8}
                size={16}
                color="var(--color-text-primary)"
              />
              <text
                x="590"
                y={y + 5}
                fill="var(--color-text-primary)"
                fontSize="13.5"
                fontWeight="500"
                fontFamily="var(--font-sans)"
              >
                {AGENT_META[ag].label}
              </text>
              <text
                x="846"
                y={y + 5}
                textAnchor="end"
                fill={
                  isLinked
                    ? "var(--color-ok-ink)"
                    : isDrifted
                    ? "var(--color-warn-ink)"
                    : "var(--color-text-tertiary)"
                }
                fontSize="12"
                fontWeight="500"
                fontFamily="var(--font-sans)"
              >
                {isLinked ? "Synced" : isDrifted ? "Out of sync" : "Not linked"}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
