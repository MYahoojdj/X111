import Image from "next/image";
import { BRAND_ASSETS } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function PaymentActionIcon({ kind, className }: { kind: "deposit" | "withdraw"; className?: string }) {
  return kind === "deposit" ? (
    <Image alt="" src={BRAND_ASSETS + "/profile-deposit.avif"} width={38} height={38} unoptimized className={cn("size-8 shrink-0 object-contain", className)} />
  ) : (
    <span aria-hidden className={cn("size-8 shrink-0 bg-[#4b9cff] [mask:url('/brand/x111/profile-withdraw.svg')_center/contain_no-repeat]", className)} />
  );
}
