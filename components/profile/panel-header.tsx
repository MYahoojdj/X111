"use client";

import { ChevronLeft } from "lucide-react";

interface PanelHeaderProps {
  title: string;
  onBack: () => void;
  subtitle?: string;
  icon?: React.ReactNode;
}

export function PanelHeader({ title, onBack, subtitle, icon }: PanelHeaderProps) {
  return (
    <header className="z-10 shrink-0 border-b border-[#2d3d50] bg-[#172231] pt-[env(safe-area-inset-top)]">
      <div className="grid min-h-14 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2 px-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="grid size-11 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-white/5"
        >
          <ChevronLeft size={23} />
        </button>
        <h2 className="text-center text-[17px] font-semibold leading-snug text-white">{title}</h2>
        {icon && <div aria-hidden className="grid size-11 place-items-center text-blue-400">{icon}</div>}
      </div>
      {subtitle && <p className="-mt-1 px-4 pb-3 text-center text-xs leading-snug text-slate-400">{subtitle}</p>}
    </header>
  );
}
