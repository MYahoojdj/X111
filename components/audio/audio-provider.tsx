"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  initializeAudioManager,
  subscribeAudioState,
  toggleMasterMute,
  unlockAudio,
} from "@/lib/audio-manager";
import { isSoundMuted } from "@/lib/sound-settings";

type AudioContextValue = {
  muted: boolean;
  unlocked: boolean;
  toggleMute: () => void;
};

const SharedAudioContext = createContext<AudioContextValue | null>(null);

export function SharedAudioProvider({ children }: { children: React.ReactNode }) {
  const [muted, setMuted] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    setMuted(isSoundMuted());
    const dispose = initializeAudioManager();
    const unsubscribe = subscribeAudioState((next) => {
      setMuted(next.muted);
      setUnlocked(next.unlocked);
    });
    return () => {
      unsubscribe();
      dispose();
    };
  }, []);

  const value = useMemo<AudioContextValue>(() => ({
    muted,
    unlocked,
    toggleMute: () => {
      void unlockAudio();
      setMuted(toggleMasterMute());
    },
  }), [muted, unlocked]);

  return <SharedAudioContext.Provider value={value}>{children}</SharedAudioContext.Provider>;
}

export function useSharedAudio() {
  const context = useContext(SharedAudioContext);
  if (!context) throw new Error("useSharedAudio must be used within SharedAudioProvider");
  return context;
}
