import * as React from "react";
import { cn } from "@/lib/utils";

type Nex11ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type Nex11ButtonSize = "sm" | "md" | "lg" | "icon";

const variantClasses: Record<Nex11ButtonVariant, string> = {
  primary:
    "border border-blue-300/20 bg-[linear-gradient(135deg,#1354bd_0%,#398af9_48%,#2878ec_100%)] text-white shadow-[0_12px_30px_rgba(17,92,196,0.34),inset_0_1px_0_rgba(255,255,255,0.28)] hover:brightness-110",
  secondary:
    "border border-white/[0.1] bg-white/[0.045] text-white/72 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:border-blue-300/25 hover:bg-blue-400/[0.09] hover:text-white",
  danger:
    "border border-rose-300/20 bg-[linear-gradient(135deg,#be123c,#f43f5e)] text-white shadow-[0_12px_28px_rgba(190,18,60,0.25),inset_0_1px_0_rgba(255,255,255,0.2)] hover:brightness-110",
  ghost:
    "border border-transparent bg-transparent text-white/55 hover:border-white/[0.08] hover:bg-white/[0.05] hover:text-white",
};

const sizeClasses: Record<Nex11ButtonSize, string> = {
  sm: "min-h-10 rounded-xl px-4 text-xs",
  md: "min-h-12 rounded-2xl px-5 text-[13px]",
  lg: "min-h-14 rounded-2xl px-6 text-sm",
  icon: "h-10 w-10 rounded-[14px] p-0",
};

export interface Nex11ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Nex11ButtonVariant;
  size?: Nex11ButtonSize;
}

export const Nex11Button = React.forwardRef<HTMLButtonElement, Nex11ButtonProps>(
  ({ variant = "primary", size = "md", className, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "relative inline-flex items-center justify-center gap-2 overflow-hidden font-black tracking-[0.04em] transition-[transform,filter,background-color,border-color,color,opacity] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b1524] active:scale-[0.975] disabled:pointer-events-none disabled:opacity-45",
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  ),
);

Nex11Button.displayName = "Nex11Button";
