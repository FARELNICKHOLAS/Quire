import type React from "react";
import { motion, useReducedMotion } from "framer-motion";

export const APPLE_EASE = [0.22, 1, 0.36, 1] as const;
export const APPLE_SPRING = { type: "spring" as const, duration: 0.42, bounce: 0 };

interface ApplePopupProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Reusable Apple-design popup entrance surface:
 * Scales subtly from 0.97 + 10px lift + 3px blur into crisp rest.
 * Automatically degrades to a gentle opacity cross-fade under prefers-reduced-motion.
 */
export function ApplePopup({ children, delay = 0, className = "" }: ApplePopupProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={
        reduced
          ? { opacity: 0 }
          : { opacity: 0, y: 10, scale: 0.975, filter: "blur(3px)" }
      }
      animate={
        reduced
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
      }
      transition={
        reduced
          ? { duration: 0.16, delay }
          : { duration: 0.36, delay, ease: APPLE_EASE }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}
