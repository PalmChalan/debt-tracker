"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

export interface CurrencyInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: string;
  onValueChange: (cleaned: string) => void;
}

/**
 * Comma-tolerant decimal currency input (`type="text" inputMode="decimal"`).
 * - Cleanly accepts pastes from Thai banking apps / Excel like "฿15,000.50" or "25,000".
 * - Prevents accidental scroll-wheel value changes and `e`/`+`/`-` typos.
 */
export const CurrencyInput = forwardRef<HTMLInputElement, CurrencyInputProps>(
  function CurrencyInput(
    { value, onValueChange, className, onPaste, ...rest },
    ref
  ) {
    const sanitize = (raw: string): string => {
      // Strip currency symbols, spaces, and commas; allow digits and at most one decimal point
      const stripped = raw.replace(/[^0-9.]/g, "");
      const parts = stripped.split(".");
      if (parts.length <= 1) return stripped;
      return `${parts[0]}.${parts.slice(1).join("")}`;
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onValueChange(sanitize(e.target.value))}
        onPaste={(e) => {
          onPaste?.(e);
          if (e.defaultPrevented) return;
          const pasted = e.clipboardData?.getData("text");
          if (pasted !== undefined) {
            e.preventDefault();
            onValueChange(sanitize(pasted));
          }
        }}
        className={cn("input-field tabular-nums", className)}
        {...rest}
      />
    );
  }
);
