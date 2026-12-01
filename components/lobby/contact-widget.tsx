"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";
import { BRAND_ASSETS } from "@/lib/brand";
import { supportChannelLink, type SupportContacts } from "@/lib/support-contacts";

export function ContactWidget({ contacts }: { contacts: SupportContacts }) {
  const [dismissed, setDismissed] = useState(false);
  const [inGame, setInGame] = useState(false);
  const [atEdge, setAtEdge] = useState(false);

  useEffect(() => {
    if (dismissed) return;

    const updatePosition = () => setAtEdge(window.scrollY >= 100);
    const onGameView = (event: Event) => setInGame(Boolean((event as CustomEvent<boolean>).detail));
    updatePosition();
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("nex11:game-view", onGameView);
    return () => {
      window.removeEventListener("scroll", updatePosition);
      window.removeEventListener("nex11:game-view", onGameView);
    };
  }, [dismissed]);

  if (dismissed || inGame) return null;

  const whatsapp = contacts.whatsapp ? supportChannelLink("whatsapp", contacts.whatsapp) : null;
  const artwork = <Image src={`${BRAND_ASSETS}/whatsapp-support.webp`} alt="" width={78} height={78} unoptimized className="size-full object-contain" />;
  const linkClass = "block rounded-xl drop-shadow-[0_4px_7px_#030a159c] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300";

  return (
    <div className="pointer-events-none fixed inset-0 z-[35] mx-auto max-w-[var(--app-frame-width)] overflow-hidden">
      <div
        className={`pointer-events-auto absolute bottom-[calc(clamp(112px,24dvh,194px)+env(safe-area-inset-bottom))] right-4 size-[clamp(52px,15vw,76px)] transition-transform duration-300 motion-reduce:transition-none ${atEdge ? "-translate-y-10 translate-x-[calc(100%-16px)]" : ""}`}
      >
        {whatsapp
          ? <a href={whatsapp.href} target="_blank" rel="noopener noreferrer" aria-label="Chat with support on WhatsApp" className={linkClass}>{artwork}</a>
          : <Link href="/protected/support" aria-label="Open support" className={linkClass}>{artwork}</Link>}
        <button type="button" aria-label="Dismiss WhatsApp shortcut" onClick={() => setDismissed(true)} className="absolute -left-1 -top-1 grid size-6 place-items-center rounded-full border border-white/25 bg-[#101c1c] text-white transition-colors hover:bg-[#263b38]">
          <X size={14} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
