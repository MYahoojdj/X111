"use client";

import { Eye, EyeOff, LockKeyhole, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type AuthFieldProps = Omit<React.ComponentPropsWithoutRef<"input">, "id" | "onChange" | "value"> & {
  label: string;
  icon?: typeof LockKeyhole;
  value: string;
  onChange: (value: string) => void;
};

export function AuthField({
  label,
  icon: Icon = LockKeyhole,
  value,
  onChange,
  type = "text",
  className,
  ...props
}: AuthFieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const password = type === "password";

  return (
    <div className="grid min-w-0 gap-1">
      <label htmlFor={id} className="text-[13px] font-medium leading-5 text-slate-200">
        {label}
      </label>
      <div className="x111-auth-field flex min-h-12 w-full min-w-0 items-center gap-1 rounded-[10px] border border-[#52637b] pl-3 pr-1 focus-within:border-[#68a5ff] focus-within:ring-1 focus-within:ring-[#68a5ff]">
        <Icon size={16} aria-hidden className="shrink-0 text-[#7c91ac]" />
        <input
          {...props}
          ref={inputRef}
          id={id}
          type={password && visible ? "text" : type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn("w-0 min-w-0 max-w-full flex-1 bg-transparent px-1 py-2 text-base leading-6 text-white outline-none placeholder:text-slate-400", className)}
        />
        {value && (
          <button
            type="button"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-[#8ba0bc] hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
          >
            <span aria-hidden className="grid size-4 place-items-center rounded-full bg-current">
              <X size={11} strokeWidth={2.7} className="text-[#141d29]" />
            </span>
          </button>
        )}
        {password && (
          <button
            type="button"
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            onClick={() => setVisible(!visible)}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-[#8ba0bc] hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
          >
            {visible ? <Eye size={17} aria-hidden /> : <EyeOff size={17} aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
}

export const authLinkClass = "rounded-sm font-medium text-[#68a5ff] underline-offset-4 hover:underline disabled:opacity-50";

export function AuthSubmit({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="min-h-12 w-full rounded-[10px] border border-[#2879fa] bg-[#075df1] px-3 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-[#1a6bfa] active:bg-[#0750cc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="break-words rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-[13px] leading-5 text-red-200">{message}</p>;
}
