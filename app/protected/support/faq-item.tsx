import { ChevronDown } from "lucide-react";

export function FAQItem({ q, a }: { q: string; a: string }) {
  return (
    <details className="group bg-bp-mid open:bg-[#192638]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium text-bp-text hover:bg-white/5 [&::-webkit-details-marker]:hidden">
        {q}
        <ChevronDown aria-hidden size={17} className="shrink-0 text-slate-400 group-open:rotate-180 group-open:text-bp-accent" />
      </summary>
      <p className="px-3 pb-3 text-sm leading-6 text-slate-300">{a}</p>
    </details>
  );
}
