import { motion } from "framer-motion";
import type { TriggerCollision } from "../../adapters/types";

interface TriggerOverlapVisualProps {
  collision: TriggerCollision;
}

const VENN_SPRING = { type: "spring" as const, duration: 0.45, bounce: 0 };

/**
 * Interactive Venn overlap diagram showing proportional trigger similarity
 * between two colliding SKILL.md descriptions.
 */
export function TriggerOverlapVisual({ collision }: TriggerOverlapVisualProps) {
  // Higher similarity pulls the two circles closer together
  const clamped = Math.max(0.2, Math.min(0.95, collision.similarity));
  const halfOffset = Math.round(92 - clamped * 52); // 43px at 95%, 82px at 20%
  const leftCx = 200 - halfOffset;
  const rightCx = 200 + halfOffset;
  const pct = Math.round(collision.similarity * 100);

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 400 176"
        className="h-auto w-full max-w-[380px] select-none"
        role="img"
        aria-label={`${collision.skillATitle} and ${collision.skillBTitle} overlap by ${pct} percent`}
      >
        {/* Left Skill Circle */}
        <motion.circle
          cy={88}
          r={68}
          initial={false}
          animate={{ cx: leftCx }}
          transition={VENN_SPRING}
          fill="var(--color-accent-solid)"
          fillOpacity="0.14"
          stroke="var(--color-accent-solid)"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />

        {/* Right Skill Circle */}
        <motion.circle
          cy={88}
          r={68}
          initial={false}
          animate={{ cx: rightCx }}
          transition={VENN_SPRING}
          fill="var(--color-warn-ink)"
          fillOpacity="0.16"
          stroke="var(--color-warn-ink)"
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />

        {/* Intersection Percentage */}
        <text
          x="200"
          y="85"
          textAnchor="middle"
          fill="var(--color-text-primary)"
          fontSize="22"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          {pct}%
        </text>
        <text
          x="200"
          y="104"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="11.5"
          fontFamily="var(--font-sans)"
        >
          overlap
        </text>

        {/* Left & Right Skill Labels */}
        <text
          x={Math.max(54, leftCx - 34)}
          y="168"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="12"
          fontFamily="var(--font-mono)"
        >
          {collision.skillATitle}
        </text>
        <text
          x={Math.min(346, rightCx + 34)}
          y="168"
          textAnchor="middle"
          fill="var(--color-text-secondary)"
          fontSize="12"
          fontFamily="var(--font-mono)"
        >
          {collision.skillBTitle}
        </text>
      </svg>
    </div>
  );
}
