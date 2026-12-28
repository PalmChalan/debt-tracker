"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastItem {
  id: string;
  message: string;
  detail?: string;
  tone?: "success" | "info" | "error";
  action?: {
    label: string;
    onClick: () => void | Promise<void>;
  };
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<
    Map<string, { timer: number; remaining: number; startedAt: number }>
  >(new Map());

  const dismiss = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (entry) {
      window.clearTimeout(entry.timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const startTimer = useCallback(
    (id: string, duration: number) => {
      const timer = window.setTimeout(() => {
        dismiss(id);
      }, duration);
      timersRef.current.set(id, {
        timer,
        remaining: duration,
        startedAt: Date.now(),
      });
    },
    [dismiss]
  );

  const pauseTimer = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (!entry) return;
    window.clearTimeout(entry.timer);
    const elapsed = Date.now() - entry.startedAt;
    entry.remaining = Math.max(1500, entry.remaining - elapsed);
  }, []);

  const resumeTimer = useCallback(
    (id: string) => {
      const entry = timersRef.current.get(id);
      if (!entry) return;
      startTimer(id, entry.remaining);
    },
    [startTimer]
  );

  const showToast = useCallback(
    (input: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { ...input, id }]);
      const duration = input.action ? 8000 : 5000;
      startTimer(id, duration);
    },
    [startTimer]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((entry) => window.clearTimeout(entry.timer));
      timers.clear();
    };
  }, []);

  const dismissLabel =
    typeof document !== "undefined" && document.documentElement.lang === "th"
      ? "ปิดการแจ้งเตือน"
      : "Dismiss notification";

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 md:bottom-6 md:right-6"
      >
        {toasts.map((toast) => {
          const isError = toast.tone === "error";
          const isInfo = toast.tone === "info";
          return (
            <div
              key={toast.id}
              role={isError ? "alert" : "status"}
              onMouseEnter={() => pauseTimer(toast.id)}
              onMouseLeave={() => resumeTimer(toast.id)}
              onFocus={() => pauseTimer(toast.id)}
              onBlur={() => resumeTimer(toast.id)}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: isError
                  ? "var(--danger)"
                  : isInfo
                    ? "var(--border-strong)"
                    : "var(--mint)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {isError ? (
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: "var(--danger)" }}
                  aria-hidden="true"
                />
              ) : isInfo ? (
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: "var(--mint)" }}
                  aria-hidden="true"
                />
              )}

              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold leading-snug">
                  {toast.message}
                </div>
                {toast.detail && (
                  <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {toast.detail}
                  </div>
                )}
                {toast.action && (
                  <button
                    type="button"
                    onClick={async () => {
                      await toast.action?.onClick();
                      dismiss(toast.id);
                    }}
                    className="mt-1.5 text-xs font-semibold underline underline-offset-2 cursor-pointer"
                    style={{ color: "var(--accent-text)" }}
                  >
                    {toast.action.label}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label={dismissLabel}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
