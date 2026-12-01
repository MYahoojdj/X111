import type { SVGProps } from "react";

export type TowerIconName = "hook" | "stack" | "coin" | "risk" | "target" | "sound" | "music" | "replay" | "keyboard" | "touch";

const paths: Record<TowerIconName, React.ReactNode> = {
  hook: <><path d="M12 3v8a4.5 4.5 0 1 0 8 2"/><path d="m17 13 3-1 1 3"/><path d="M9 3h6"/></>,
  stack: <><path d="m4 7 8-4 8 4-8 4z"/><path d="m4 12 8 4 8-4"/><path d="m4 17 8 4 8-4"/></>,
  coin: <><circle cx="12" cy="12" r="8"/><path d="M8.5 12h7M12 8.5v7"/></>,
  risk: <><path d="M12 3 4.5 6v5c0 5 3.1 8.3 7.5 10 4.4-1.7 7.5-5 7.5-10V6z"/><path d="M12 8v4M12 16h.01"/></>,
  target: <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M22 12h-3M12 22v-3M2 12h3"/></>,
  sound: <><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></>,
  music: <><path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></>,
  replay: <><path d="M4 8V4l4 4-4 4V8a8 8 0 1 1 2 10"/></>,
  keyboard: <><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M18 10h.01M7 14h10"/></>,
  touch: <><path d="M9 11V6a2 2 0 0 1 4 0v5-2a2 2 0 0 1 4 0v4-1a2 2 0 0 1 4 0v3c0 4-3 6-7 6h-1c-2 0-3-1-4-3l-2-4a2 2 0 0 1 2-3z"/><path d="M4 5a5 5 0 0 1 5-4"/></>,
};

export function TowerIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: TowerIconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}
