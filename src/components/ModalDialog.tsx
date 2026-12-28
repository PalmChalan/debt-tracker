"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from "motion/react";
import { X } from "lucide-react";
import { HoldConfirmButton } from "@/components/HoldConfirmButton";
import { EASE_DRAWER, EASE_OUT } from "@/components/MotionPrimitives";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
  const prefersReducedMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const lastDragRef = useRef({ t: 0, velocity: 0 });
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [clientReady, setClientReady] = useState(false);

  const dragControls = useDragControls();
  const sheetY = useMotionValue(0);
  const dragScrimOpacity = useTransform(sheetY, [0, 320], [1, 0]);

  useEffect(() => {
    setClientReady(true);
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (open) {
      sheetY.set(0);
    } else {
      setConfirmingDiscard(false);
    }
  }, [open, sheetY]);

  useEffect(() => {
    if (confirmingDiscard) {
      window.requestAnimationFrame(() => {
        keepEditingBtnRef.current?.focus();
      });
    }
  }, [confirmingDiscard]);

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
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const raf = window.requestAnimationFrame(() => {
      const container = dialogRef.current;
      if (!container) return;
      const autoFocusEl =
        container.querySelector<HTMLElement>("[data-autofocus]");
      if (autoFocusEl) {
        autoFocusEl.focus();
        return;
      }
      const focusables =
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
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
  }, [open]);

  const handleSheetDragStart = () => {
    lastDragRef.current = { t: performance.now(), velocity: 0 };
  };

  const handleSheetDrag = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (!info.delta.y) return;
    const now = performance.now();
    const dt = Math.max(now - lastDragRef.current.t, 8);
    lastDragRef.current = {
      velocity: (info.delta.y / dt) * 1000,
      t: now,
    };
  };

  const handleSheetDragEnd = (
    e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const cancelled = e.type === "pointercancel";
    const rested = performance.now() - lastDragRef.current.t > 50;
    const velocity = cancelled || rested ? 0 : lastDragRef.current.velocity;
    const flickedBack = velocity < -200;
    const passedThreshold =
      !cancelled && !flickedBack && (info.offset.y > 110 || velocity > 480);

    if (passedThreshold) {
      if (isDirty && discardPrompt && !confirmingDiscard) {
        setConfirmingDiscard(true);
        animate(
          sheetY,
          0,
          prefersReducedMotion
            ? { duration: 0.14, ease: EASE_OUT }
            : { type: "spring", duration: 0.42, bounce: 0.18, velocity }
        );
      } else {
        setConfirmingDiscard(false);
        onClose();
      }
    } else {
      animate(
        sheetY,
        0,
        prefersReducedMotion
          ? { duration: 0.14, ease: EASE_OUT }
          : { type: "spring", duration: 0.44, bounce: 0.18, velocity }
      );
    }
  };

  if (!clientReady || typeof document === "undefined") return null;

  const useSheet = isMobile;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14, ease: EASE_OUT } }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className={
            useSheet
              ? "fixed inset-0 z-50 flex items-end justify-center p-0"
              : "fixed inset-0 z-50 flex items-center justify-center p-4"
          }
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
        >
          {/* Scrim linked 1:1 with mobile sheet drag progress */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[#040711]/75 backdrop-blur-sm"
            style={useSheet ? { opacity: dragScrimOpacity } : undefined}
          />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            drag={useSheet ? "y" : false}
            dragControls={useSheet ? dragControls : undefined}
            dragListener={false}
            dragConstraints={useSheet ? { top: 0 } : undefined}
            dragElastic={useSheet ? { top: 0.08, bottom: 0.4 } : undefined}
            dragMomentum={false}
            onDragStart={useSheet ? handleSheetDragStart : undefined}
            onDrag={useSheet ? handleSheetDrag : undefined}
            onDragEnd={useSheet ? handleSheetDragEnd : undefined}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : useSheet
                  ? { y: "100%" }
                  : { opacity: 0, scale: 0.97 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : useSheet
                  ? { y: 0 }
                  : { opacity: 1, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.14 } }
                : useSheet
                  ? {
                      y: "100%",
                      transition: { duration: 0.24, ease: EASE_DRAWER },
                    }
                  : {
                      opacity: 0,
                      scale: 0.97,
                      transition: { duration: 0.14, ease: EASE_OUT },
                    }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.16 }
                : useSheet
                  ? { duration: 0.36, ease: EASE_DRAWER }
                  : { duration: 0.18, ease: EASE_OUT }
            }
            className={
              useSheet
                ? `relative z-10 flex max-h-[92dvh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-t-2xl border-t border-x`
                : `relative z-10 flex max-h-[92vh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-2xl border`
            }
            style={{
              y: useSheet ? sheetY : undefined,
              transformOrigin: "center",
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            {/* Mobile Sheet Grabber + Header (drag handle region; inner scroll unaffected) */}
            <div
              onPointerDown={
                useSheet
                  ? (e) => {
                      dragControls.start(e);
                    }
                  : undefined
              }
              className={
                useSheet
                  ? "touch-none select-none border-b px-5 pt-2.5 pb-4"
                  : "border-b px-6 py-4"
              }
              style={{
                borderColor: "var(--border-hairline)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              {useSheet && (
                <div
                  aria-hidden="true"
                  className="mx-auto mb-3 h-1 w-10 rounded-full"
                  style={{ backgroundColor: "var(--border-strong)" }}
                />
              )}
              <div className="flex items-start justify-between gap-4">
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
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={requestClose}
                  aria-label={closeLabel}
                  className="pressable inline-flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {confirmingDiscard && discardPrompt && (
                <motion.div
                  key="discard-banner"
                  role="alert"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, height: 0 }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 1, height: "auto" }
                  }
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, height: 0 }
                  }
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="overflow-hidden border-b"
                  style={{
                    backgroundColor: "var(--warn-soft)",
                    borderColor: "var(--border-hairline)",
                    color: "var(--warn)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs sm:px-6">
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
                </motion.div>
              )}
            </AnimatePresence>

            <div
              className="flex-1 overflow-y-auto px-5 py-5 sm:px-6"
              style={{ backgroundColor: "var(--bg-surface)" }}
            >
              {children}
            </div>

            {footer && (
              <div
                className={
                  useSheet
                    ? "border-t px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
                    : "border-t px-6 py-4"
                }
                style={{
                  borderColor: "var(--border-hairline)",
                  backgroundColor: "var(--bg-elevated)",
                }}
              >
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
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
