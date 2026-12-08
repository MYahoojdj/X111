"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { syncAviatorClock } from "@/lib/games/aviator-clock";

export function useDragonTigerClock() {
  const offset = useRef(0);
  const [clockReady, setClockReady] = useState(false);
  const serverNow = useCallback(() => Date.now() + offset.current, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setClockReady(true);
    }, 5000);
    async function sync() {
      try {
        const skew = await syncAviatorClock(async () => {
          const response = await fetch("/api/time", { cache: "no-store", signal: controller.signal });
          if (!response.ok) throw new Error("Clock synchronization unavailable");
          return response.json();
        });
        if (!controller.signal.aborted) offset.current = skew;
      } catch {
        // The table can still run on the device's UTC clock.
      } finally {
        window.clearTimeout(timeout);
        if (!controller.signal.aborted) setClockReady(true);
      }
    }
    void sync();
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, []);

  return { clockReady, serverNow };
}
