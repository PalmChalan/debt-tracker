"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const HOLD_DURATION_MS = 1200;
const POINTER_SLOP_PX = 14;

interface HoldConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  tapHint?: string;
  clickAgainLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  autoFocus?: boolean;
}

/**
 * Deliberate Hold-to-Confirm destructive button with full accessibility fallback:
 * - Pointer/keyboard users can hold for 1.2s to confirm.
 * - Short tap gives clear visual + aria-live feedback AND arms a non-timed
 *   second click (also enabled automatically under prefers-reduced-motion) so
 *   voice-control, switch, and motor-impaired users are never blocked.
 */
export function HoldConfirmButton({
  label,
  holdingLabel,
  tapHint,
  clickAgainLabel,
  onConfirm,
  disabled = false,
  className,
  autoFocus = false,
}: HoldConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [armed, setArmed] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const hintId = useId();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const armTimerRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const confirmedRef = useRef(false);
  const startedAtRef = useRef<number>(0);
  const skipNextClickRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isThai =
    typeof document !== "undefined" && document.documentElement.lang === "th";
  const resolvedTapHint =
    tapHint ??
    (isThai
      ? "กดค้าง 1.2 วินาที หรือคลิกอีกครั้งเพื่อยืนยัน"
      : "Hold 1.2s, or click again to confirm");
  const resolvedClickAgain =
    clickAgainLabel ??
    (isThai ? "คลิกอีกครั้งเพื่อยืนยัน" : "Click again to confirm");

  const clearArmTimer = useCallback(() => {
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
  }, []);

  const cancelHold = useCallback((wasShortTap = false) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pointerIdRef.current = null;
    setHolding(false);
    if (wasShortTap) {
      setArmed(true);
      setStatusMessage(resolvedTapHint);
      clearArmTimer();
      armTimerRef.current = window.setTimeout(() => {
        setArmed(false);
        setStatusMessage("");
      }, 6000);
    }
  }, [clearArmTimer, resolvedTapHint]);

  const startHold = useCallback(() => {
    if (disabled || timerRef.current !== null) return;
    confirmedRef.current = false;
    startedAtRef.current = Date.now();
    setHolding(true);
    setStatusMessage(holdingLabel ?? label);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      pointerIdRef.current = null;
      confirmedRef.current = true;
      setHolding(false);
      setArmed(false);
      setStatusMessage("");
      onConfirm();
    }, HOLD_DURATION_MS);
  }, [disabled, holdingLabel, label, onConfirm]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      clearArmTimer();
    };
  }, [clearArmTimer]);

  useEffect(() => {
    if (disabled) {
      cancelHold(false);
      setArmed(false);
    }
  }, [disabled, cancelHold]);

  const handleDiscreteActivate = () => {
    if (disabled) return;
    if (armed) {
      clearArmTimer();
      setArmed(false);
      setStatusMessage("");
      onConfirm();
      return;
    }
    setArmed(true);
    setStatusMessage(resolvedTapHint);
    clearArmTimer();
    armTimerRef.current = window.setTimeout(() => {
      setArmed(false);
      setStatusMessage("");
    }, 6000);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (prefersReducedMotion || armed) return;
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    startHold();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId || !holding) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const outside =
      e.clientX < rect.left - POINTER_SLOP_PX ||
      e.clientX > rect.right + POINTER_SLOP_PX ||
      e.clientY < rect.top - POINTER_SLOP_PX ||
      e.clientY > rect.bottom + POINTER_SLOP_PX;
    if (outside) {
      cancelHold(false);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
    if (!confirmedRef.current) {
      const elapsed = Date.now() - startedAtRef.current;
      if (elapsed < 450) {
        skipNextClickRef.current = true;
        cancelHold(true);
      } else {
        cancelHold(false);
      }
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (skipNextClickRef.current) {
      skipNextClickRef.current = false;
      return;
    }
    // Support assistive-tech synthetic clicks, reduced-motion, and armed 2nd click
    if (prefersReducedMotion || armed || e.detail === 0) {
      handleDiscreteActivate();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (prefersReducedMotion || armed) {
        if (!e.repeat) handleDiscreteActivate();
        return;
      }
      if (!e.repeat) {
        startHold();
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!prefersReducedMotion && !confirmedRef.current && holding) {
        const elapsed = Date.now() - startedAtRef.current;
        cancelHold(elapsed < 450);
      }
    }
  };

  const activeText = holdingLabel ?? label;
  const visibleLabel = armed ? resolvedClickAgain : label;

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        data-holding={holding ? "true" : "false"}
        data-autofocus={autoFocus ? "" : undefined}
        aria-label={visibleLabel}
        aria-describedby={hintId}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={() => cancelHold(false)}
        onBlur={() => cancelHold(false)}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        className={cn(
          "hold-btn inline-flex min-h-11 md:min-h-10 items-center justify-center gap-1.5 rounded-[0.65rem] border px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-52 disabled:cursor-not-allowed",
          className
        )}
        style={
          armed
            ? {
                backgroundColor: "var(--danger-solid)",
                borderColor: "var(--danger-solid)",
                color: "#ffffff",
              }
            : {
                backgroundColor: "var(--danger-soft)",
                borderColor: "var(--danger)",
                color: "var(--danger)",
              }
        }
      >
        <span className="relative z-10 whitespace-nowrap">{visibleLabel}</span>
        {!armed && (
          <span aria-hidden="true" className="hold-btn-fill whitespace-nowrap">
            {activeText}
          </span>
        )}
      </button>
      <span
        id={hintId}
        role="status"
        aria-live="polite"
        className={cn(
          "text-[11px] font-medium",
          statusMessage ? "text-[var(--danger)]" : "sr-only"
        )}
      >
        {statusMessage || resolvedTapHint}
      </span>
    </div>
  );
}
