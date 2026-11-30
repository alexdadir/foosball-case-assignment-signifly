"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

type ToastInput = {
  message: ReactNode;
  tone?: "default" | "error";
  /** ms before auto-dismiss; a progress bar shows the remaining time. */
  duration?: number;
  action?: { label: string; onClick: () => void };
};
type Toast = ToastInput & { id: number };

const ToastContext = createContext<{ show: (toast: ToastInput) => number; dismiss: (id: number) => void } | null>(
  null,
);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.filter((t) => t.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const show = useCallback(
    (input: ToastInput) => {
      const id = nextId.current++;
      const toast = { duration: 5000, tone: "default" as const, ...input, id };
      setToasts((all) => [...all.slice(-2), toast]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), toast.duration),
      );
      return id;
    },
    [dismiss],
  );

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        data-toast-region=""
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:items-end md:p-8",
          // An open sheet owns the bottom of a phone and the right of a larger screen, where
          // its Save button lives. Toasts step aside: to the top, or to the left.
          "max-md:sheet-open:top-0 max-md:sheet-open:bottom-auto max-md:sheet-open:flex-col-reverse max-md:sheet-open:pt-[max(0.75rem,env(safe-area-inset-top))] max-md:sheet-open:pb-0",
          "md:sheet-open:items-start",
        )}
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, transition: { duration: 0.2 } }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              role={toast.tone === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-xs",
                toast.tone === "error"
                  ? "bg-red text-white"
                  : "bg-black text-white dark:border dark:border-line dark:bg-dark-1",
              )}
            >
              <div className="flex items-center gap-4 px-5 py-4">
                <div className="t-regular min-w-0 flex-1">{toast.message}</div>
                {toast.action ? (
                  <button
                    type="button"
                    className="hover-line t-regular shrink-0 text-signal-green"
                    onClick={() => {
                      toast.action!.onClick();
                      dismiss(toast.id);
                    }}
                  >
                    {toast.action.label}
                  </button>
                ) : null}
              </div>
              <span
                className="absolute bottom-0 left-0 h-0.5 w-full origin-left bg-white/40"
                style={{ animation: `toast-progress ${toast.duration}ms linear forwards` }}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <style>{`@keyframes toast-progress { from { transform: scaleX(1) } to { transform: scaleX(0) } }`}</style>
    </ToastContext.Provider>
  );
}
