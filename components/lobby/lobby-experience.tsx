"use client";

import { ToastProvider } from "@/components/ui/toast-provider";
import { ProtectedFinanceProvider } from "@/components/protected/finance-drawer-provider";
import { LobbyInner } from "./lobby-inner";
import { SharedAudioProvider } from "@/components/audio/audio-provider";
import { QueryProvider } from "@/components/query-provider";
import { ContactWidget } from "./contact-widget";
import type { SupportContacts } from "@/lib/support-contacts";

// Mirrors the providers the old /protected layout + lobby page supplied, but
// works for logged-out visitors too (the finance provider skips its wallet
// fetch when `isLoggedIn` is false).
export function LobbyExperience({ supportContacts, ...props }: React.ComponentProps<typeof LobbyInner> & { supportContacts: SupportContacts }) {
  return (
    <QueryProvider>
      <SharedAudioProvider>
        <ToastProvider>
          <ProtectedFinanceProvider isLoggedIn={props.isLoggedIn} playerId={props.playerId}>
            <LobbyInner {...props} />
          </ProtectedFinanceProvider>
          <ContactWidget contacts={supportContacts} />
        </ToastProvider>
      </SharedAudioProvider>
    </QueryProvider>
  );
}
