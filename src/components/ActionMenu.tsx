"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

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
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const estimatedHeight = items.length * 42 + 20;
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUp(spaceBelow < estimatedHeight && rect.top > estimatedHeight);
    }

    const raf = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      );
      firstItem?.focus();
    });

    const handlePointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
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

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, items.length]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className="btn-secondary !min-h-10 !min-w-10 md:!min-h-9 md:!min-w-9 !px-2.5 !py-1.5"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      <div
        id={menuId}
        ref={menuRef}
        role="menu"
        aria-label={label}
        aria-hidden={!open}
        data-state={open ? "open" : "closed"}
        className={`popover-menu absolute right-0 z-40 w-48 rounded-xl border p-1.5 ${
          openUp ? "bottom-full mb-2" : "top-full mt-2"
        }`}
        style={{
          transformOrigin: openUp ? "bottom right" : "top right",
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
              tabIndex={open ? 0 : -1}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="pressable flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[var(--bg-subtle)] focus:bg-[var(--bg-subtle)] focus:outline-none cursor-pointer"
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
      </div>
    </div>
  );
}
