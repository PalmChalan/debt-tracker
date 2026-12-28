"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  id?: string;
  ariaControls?: string;
  activeTextColor?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  role?: "tablist" | "group";
  ariaLabel: string;
  disabled?: boolean;
  size?: "sm" | "md";
  fullWidth?: boolean;
  className?: string;
}

/**
 * Synced clip-path segmented control / tablist.
 * Renders the base interactive buttons and a clipped active-state duplicate layer
 * so background pill and text color transition in exact sync (250ms --ease-in-out).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  role = "group",
  ariaLabel,
  disabled = false,
  size = "md",
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [clipPath, setClipPath] = useState<string>("inset(0 100% 0 0 round 0.5rem)");
  const [measured, setMeasured] = useState(false);

  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  const measure = useCallback(() => {
    const container = containerRef.current;
    const activeBtn = btnRefs.current[activeIndex];
    if (!container || !activeBtn) return;

    const totalWidth = container.clientWidth;
    if (totalWidth <= 0) return;

    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    const right = Math.max(0, totalWidth - (left + width));

    const leftPct = (left / totalWidth) * 100;
    const rightPct = (right / totalWidth) * 100;
    setClipPath(
      `inset(4px ${rightPct.toFixed(3)}% 4px ${leftPct.toFixed(3)}% round 0.5rem)`
    );
    setMeasured(true);
  }, [activeIndex]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    btnRefs.current.forEach((btn) => {
      if (btn) ro.observe(btn);
    });
    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [measure, options, value]);

  const isTablist = role === "tablist";

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isTablist) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (activeIndex + 1) % options.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (activeIndex - 1 + options.length) % options.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = options.length - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      const nextOpt = options[nextIdx];
      onChange(nextOpt.value);
      btnRefs.current[nextIdx]?.focus();
    }
  };

  const buttonHeight =
    size === "sm"
      ? "min-h-11 md:min-h-8 px-2.5 py-1 text-xs"
      : "min-h-11 md:min-h-9 px-3.5 py-1.5 text-sm";

  const gridStyle = fullWidth
    ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }
    : undefined;

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative rounded-xl border p-1",
        fullWidth ? "grid w-full gap-1" : "inline-flex items-center gap-1",
        className
      )}
      style={{
        backgroundColor: "var(--bg-subtle)",
        borderColor: "var(--border-hairline)",
        ...gridStyle,
      }}
    >
      {/* Interactive base layer (inactive styling) */}
      {options.map((opt, idx) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            id={opt.id}
            type="button"
            disabled={disabled}
            role={isTablist ? "tab" : undefined}
            aria-selected={isTablist ? isActive : undefined}
            aria-pressed={!isTablist ? isActive : undefined}
            aria-controls={isTablist ? opt.ariaControls : undefined}
            tabIndex={isTablist ? (isActive ? 0 : -1) : undefined}
            onClick={() => onChange(opt.value)}
            className={cn(
              "pressable relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60",
              buttonHeight
            )}
            style={{
              color:
                isActive && !measured
                  ? opt.activeTextColor ?? "var(--text-primary)"
                  : "var(--text-secondary)",
              backgroundColor:
                isActive && !measured ? "var(--bg-surface)" : "transparent",
            }}
          >
            {opt.label}
          </button>
        );
      })}

      {/* Clipped active-state duplicate layer — transitions background + text in exact sync */}
      <div
        aria-hidden="true"
        className={cn(
          "segmented-active-layer absolute inset-0 z-20 p-1",
          fullWidth ? "grid w-full gap-1" : "flex items-center gap-1"
        )}
        style={{
          clipPath,
          opacity: measured ? 1 : 0,
          ...gridStyle,
        }}
      >
        {options.map((opt) => (
          <div
            key={opt.value}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold whitespace-nowrap",
              buttonHeight
            )}
            style={{
              backgroundColor: "var(--bg-surface)",
              color: opt.activeTextColor ?? "var(--text-primary)",
              boxShadow: "0 1px 3px rgba(0, 0, 0, 0.2)",
            }}
          >
            {opt.label}
          </div>
        ))}
      </div>
    </div>
  );
}
