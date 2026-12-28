"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type PanInfo,
} from "motion/react";
import { AlertTriangle, CheckCircle2, Info, Sparkles, X } from "lucide-react";
import { CelebrationBurst } from "@/components/CelebrationBurst";
import { EASE_OUT, SPRING_LIST } from "@/components/MotionPrimitives";

export interface ToastItem {
  id: string;
  message: string;
  detail?: string;
  tone?: "success" | "info" | "error";
  /** Fires the restrained Freedom Mint payoff celebration burst */
  celebrate?: boolean;
  action?: {
    label: string;
    onClick: () => void | Promise<void>;
  };
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, "id">) => void;
  triggerCelebration: () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  triggerCelebration: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

function SwipeableToastCard({
  toast,
  onDismiss,
  onPause,
  onResume,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const y = useMotionValue(0);
  const lastDragRef = useRef({ t: 0, velocity: 0 });
  const isError = toast.tone === "error";
  const isInfo = toast.tone === "info";

  const handleDragStart = () => {
    onPause(toast.id);
    lastDragRef.current = { t: performance.now(), velocity: 0 };
  };

  const handleDrag = (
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

  const handleDragEnd = (
    e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const cancelled = e.type === "pointercancel";
    const rested = performance.now() - lastDragRef.current.t > 50;
    const velocity = cancelled || rested ? 0 : lastDragRef.current.velocity;
    const flickedBack = velocity < -180;
    const shouldDismiss =
      !cancelled && !flickedBack && (info.offset.y > 42 || velocity > 380);

    if (shouldDismiss) {
      onDismiss(toast.id);
    } else {
      animate(
        y,
        0,
        prefersReducedMotion
          ? { duration: 0.14, ease: EASE_OUT }
          : { type: "spring", duration: 0.42, bounce: 0.2, velocity }
      );
      onResume(toast.id);
    }
  };

  return (
    <motion.div
      layout="position"
      role={isError ? "alert" : "status"}
      drag="y"
      dragConstraints={{ top: 0 }}
      dragElastic={{ top: 0.12, bottom: 0.55 }}
      dragMomentum={false}
      onDragStart={handleDragStart}
      onDrag={handleDrag}
      onDragEnd={handleDragEnd}
      onMouseEnter={() => onPause(toast.id)}
      onMouseLeave={() => onResume(toast.id)}
      onFocus={() => onPause(toast.id)}
      onBlur={() => onResume(toast.id)}
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 24, scale: 0.97 }
      }
      animate={
        prefersReducedMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1 }
      }
      exit={
        prefersReducedMotion
          ? { opacity: 0, transition: { duration: 0.14 } }
          : {
              opacity: 0,
              y: 22,
              scale: 0.97,
              transition: { duration: 0.19, ease: EASE_OUT },
            }
      }
      transition={{
        opacity: { duration: 0.24, ease: EASE_OUT },
        y: { duration: 0.26, ease: EASE_OUT },
        scale: { duration: 0.24, ease: EASE_OUT },
        layout: prefersReducedMotion ? { duration: 0 } : SPRING_LIST,
      }}
      className="toast-card pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3.5 touch-pan-x select-none"
      style={{
        y,
        backgroundColor: "var(--bg-elevated)",
        borderColor: isError
          ? "var(--danger)"
          : isInfo
            ? "var(--border-strong)"
            : "var(--mint)",
        boxShadow: toast.celebrate
          ? "0 0 0 1px var(--mint), 0 16px 40px -10px rgba(13, 148, 104, 0.28)"
          : "var(--shadow-popover)",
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
      ) : toast.celebrate ? (
        <Sparkles
          className="mt-0.5 h-4 w-4 shrink-0"
          style={{ color: "var(--mint)" }}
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
            onPointerDown={(e) => e.stopPropagation()}
            onClick={async () => {
              await toast.action?.onClick();
              onDismiss(toast.id);
            }}
            className="pressable mt-1.5 text-xs font-semibold underline underline-offset-2 cursor-pointer"
            style={{ color: "var(--accent-text)" }}
          >
            {toast.action.label}
          </button>
        )}
      </div>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="pressable inline-flex h-11 w-11 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [burstKey, setBurstKey] = useState(0);
  const burstClearRef = useRef<number | null>(null);
  const timersRef = useRef<
    Map<
      string,
      {
        timer: number | null;
        remaining: number;
        startedAt: number;
        paused: boolean;
      }
    >
  >(new Map());

  const triggerCelebration = useCallback(() => {
    setBurstKey((k) => k + 1);
    if (burstClearRef.current !== null) {
      window.clearTimeout(burstClearRef.current);
    }
    burstClearRef.current = window.setTimeout(() => {
      setBurstKey(0);
      burstClearRef.current = null;
    }, 900);
  }, []);

  const dismiss = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (entry?.timer !== null && entry?.timer !== undefined) {
      window.clearTimeout(entry.timer);
    }
    timersRef.current.delete(id);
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
        paused: false,
      });
    },
    [dismiss]
  );

  const pauseTimer = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (!entry || entry.paused) return;
    if (entry.timer !== null) {
      window.clearTimeout(entry.timer);
      entry.timer = null;
    }
    const elapsed = Date.now() - entry.startedAt;
    entry.remaining = Math.max(1500, entry.remaining - elapsed);
    entry.paused = true;
  }, []);

  const resumeTimer = useCallback(
    (id: string) => {
      const entry = timersRef.current.get(id);
      if (!entry || !entry.paused) return;
      startTimer(id, entry.remaining);
    },
    [startTimer]
  );

  // Sonner principle: pause all toast timers while browser tab is hidden
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        timersRef.current.forEach((_, id) => pauseTimer(id));
      } else {
        timersRef.current.forEach((_, id) => resumeTimer(id));
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [pauseTimer, resumeTimer]);

  const showToast = useCallback(
    (input: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { ...input, id }]);
      const duration = input.action ? 8000 : input.celebrate ? 6500 : 5000;
      startTimer(id, duration);
      if (input.celebrate) {
        triggerCelebration();
      }
    },
    [startTimer, triggerCelebration]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((entry) => {
        if (entry.timer !== null) window.clearTimeout(entry.timer);
      });
      timers.clear();
      if (burstClearRef.current !== null) {
        window.clearTimeout(burstClearRef.current);
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, triggerCelebration }}>
      {children}
      <CelebrationBurst burstKey={burstKey} />
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 lg:bottom-6 lg:right-6"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {toasts.map((toast) => (
            <SwipeableToastCard
              key={toast.id}
              toast={toast}
              onDismiss={dismiss}
              onPause={pauseTimer}
              onResume={resumeTimer}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
