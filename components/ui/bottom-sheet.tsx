"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, X } from "lucide-react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  cashierBack?: { onClick: () => void; disabled?: boolean };
  title: string;
  cashierActions?: React.ReactNode;
  depositLayout?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function BottomSheet({ open, onClose, cashierBack, title, children, cashierActions, depositLayout = false, footer }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null), closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => panelRef.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      const panel = panelRef.current;
      if (!panel || [...document.querySelectorAll('[aria-modal="true"]:not([aria-hidden="true"]):not([inert])')].at(-1) !== panel) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeRef.current(); }
      if (event.key === "Tab") {
        const items = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')].filter((item) => item.getClientRects().length > 0);
        const first = items[0], last = items.at(-1);
        if (!first) { event.preventDefault(); panel.focus(); }
        else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", onKey, true); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [open]);

  const cashier = Boolean(cashierActions);

  return (
    <>
      <div
        aria-hidden="true"
        inert={!open}
        className={cn(
          "fixed inset-0 z-40 transition-opacity duration-300",
          cashier && depositLayout ? "bg-[#253247]" : "x111-dialog-backdrop",
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={open ? "true" : undefined}
        aria-label={title}
        aria-hidden={!open}
        inert={!open}
        tabIndex={-1}
        className={cn(
          "fixed z-50 mx-auto w-auto overflow-hidden",
          cashier ? "inset-x-0 inset-y-0 flex flex-col" : "inset-x-3 bottom-3 max-w-[calc(var(--app-frame-width,600px)-24px)]",
          cashier && (depositLayout ? "max-w-[440px] bg-[#131e2c] font-bp-ui shadow-xl" : "max-w-[var(--app-frame-width,600px)] bg-[#111923]"),
          !cashier && footer && "flex max-h-[calc(100dvh-1.5rem)] flex-col",
          !cashier && "x111-dialog-panel",
          "transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none",
          open ? "translate-y-0 opacity-100" : "translate-y-[110%] opacity-0 pointer-events-none"
        )}
      >
        {cashier ? (
          <header className={cn("grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-[#2c3b4d] px-2 pt-[env(safe-area-inset-top)]", depositLayout ? "bg-[#111b29]" : "bg-[#172231]")}>
            <button type="button" onClick={cashierBack?.onClick ?? onClose} disabled={cashierBack?.disabled}
              aria-label={cashierBack ? "Back to deposit" : "Close"} className="grid size-11 place-items-center rounded-md text-slate-300 hover:bg-white/5 disabled:opacity-50">
              <ChevronLeft size={depositLayout ? 20 : 24} />
            </button>
            <h2 className={cn("text-base font-semibold text-white", depositLayout ? "py-3" : "py-4")}>{title}</h2>
            <div className="flex justify-end">{cashierActions}</div>
          </header>
        ) : (
          <header className="x111-dialog-header">
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="x111-dialog-close">
              <X size={17} aria-hidden />
            </button>
          </header>
        )}
        <div key={title} className={cn("relative min-h-0 overflow-y-auto overscroll-contain", cashier ? "flex-1" : "max-h-[78vh]", cashier && !footer && "pb-[env(safe-area-inset-bottom)]")}>
          {children}
        </div>
        {footer && (
          <footer className={cn("shrink-0 border-t border-[#2c3b4d] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3", depositLayout ? "bg-[#111b29]" : "bg-[#172231]")}>
            {footer}
          </footer>
        )}
      </div>
    </>
  );
}
