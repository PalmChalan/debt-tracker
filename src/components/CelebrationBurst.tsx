"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "@/components/MotionPrimitives";

interface CelebrationBurstProps {
  burstKey: number;
}

const SPARKS = [
  { angle: -90, distance: 74, length: 14, width: 3, color: "var(--mint)", delay: 0 },
  { angle: -60, distance: 66, length: 10, width: 2.5, color: "var(--accent)", delay: 0.02 },
  { angle: -32, distance: 78, length: 13, width: 3, color: "var(--mint-bright)", delay: 0.03 },
  { angle: -4, distance: 62, length: 9, width: 2.5, color: "var(--accent)", delay: 0.01 },
  { angle: 26, distance: 74, length: 13, width: 3, color: "var(--mint)", delay: 0.04 },
  { angle: 56, distance: 64, length: 10, width: 2.5, color: "var(--warn-bright)", delay: 0.02 },
  { angle: 88, distance: 72, length: 12, width: 3, color: "var(--mint-bright)", delay: 0.03 },
  { angle: 120, distance: 66, length: 10, width: 2.5, color: "var(--accent)", delay: 0.01 },
  { angle: 148, distance: 76, length: 13, width: 3, color: "var(--mint)", delay: 0.04 },
  { angle: 178, distance: 62, length: 9, width: 2.5, color: "var(--iris)", delay: 0.02 },
  { angle: 208, distance: 76, length: 13, width: 3, color: "var(--mint-bright)", delay: 0.03 },
  { angle: 238, distance: 66, length: 10, width: 2.5, color: "var(--accent)", delay: 0.01 },
];

/**
 * Restrained Fintech Celebration for rare payoff milestones
 * (clearing a debt to 0, or completing every payment due this month).
 * Non-blocking, pointer-events-none, GPU-composited transform/opacity only.
 */
export function CelebrationBurst({ burstKey }: CelebrationBurstProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex justify-center lg:left-[248px]"
    >
      <AnimatePresence>
        {burstKey > 0 && (
          <motion.div
            key={burstKey}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="relative flex h-44 w-44 items-center justify-center"
          >
            {/* Soft Freedom Mint expanding halo */}
            <motion.span
              initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.7 }}
              animate={
                prefersReducedMotion
                  ? { opacity: [0, 0.35, 0] }
                  : { opacity: [0, 0.45, 0], scale: [0.7, 1.35, 1.55] }
              }
              transition={{ duration: 0.65, ease: EASE_OUT }}
              className="absolute h-24 w-24 rounded-full"
              style={{
                border: "2px solid var(--mint)",
                background:
                  "radial-gradient(circle, var(--mint-soft) 0%, transparent 72%)",
              }}
            />

            {/* Radial geometric sparks (dropped under prefers-reduced-motion) */}
            {!prefersReducedMotion &&
              SPARKS.map((spark, idx) => {
                const rad = (spark.angle * Math.PI) / 180;
                const tx = Math.cos(rad) * spark.distance;
                const ty = Math.sin(rad) * spark.distance;
                return (
                  <motion.span
                    key={idx}
                    initial={{
                      opacity: 0,
                      x: Math.cos(rad) * 16,
                      y: Math.sin(rad) * 16,
                      scale: 0.5,
                      rotate: spark.angle + 90,
                    }}
                    animate={{
                      opacity: [0, 1, 1, 0],
                      x: [Math.cos(rad) * 16, tx * 0.85, tx],
                      y: [Math.sin(rad) * 16, ty * 0.85, ty],
                      scale: [0.5, 1.05, 0.4],
                    }}
                    transition={{
                      duration: 0.62,
                      delay: spark.delay,
                      ease: EASE_OUT,
                      times: [0, 0.28, 0.72, 1],
                    }}
                    className="absolute rounded-full"
                    style={{
                      width: `${spark.width}px`,
                      height: `${spark.length}px`,
                      backgroundColor: spark.color,
                    }}
                  />
                );
              })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
