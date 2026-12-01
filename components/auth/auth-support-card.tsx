"use client";

import { useEffect, useState } from "react";
import { getSupportContacts } from "@/lib/actions/platform-settings";
import { EMPTY_SUPPORT_CONTACTS, supportChannelLink, type SupportChannel, type SupportContacts } from "@/lib/support-contacts";
import { AuthCard } from "./auth-card";
import { authLinkClass } from "./auth-fields";

const channels: [SupportChannel, string][] = [
  ["whatsapp", "WhatsApp"],
  ["telegram", "Telegram"],
  ["phone", "Phone"],
  ["email", "Email"],
];

export function AuthSupportCard({ onBack }: { onBack: () => void }) {
  const [contacts, setContacts] = useState<SupportContacts | null>(null);

  useEffect(() => {
    let active = true;
    void getSupportContacts()
      .catch(() => EMPTY_SUPPORT_CONTACTS)
      .then((result) => {
        if (active) setContacts(result);
      });
    return () => {
      active = false;
    };
  }, []);

  const links = channels.flatMap(([channel, label]) => {
    const value = contacts?.[channel];
    return value ? [{ label, ...supportChannelLink(channel, value) }] : [];
  });

  return (
    <AuthCard heading="Customer Service">
      {links.length ? (
        <ul className="mt-3 divide-y divide-[#2b3a50] rounded-lg border border-[#2b3a50]">
          {links.map(({ label, display, href }) => (
            <li key={label}>
              <a
                href={href}
                target={href.startsWith("https:") ? "_blank" : undefined}
                rel={href.startsWith("https:") ? "noopener noreferrer" : undefined}
                className="flex flex-wrap items-center justify-between gap-1 px-3 py-2 text-sm hover:bg-white/5"
              >
                {label}
                <span className="break-all text-[#68a5ff]">{display}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="mt-2 text-center text-sm text-slate-300">
          {contacts ? "Contact channels are currently unavailable." : "Loading contact channels…"}
        </p>
      )}
      <button type="button" onClick={onBack} className={`mx-auto mt-4 block text-xs ${authLinkClass}`}>
        Back to login
      </button>
    </AuthCard>
  );
}
