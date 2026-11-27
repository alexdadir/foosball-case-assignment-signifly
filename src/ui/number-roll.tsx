"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "./cn";

/**
 * Odometer-style number: the old value rolls up and out, the new one rolls in.
 * Used for points and scores so changes are noticed on an info-screen.
 */
export function NumberRoll({ value, className }: { value: number | string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <span className={cn("relative inline-flex overflow-hidden tabular", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(value)}
          initial={reduce ? false : { y: "70%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { y: "-70%", opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
