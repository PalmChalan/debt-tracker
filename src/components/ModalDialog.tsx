"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { HoldConfirmButton } from "@/components/HoldConfirmButton";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const EXIT_DURATION_MS = 210;

export interface DiscardPromptCopy {
  title: string;
  body: string;
  discardLabel: string;
  keepLabel: string;
}

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: React.ReactNode;
  maxWidthClass?: string;
  closeLabel?: string;
  isDirty?: boolean;
  discardPrompt?: DiscardPromptCopy;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-xl",
  closeLabel = "Close",
  isDirty = false,
  discardPrompt,
  footer,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (confirmingDiscard) {
      window.requestAnimationFrame(() => {
        keepEditingBtnRef.current?.focus();
      });
    }
  }, [confirmingDiscard]);

  useEffect(() => {
    if (open) {
      setMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    } else {
      setVisible(false);
      setConfirmingDiscard(false);
      const timer = window.setTimeout(() => {
        setMounted(false);
      }, EXIT_DURATION_MS);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const requestClose = useCallback(() => {
    if (isDirty && discardPrompt && !confirmingDiscard) {
      setConfirmingDiscard(true);
      return;
    }
    setConfirmingDiscard(false);
    onClose();
  }, [isDirty, discardPrompt, confirmingDiscard, onClose]);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open || !mounted) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const raf = window.requestAnimationFrame(() => {
      const container = dialogRef.current;
      if (!container) return;
      const autoFocusEl = container.querySelector<HTMLElement>("[data-autofocus]");
      if (autoFocusEl) {
        autoFocusEl.focus();
        return;
      }
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestCloseRef.current();
        return;
      }
      if (e.key === "Tab") {
        const container = dialogRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !container.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (
            document.activeElement === last ||
            !container.contains(document.activeElement)
          ) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, mounted]);

  if (!mounted || typeof document === "undefined") return null;

  const state = visible ? "open" : "closed";

  return createPortal(
    <div
      data-state={state}
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#040711]/75 p-3 sm:p-4 backdrop-blur-sm"
      style={{ pointerEvents: open ? "auto" : "none" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && open) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-state={state}
        className={`modal-panel flex max-h-[92vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-2xl border`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6"
          style={{
            borderColor: "var(--border-hairline)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-lg sm:text-xl font-bold tracking-tight"
            >
              {title}
            </h2>
            {subtitle && (
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {subtitle}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={closeLabel}
            className="pressable inline-flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {confirmingDiscard && discardPrompt && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-xs sm:px-6"
            style={{
              backgroundColor: "var(--warn-soft)",
              borderColor: "var(--border-hairline)",
              color: "var(--warn)",
            }}
          >
            <div className="min-w-0">
              <div className="font-semibold">{discardPrompt.title}</div>
              <div className="mt-0.5 text-[var(--text-secondary)]">
                {discardPrompt.body}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                ref={keepEditingBtnRef}
                type="button"
                onClick={() => setConfirmingDiscard(false)}
                className="btn-secondary !min-h-10 md:!min-h-8 !py-1.5 !text-xs"
              >
                {discardPrompt.keepLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onClose();
                }}
                className="btn-danger !min-h-10 md:!min-h-8 !py-1.5 !text-xs"
              >
                {discardPrompt.discardLabel}
              </button>
            </div>
          </div>
        )}

        <div
          className="flex-1 overflow-y-auto px-5 py-5 sm:px-6"
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          {children}
        </div>

        {footer && (
          <div
            className="border-t px-5 py-4 sm:px-6"
            style={{
              borderColor: "var(--border-hairline)",
              backgroundColor: "var(--bg-elevated)",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  pending = false,
  holdToConfirm = false,
  holdingLabel,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  tone?: "danger" | "default";
  pending?: boolean;
  holdToConfirm?: boolean;
  holdingLabel?: string;
}) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="max-w-md"
      closeLabel={
        typeof document !== "undefined" && document.documentElement.lang === "th"
          ? "ปิด"
          : "Close"
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            data-autofocus={tone === "danger" ? "" : undefined}
          >
            {cancelLabel}
          </button>
          {holdToConfirm && tone === "danger" ? (
            <HoldConfirmButton
              label={confirmLabel}
              holdingLabel={holdingLabel}
              disabled={pending}
              onConfirm={onConfirm}
            />
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={onConfirm}
              className={tone === "danger" ? "btn-danger" : "btn-primary"}
              data-autofocus={tone !== "danger" ? "" : undefined}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      }
    >
      <div className="text-sm leading-relaxed text-[var(--text-secondary)]">
        {body}
      </div>
    </ModalDialog>
  );
}
