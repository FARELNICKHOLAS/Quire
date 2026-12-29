import { motion } from "framer-motion";
import { AGENT_META, type AgentTarget, type DispatchMode } from "../../adapters/types";
import { AgentLogoSvgNode } from "../shared/AgentLogo";

interface StackFlowDiagramProps {
  promptName: string;
  skillCount: number;
  ruleCount: number;
  targetAgent: AgentTarget;
  dispatchMode: DispatchMode;
  combinedTokens: number;
}

/**
 * Live interactive context-stack visualizer (TasteSkill micro-diagram):
 * 3 parallel input lanes (Prompt, Skills, Rules) -> central Stack processor -> Target AI tool,
 * with quiet steel-blue pulses running along active lanes.
 */
export function StackFlowDiagram({
  promptName,
  skillCount,
  ruleCount,
  targetAgent,
  dispatchMode,
  combinedTokens,
}: StackFlowDiagramProps) {
  const hasSkills = skillCount > 0;
  const hasRules = ruleCount > 0;
  const targetLabel = AGENT_META[targetAgent].label;

  return (
    <div
      className="relative overflow-hidden rounded-2xl bg-[var(--color-bg-surface)] px-4 py-5 sm:px-6"
      aria-label={`Context stack flow into ${targetLabel}`}
    >
      <svg
        viewBox="0 0 880 196"
        className="h-auto w-full select-none"
        role="img"
        aria-hidden="true"
      >
        {/* Base connector paths (3 input lanes -> Hub -> Output) */}
        <path
          d="M 214 40 C 292 40, 296 98, 366 98"
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth="1.5"
          opacity="0.7"
        />
        <path
          d="M 214 98 L 366 98"
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth="1.5"
          opacity={hasSkills ? "0.7" : "0.25"}
          strokeDasharray={hasSkills ? undefined : "4 4"}
        />
        <path
          d="M 214 156 C 292 156, 296 98, 366 98"
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth="1.5"
          opacity={hasRules ? "0.7" : "0.25"}
          strokeDasharray={hasRules ? undefined : "4 4"}
        />
        <path
          d="M 526 98 L 664 98"
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth="1.75"
          opacity="0.85"
        />

        {/* Animated steel-blue signal pulses on active lanes */}
        <path
          d="M 214 40 C 292 40, 296 98, 366 98"
          fill="none"
          stroke="var(--color-accent-solid)"
          strokeWidth="2"
          strokeLinecap="round"
          className="diagram-pulse"
        />
        {hasSkills && (
          <path
            d="M 214 98 L 366 98"
            fill="none"
            stroke="var(--color-accent-solid)"
            strokeWidth="2"
            strokeLinecap="round"
            className="diagram-pulse-slow"
          />
        )}
        {hasRules && (
          <path
            d="M 214 156 C 292 156, 296 98, 366 98"
            fill="none"
            stroke="var(--color-accent-solid)"
            strokeWidth="2"
            strokeLinecap="round"
            className="diagram-pulse"
          />
        )}
        <path
          d="M 526 98 L 664 98"
          fill="none"
          stroke="var(--color-accent-solid)"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="diagram-pulse"
        />

        {/* Lane 1: Prompt */}
        <g>
          <rect
            x="16"
            y="18"
            width="198"
            height="44"
            rx="12"
            fill="var(--color-bg-canvas)"
            stroke="var(--color-border-subtle)"
          />
          <text
            x="32"
            y="37"
            fill="var(--color-text-tertiary)"
            fontSize="11.5"
            fontFamily="var(--font-sans)"
          >
            Prompt
          </text>
          <text
            x="32"
            y="53"
            fill="var(--color-text-primary)"
            fontSize="13"
            fontWeight="500"
            fontFamily="var(--font-mono)"
          >
            {promptName.length > 20 ? `${promptName.slice(0, 19)}…` : promptName}
          </text>
        </g>

        {/* Lane 2: Skills */}
        <g opacity={hasSkills ? 1 : 0.45}>
          <rect
            x="16"
            y="76"
            width="198"
            height="44"
            rx="12"
            fill="var(--color-bg-canvas)"
            stroke="var(--color-border-subtle)"
          />
          <text
            x="32"
            y="95"
            fill="var(--color-text-tertiary)"
            fontSize="11.5"
            fontFamily="var(--font-sans)"
          >
            Skills
          </text>
          <text
            x="32"
            y="111"
            fill="var(--color-text-primary)"
            fontSize="13"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            {skillCount === 0
              ? "None selected"
              : `${skillCount} ${skillCount === 1 ? "skill" : "skills"} active`}
          </text>
        </g>

        {/* Lane 3: Rules */}
        <g opacity={hasRules ? 1 : 0.45}>
          <rect
            x="16"
            y="134"
            width="198"
            height="44"
            rx="12"
            fill="var(--color-bg-canvas)"
            stroke="var(--color-border-subtle)"
          />
          <text
            x="32"
            y="153"
            fill="var(--color-text-tertiary)"
            fontSize="11.5"
            fontFamily="var(--font-sans)"
          >
            Rules
          </text>
          <text
            x="32"
            y="169"
            fill="var(--color-text-primary)"
            fontSize="13"
            fontWeight="500"
            fontFamily="var(--font-sans)"
          >
            {ruleCount === 0
              ? "None selected"
              : `${ruleCount} ${ruleCount === 1 ? "rule file" : "rule files"}`}
          </text>
        </g>

        {/* Center Processor Hub */}
        <motion.g
          key={`${dispatchMode}-${combinedTokens}`}
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <rect
            x="366"
            y="58"
            width="160"
            height="80"
            rx="18"
            fill="var(--color-bg-elevated)"
            stroke="var(--color-accent-solid)"
            strokeWidth="1.5"
          />
          <text
            x="446"
            y="89"
            textAnchor="middle"
            fill="var(--color-text-primary)"
            fontSize="20"
            fontWeight="600"
            fontFamily="var(--font-mono)"
          >
            {combinedTokens.toLocaleString()}
          </text>
          <text
            x="446"
            y="110"
            textAnchor="middle"
            fill="var(--color-text-secondary)"
            fontSize="12"
            fontFamily="var(--font-sans)"
          >
            {dispatchMode === "reference" ? "tokens (Short)" : "tokens (Full)"}
          </text>
        </motion.g>

        {/* Right Output: Target AI Tool */}
        <motion.g
          key={targetAgent}
          initial={{ opacity: 0.65 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          <rect
            x="664"
            y="66"
            width="200"
            height="64"
            rx="16"
            fill="var(--color-accent-tint)"
            stroke="var(--color-accent-solid)"
            strokeWidth="1.25"
          />
          <AgentLogoSvgNode
            agent={targetAgent}
            x={684}
            y={82}
            size={20}
            color="var(--color-accent-ink)"
          />
          <text
            x="714"
            y="94"
            fill="var(--color-accent-ink)"
            fontSize="15"
            fontWeight="600"
            fontFamily="var(--font-sans)"
          >
            {targetLabel}
          </text>
          <text
            x="714"
            y="113"
            fill="var(--color-text-secondary)"
            fontSize="12"
            fontFamily="var(--font-sans)"
          >
            Ready to use
          </text>
        </motion.g>
      </svg>
    </div>
  );
}
