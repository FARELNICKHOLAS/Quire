import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Copy } from "lucide-react";

const ICON_SPRING = { type: "spring" as const, duration: 0.3, bounce: 0 };

/**
 * Exact better-motion contextual icon cross-fade (Copy -> Check):
 * scale 0.25 -> 1, opacity 0 -> 1, blur 4px -> 0 over 0.3s spring (bounce: 0),
 * with reduced-motion opacity fallback.
 */
export function AnimatedCopyIcon({ copied }: { copied: boolean }) {
  const reduced = useReducedMotion();

  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <AnimatePresence mode="popLayout" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
            }
            animate={
              reduced
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, filter: "blur(0px)" }
            }
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
            }
            transition={reduced ? { duration: 0.15 } : ICON_SPRING}
            className="inline-flex"
          >
            <Check className="h-4 w-4" strokeWidth={2} />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
            }
            animate={
              reduced
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, filter: "blur(0px)" }
            }
            exit={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.25, filter: "blur(4px)" }
            }
            transition={reduced ? { duration: 0.15 } : ICON_SPRING}
            className="inline-flex"
          >
            <Copy className="h-4 w-4" strokeWidth={1.75} />
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
