"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const HOLD_DURATION_MS = 1200;
const POINTER_SLOP_PX = 14;

interface HoldConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  autoFocus?: boolean;
}

/**
 * Deliberate Hold-to-Confirm destructive button.
 * - Timer-driven (never transitionend) so double-holding cannot fire early.
 * - Cancels on pointer slide-off (touch-safe via pointermove bounds check).
 * - Supports keyboard Space / Enter hold.
 */
export function HoldConfirmButton({
  label,
  holdingLabel,
  onConfirm,
  disabled = false,
  className,
  autoFocus = false,
}: HoldConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const confirmedRef = useRef(false);

  const cancelHold = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pointerIdRef.current = null;
    setHolding(false);
  }, []);

  const startHold = useCallback(() => {
    if (disabled || timerRef.current !== null) return;
    confirmedRef.current = false;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      pointerIdRef.current = null;
      confirmedRef.current = true;
      setHolding(false);
      onConfirm();
    }, HOLD_DURATION_MS);
  }, [disabled, onConfirm]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (disabled) cancelHold();
  }, [disabled, cancelHold]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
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
      cancelHold();
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
    cancelHold();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) {
        startHold();
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!confirmedRef.current) {
        cancelHold();
      }
    }
  };

  const activeText = holdingLabel ?? label;

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={disabled}
      data-holding={holding ? "true" : "false"}
      data-autofocus={autoFocus ? "" : undefined}
      aria-label={label}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onBlur={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      className={cn(
        "hold-btn inline-flex min-h-10 md:min-h-10 items-center justify-center gap-1.5 rounded-[0.65rem] border px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-52 disabled:cursor-not-allowed",
        className
      )}
      style={{
        backgroundColor: "var(--danger-soft)",
        borderColor: "var(--danger)",
        color: "var(--danger)",
      }}
    >
      <span className="relative z-10 whitespace-nowrap">{label}</span>
      <span aria-hidden="true" className="hold-btn-fill whitespace-nowrap">
        {activeText}
      </span>
    </button>
  );
}
