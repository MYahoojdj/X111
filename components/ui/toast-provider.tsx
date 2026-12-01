"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle, XCircle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface ToastOptions {
  /** A quieter second line under the message. */
  description?: string;
  /** How long it stays up, in ms. */
  duration?: number;
}

interface Toast {
  id: string;
  message: string;
  type: ToastType;
  description?: string;
}

interface ToastContextValue {
  toast: (message: string, type?: ToastType, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

const ICONS = {
  success: CheckCircle,
  error:   XCircle,
  info:    Info,
} as const;

const STYLES = {
  success: { border: "border-bp-win/35",    badge: "bg-bp-win/15 text-bp-win",       glow: "shadow-[0_0_28px_rgba(94,234,212,0.22)]" },
  error:   { border: "border-bp-lose/35",   badge: "bg-bp-lose/15 text-bp-lose",     glow: "shadow-[0_0_28px_rgba(255,93,115,0.22)]" },
  info:    { border: "border-bp-accent/40", badge: "bg-bp-accent/20 text-bp-accent", glow: "shadow-[0_0_28px_rgba(43,140,255,0.3)]" },
} as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, type: ToastType = "info", options: ToastOptions = {}) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type, description: options.description }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, options.duration ?? 3500);
  }, []);

  const dismiss = (id: string) =>
    setToasts((prev) => prev.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}

      {toasts.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] mx-auto flex w-full max-w-[460px] flex-col items-center gap-2 px-4">
          {toasts.map((t) => {
            const Icon = ICONS[t.type];
            const s = STYLES[t.type];
            return (
              <div
                key={t.id}
                role="status"
                className={`pointer-events-auto flex w-full items-center gap-3 rounded-full border ${s.border} ${s.glow} py-2 pl-2 pr-3 backdrop-blur-xl animate-in slide-in-from-top-4 fade-in duration-300`}
                style={{ background: "rgba(10,21,48,0.92)" }}
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.badge}`}>
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-tight text-bp-text">{t.message}</p>
                  {t.description && (
                    <p className="mt-0.5 text-[11px] leading-tight text-white/45">{t.description}</p>
                  )}
                </div>
                <button
                  onClick={() => dismiss(t.id)}
                  className="grid h-7 w-7 place-items-center rounded-full bg-white/[0.06] text-white/40 transition-colors hover:bg-white/[0.12] hover:text-white/80"
                  aria-label="Dismiss"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}
