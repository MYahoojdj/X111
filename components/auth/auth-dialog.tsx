"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title: string;
}

export function AuthDialog({ open, onClose, children, title }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function requestClose() {
    if (!panelRef.current?.querySelector("[data-auth-loading]")) onClose();
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (dialogRef.current) dialogRef.current.scrollTop = 0;
    panelRef.current?.focus({ preventScroll: true });
  }, [open, title]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
      className="fixed inset-0 m-auto h-[100dvh] max-h-none w-full max-w-[var(--app-frame-width,486px)] overflow-y-auto overscroll-contain bg-black/70 p-0 text-white [scrollbar-width:thin] backdrop:bg-transparent backdrop-blur-[5px]"
    >
      <div
        className="grid min-h-full content-center justify-items-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] min-[360px]:px-4"
        onClick={(event) => {
          if (event.target === event.currentTarget) requestClose();
        }}
      >
        <div ref={panelRef} tabIndex={-1} className="group w-full min-w-0 max-w-[28rem] outline-none">
          {children}
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            className="mx-auto mt-4 grid size-10 place-items-center rounded-full border-2 border-white text-white transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 [.group:has([data-auth-loading])_&]:invisible"
          >
            <X size={21} strokeWidth={2.3} aria-hidden />
          </button>
        </div>
      </div>
    </dialog>
  );
}
