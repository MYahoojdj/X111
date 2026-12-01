import { LoaderCircle } from "lucide-react";

export function AuthSubmittingOverlay({ title }: { title: string }) {
  return (
    <div
      data-auth-loading
      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#141d29]/95 px-6 text-center text-sm font-semibold"
      role="status"
    >
      <LoaderCircle aria-hidden className="size-7 text-[#68a5ff] motion-safe:animate-spin" />
      {title}
    </div>
  );
}
