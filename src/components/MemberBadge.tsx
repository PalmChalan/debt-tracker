"use client";

import type { FamilyMemberRow } from "@/db/schema";
import { cn } from "@/lib/utils";

export const MEMBER_COLORS = [
  {
    key: "emerald",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    hex: "#10b981",
    pill: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    text: "text-emerald-700 dark:text-emerald-300",
  },
  {
    key: "amber",
    dot: "bg-amber-500 dark:bg-amber-400",
    hex: "#f59e0b",
    pill: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
    text: "text-amber-700 dark:text-amber-300",
  },
  {
    key: "sky",
    dot: "bg-sky-500 dark:bg-sky-400",
    hex: "#38bdf8",
    pill: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
    text: "text-sky-700 dark:text-sky-300",
  },
  {
    key: "violet",
    dot: "bg-indigo-500 dark:bg-indigo-400",
    hex: "#818cf8",
    pill: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    text: "text-indigo-700 dark:text-indigo-300",
  },
  {
    key: "rose",
    dot: "bg-rose-500 dark:bg-rose-400",
    hex: "#fb7185",
    pill: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
    text: "text-rose-700 dark:text-rose-300",
  },
  {
    key: "stone",
    dot: "bg-slate-400 dark:bg-slate-400",
    hex: "#94a3b8",
    pill: "bg-slate-500/12 text-slate-600 dark:text-slate-300 border-slate-500/25",
    text: "text-slate-600 dark:text-slate-300",
  },
] as const;

export function getMemberColorClasses(color?: string | null) {
  return (
    MEMBER_COLORS.find((c) => c.key === color) ??
    MEMBER_COLORS[MEMBER_COLORS.length - 1]
  );
}

/**
 * Tactile member pill badge (or quiet inline variant when variant="inline").
 */
export function MemberBadge({
  member,
  fallbackLabel = "Unassigned",
  variant = "pill",
  className,
}: {
  member?: FamilyMemberRow | null;
  fallbackLabel?: string;
  variant?: "pill" | "inline";
  className?: string;
}) {
  const palette = getMemberColorClasses(member?.color);

  if (variant === "inline") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 text-xs font-medium",
          member ? palette.text : "text-[var(--text-muted)]",
          className
        )}
      >
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", palette.dot)}
          aria-hidden="true"
        />
        <span className="max-w-[140px] truncate">
          {member?.name ?? fallbackLabel}
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-5",
        member
          ? palette.pill
          : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)]",
        className
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", palette.dot)}
        aria-hidden="true"
      />
      <span>{member?.name ?? fallbackLabel}</span>
    </span>
  );
}
