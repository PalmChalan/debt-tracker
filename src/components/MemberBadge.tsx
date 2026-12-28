"use client";

import type { FamilyMemberRow } from "@/db/schema";
import { cn } from "@/lib/utils";

export const MEMBER_COLORS = [
  {
    key: "emerald",
    dot: "bg-teal-700 dark:bg-teal-400",
    text: "text-teal-800 dark:text-teal-300",
  },
  {
    key: "amber",
    dot: "bg-amber-700 dark:bg-amber-400",
    text: "text-amber-800 dark:text-amber-300",
  },
  {
    key: "sky",
    dot: "bg-sky-700 dark:bg-sky-400",
    text: "text-sky-800 dark:text-sky-300",
  },
  {
    key: "violet",
    dot: "bg-indigo-700 dark:bg-indigo-300",
    text: "text-indigo-800 dark:text-indigo-300",
  },
  {
    key: "rose",
    dot: "bg-rose-700 dark:bg-rose-400",
    text: "text-rose-800 dark:text-rose-300",
  },
  {
    key: "stone",
    dot: "bg-stone-500 dark:bg-stone-400",
    text: "text-stone-600 dark:text-stone-300",
  },
] as const;

export function getMemberColorClasses(color?: string | null) {
  return (
    MEMBER_COLORS.find((c) => c.key === color) ??
    MEMBER_COLORS[MEMBER_COLORS.length - 1]
  );
}

/**
 * Quiet editorial inline metadata indicator (dot + name) rather than noisy bordered pills.
 */
export function MemberBadge({
  member,
  fallbackLabel = "Unassigned",
  className,
}: {
  member?: FamilyMemberRow | null;
  fallbackLabel?: string;
  className?: string;
}) {
  const palette = getMemberColorClasses(member?.color);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        member ? palette.text : "text-[var(--text-muted)]",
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
