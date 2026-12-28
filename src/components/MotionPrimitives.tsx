"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { formatMoney } from "@/lib/finance/money";

/**
 * Shared Motion curves matching CSS tokens in globals.css (--ease-out, --ease-in-out, --ease-drawer).
 */
export const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
export const EASE_IN_OUT: [number, number, number, number] = [
  0.77, 0, 0.175, 1,
];
export const EASE_DRAWER: [number, number, number, number] = [
  0.32, 0.72, 0, 1,
];

/** Crisp, zero-bounce spring for shared-element gliding pills & nav indicators */
export const SPRING_INDICATOR = {
  type: "spring" as const,
  stiffness: 440,
  damping: 36,
  mass: 0.8,
};

/** Weighted spring for list / milestone reordering (no overshoot) */
export const SPRING_LIST = {
  type: "spring" as const,
  stiffness: 380,
  damping: 34,
  mass: 0.9,
};

/**
 * Smoothly interpolates a numeric value on discrete changes (filter switches,
 * strategy changes, logged payments) while skipping initial mount for zero CLS.
 * Pass `animate={false}` while the user is actively typing so inputs never lag.
 */
export function useAnimatedNumber(
  target: number,
  {
    animate = true,
    durationMs = 280,
  }: { animate?: boolean; durationMs?: number } = {}
): number {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const from = currentRef.current;
    if (from === target || !animate || prefersReducedMotion) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const startTime = performance.now();
    const delta = target - from;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out matching the strong tactile deceleration feel
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + delta * eased);
      currentRef.current = next;
      setDisplay(next);

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [target, animate, durationMs, prefersReducedMotion]);

  return display;
}

interface AnimatedMoneyProps {
  value: number;
  currency: string;
  compact?: boolean;
  signed?: boolean;
  hideZeroDecimals?: boolean;
  animate?: boolean;
  durationMs?: number;
  className?: string;
}

export function AnimatedMoney({
  value,
  currency,
  compact,
  signed,
  hideZeroDecimals,
  animate = true,
  durationMs = 280,
  className,
}: AnimatedMoneyProps) {
  const display = useAnimatedNumber(value, { animate, durationMs });
  return (
    <span className={className}>
      {formatMoney(display, currency, { compact, signed, hideZeroDecimals })}
    </span>
  );
}

interface AnimatedPercentProps {
  value: number;
  animate?: boolean;
  durationMs?: number;
  className?: string;
}

export function AnimatedPercent({
  value,
  animate = true,
  durationMs = 300,
  className,
}: AnimatedPercentProps) {
  const display = useAnimatedNumber(value, { animate, durationMs });
  return <span className={className}>{display}%</span>;
}

interface FreedomProgressRingProps {
  paidPct: number;
  ariaLabel: string;
  clearedLabel: string;
  celebrating?: boolean;
}

/**
 * Tactile Freedom Progress Ring:
 * - Draws in cleanly once on initial mount (520ms ease-out).
 * - Smoothly updates on filter changes or logged payments (420ms ease-out).
 * - Emits a restrained Freedom Mint halo pulse when celebrating a milestone.
 */
export function FreedomProgressRing({
  paidPct,
  ariaLabel,
  clearedLabel,
  celebrating = false,
}: FreedomProgressRingProps) {
  const prefersReducedMotion = useReducedMotion();
  const clamped = Math.min(100, Math.max(0, paidPct));
  const ringRadius = 44;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (clamped / 100) * ringCircumference;

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center self-start sm:self-center">
      {celebrating && (
        <motion.span
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={
            prefersReducedMotion
              ? { opacity: [0, 0.35, 0] }
              : { opacity: [0, 0.45, 0], scale: [0.92, 1.18, 1.24] }
          }
          transition={{ duration: 0.7, ease: EASE_OUT }}
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            boxShadow: "0 0 0 2px var(--mint), 0 0 28px 4px var(--mint-soft)",
          }}
        />
      )}

      <svg
        className="h-28 w-28 -rotate-90"
        viewBox="0 0 104 104"
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient
            id="freedomRingGrad"
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--mint)" />
          </linearGradient>
        </defs>
        <circle
          cx="52"
          cy="52"
          r={ringRadius}
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth="9"
        />
        <motion.circle
          cx="52"
          cy="52"
          r={ringRadius}
          fill="none"
          stroke="url(#freedomRingGrad)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={ringCircumference}
          initial={
            prefersReducedMotion
              ? { strokeDashoffset: ringOffset }
              : { strokeDashoffset: ringCircumference }
          }
          animate={{ strokeDashoffset: ringOffset }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.52, ease: EASE_OUT }
          }
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-2xl font-extrabold tabular-nums">
          <AnimatedPercent value={clamped} durationMs={400} />
        </span>
        <span className="text-[10px] font-medium text-[var(--text-muted)]">
          {clearedLabel}
        </span>
      </div>
    </div>
  );
}
