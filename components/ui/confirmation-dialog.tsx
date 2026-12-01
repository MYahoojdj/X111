"use client";

import { useEffect, useId, useRef } from "react";

interface ConfirmationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  error?: string | null;
}

export function ConfirmationDialog({
  open, onClose, onConfirm, title, description, confirmLabel, cancelLabel = "Cancel", busy, error,
}: ConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const previous = document.activeElement;
    dialog.showModal();
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open]);

  function dismiss() {
    if (!busy) onClose();
  }

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
      className="x111-dialog-panel m-auto w-[calc(100%-2.5rem)] max-w-[324px] p-0 backdrop:bg-[#030812]/70 backdrop:backdrop-blur-[5px]"
    >
      <div className="px-4 pb-4 pt-3 text-center">
        <h2 id={titleId} className="text-base font-semibold text-white">{title}</h2>
        <p id={descriptionId} className="my-6 text-[13px] leading-5 text-slate-200">{description}</p>
        {error && <p role="alert" className="mb-3 text-xs text-rose-300">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={onConfirm} className="x111-dialog-action rounded-lg border border-[#367ff4] text-[#75aaff] hover:bg-blue-500/10">
            {confirmLabel}
          </button>
          <button ref={cancelRef} type="button" disabled={busy} onClick={dismiss} className="x111-primary x111-dialog-action">
            {cancelLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
