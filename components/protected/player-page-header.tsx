import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PlayerPageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-[#2b3a4e] bg-[#151f2e] text-bp-text">
      <div className="grid min-h-14 grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 px-2">
        <Link href="/" aria-label="Back to lobby" className="x111-icon-button size-10">
          <ChevronLeft aria-hidden size={23} />
        </Link>
        <h1 className="text-center text-lg font-semibold leading-tight">{title}</h1>
        {action}
      </div>
    </header>
  );
}
