"use client";

import { useEffect, useState } from "react";

function aviatorIsOpen() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("game") === "skyrise";
}

/** Lobby queries stay mounted behind the game; suspend them while it is open. */
export function useAviatorOpen() {
  // Match the server render; pick up a direct game link immediately on mount.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const update = () => setOpen(aviatorIsOpen());
    update();
    window.addEventListener("nex11:game-view", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("nex11:game-view", update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return open;
}
