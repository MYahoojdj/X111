"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Nex11Button } from "@/components/ui/nex11-button";

/**
 * The admin panel's dialog shell.
 *
 * Portaled to <body> because the triggers live inside table rows, and a banned
 * user's row is `opacity-60` — rendered in place, the dialog would be faded and
 * trapped in that row's stacking context, underneath the sticky header.
 */
export function Modal({
  title,
  children,
  onClose,
  size = "md",
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  size?: "md" | "lg";
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Pull keyboard focus into the dialog unless a field inside already took it
  // with autoFocus, so Tab and Enter act on the dialog rather than the table.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) dialog.focus();
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05030b]/86 p-4 backdrop-blur-xl"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[28px] border border-violet-300/[0.14] bg-[linear-gradient(155deg,rgba(22,16,40,0.98),rgba(8,7,15,0.99)_64%)] shadow-[0_32px_100px_rgba(0,0,0,0.82),0_0_48px_rgba(124,58,237,0.15),inset_0_1px_0_rgba(255,255,255,0.07)] outline-none ${
          size === "lg" ? "max-w-lg" : "max-w-md"
        }`}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-fuchsia-300/65 to-transparent" />
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.055] px-6 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <Nex11Button
            type="button"
            onClick={onClose}
            aria-label="Close"
            variant="secondary"
            size="icon"
          >
            <X className="h-4 w-4" />
          </Nex11Button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}
