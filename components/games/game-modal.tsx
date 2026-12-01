"use client";

import { X } from "lucide-react";
import React, { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface GameModalProps {
  open: boolean;
  onClose: () => void;
  variant: "reminder" | "info";
  title?: string;
  children: React.ReactNode;
}

/**
 * Renders as `absolute inset-0` so it must be placed inside a positioned
 * ancestor (the scaled <main> on mobile, or a relative <main> on desktop).
 * Both layouts in GamesWrapper satisfy this requirement.
 */
export function GameModal({ open, onClose, variant, title, children }: GameModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog || [...document.querySelectorAll('[aria-modal="true"]:not([aria-hidden="true"]):not([inert])')].at(-1) !== dialog) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeRef.current(); }
      if (event.key === "Tab") {
        const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary,[tabindex="0"]')].filter((item) => item.getClientRects().length > 0);
        const first = focusable[0], last = focusable.at(-1);
        if (!first) { event.preventDefault(); dialog.focus(); }
        else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    const frame = requestAnimationFrame(() => dialogRef.current?.focus());
    return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", onKey, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [open]);

  if (!open) return null;

  const reminder = variant === "reminder";

  return (
    <div
      className="x111-dialog-backdrop absolute inset-0 z-[100] flex items-center justify-center p-3"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role={reminder ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-label={title ?? "Game information"}
        className={cn(
          "x111-dialog-panel flex max-h-full w-full flex-col overflow-hidden outline-none",
          reminder ? "max-w-[380px]" : "max-w-[660px]",
        )}
      >
        <header className="x111-dialog-header">
          <h3 className="min-w-0 text-base font-semibold text-white">{title ?? "Game information"}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="x111-dialog-close">
            <X size={17} aria-hidden />
          </button>
        </header>
        <div className={cn("min-h-0 overflow-y-auto overscroll-contain", reminder && "p-4")}>
          {children}
        </div>
      </div>
    </div>
  );
}
