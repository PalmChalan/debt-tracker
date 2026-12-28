"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { MoreHorizontal } from "lucide-react";
import { EASE_OUT } from "@/components/MotionPrimitives";

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  tone?: "default" | "danger";
  dividerBefore?: boolean;
  onSelect: () => void;
}

export function ActionMenu({
  label,
  items,
}: {
  label: string;
  items: ActionMenuItem[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 196;
    const estimatedHeight = items.length * 42 + 24;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const left = Math.max(
      12,
      Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth)
    );
    const top = openUp ? rect.top - 8 : rect.bottom + 8;
    setPos({ top, left, openUp });
  }, [items.length]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const raf = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      );
      firstItem?.focus();
    });

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (!menuRef.current) return;
      const menuItems = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not([disabled])'
        )
      );
      if (menuItems.length === 0) return;
      const currentIdx = menuItems.indexOf(
        document.activeElement as HTMLButtonElement
      );
      if (e.key === "ArrowDown") {
        e.preventDefault();
        menuItems[(currentIdx + 1) % menuItems.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        menuItems[(currentIdx - 1 + menuItems.length) % menuItems.length]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        menuItems[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        menuItems[menuItems.length - 1]?.focus();
      } else if (e.key === "Tab") {
        setOpen(false);
      }
    };

    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, updatePosition]);

  const popover =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                id={menuId}
                ref={menuRef}
                role="menu"
                aria-label={label}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.95 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, scale: 1 }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0, transition: { duration: 0.12 } }
                    : {
                        opacity: 0,
                        scale: 0.96,
                        transition: { duration: 0.14, ease: EASE_OUT },
                      }
                }
                transition={{ duration: 0.19, ease: EASE_OUT }}
                className="fixed z-[60] w-49 rounded-xl border p-1.5"
                style={{
                  top: pos.openUp ? undefined : `${pos.top}px`,
                  bottom: pos.openUp
                    ? `${window.innerHeight - pos.top}px`
                    : undefined,
                  left: `${pos.left}px`,
                  transformOrigin: pos.openUp ? "bottom right" : "top right",
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-strong)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {items.map((item) => (
                  <div key={item.id}>
                    {item.dividerBefore && (
                      <div
                        className="my-1 border-t"
                        style={{ borderColor: "var(--border-hairline)" }}
                      />
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpen(false);
                        item.onSelect();
                      }}
                      className="pressable flex min-h-10 md:min-h-9 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--bg-subtle)] focus:bg-[var(--bg-subtle)] focus:outline-none cursor-pointer"
                      style={
                        item.tone === "danger"
                          ? { color: "var(--danger)" }
                          : undefined
                      }
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!open) updatePosition();
          setOpen((v) => !v);
        }}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="btn-secondary !min-h-11 !min-w-11 md:!min-h-9 md:!min-w-9 !px-2.5 !py-1.5"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {popover}
    </div>
  );
}
