"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { syncAviatorClock } from "@/lib/games/aviator-clock";
import { flightDeckPhase, flightDeckRoundHistory } from "@/lib/games/flight-deck-clock";
import type { FlightDeckReceipt, FlightDeckSettlement } from "@/lib/games/flight-deck";
import { createFlightDeck, flightDeckDisplay, flightDeckReducer, type FlightDeckAction } from "./flight-deck-state";

async function settle(packet: FlightDeckSettlement) {
  const response = await fetch("/api/games/flight-deck/settle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(packet),
    keepalive: true,
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json() as FlightDeckReceipt & { error?: string };
  if (!response.ok && response.status >= 500) throw new Error("Unable to settle Flight Deck round");
  return response.ok
    ? { type: "receipt" as const, round: packet.round, receipt: data }
    : { type: "error" as const, round: packet.round, error: data.error ?? "Unable to settle Flight Deck round" };
}

export function useFlightDeck(initialBalance: number) {
  const [play, dispatch] = useReducer(flightDeckReducer, initialBalance, (balance) => createFlightDeck(Date.now(), balance));
  const [ready, setReady] = useState(false);
  const [clockError, setClockError] = useState<string | null>(null);
  const [retry, retrySettlement] = useReducer((count: number) => count + 1, 0);
  const offset = useRef<number | null>(null);
  const now = useCallback(() => offset.current === null ? Date.now() : performance.now() + offset.current, []);

  useEffect(() => {
    const controller = new AbortController();
    const tick = () => dispatch({ type: "tick", now: now() });
    void syncAviatorClock(async () => {
      const response = await fetch("/api/time", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Clock synchronization unavailable");
      return response.json();
    }, () => performance.now()).then((value) => {
      if (controller.signal.aborted) return;
      offset.current = value;
      tick();
      setReady(true);
    }).catch(() => {
      if (!controller.signal.aborted) setClockError("Unable to sync the clock. Reopen Flight Deck to place bets.");
    });
    const timer = setInterval(tick, 45);
    function onVisible() {
      if (!document.hidden) tick();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", retrySettlement);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", retrySettlement);
    };
  }, [now]);

  const packet = play.settlements[0];
  useEffect(() => {
    if (!packet) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function send(attempt: number) {
      try {
        const result = await settle(packet!);
        if (active) dispatch(result);
      } catch {
        if (!active) return;
        if (attempt === 0) timer = setTimeout(() => void send(1), 750);
        else dispatch({ type: "connection-error", error: "Settlement pending. Use Refresh balance to retry." });
      }
    }
    void send(0);
    return () => { active = false; clearTimeout(timer); };
  }, [packet, retry]);

  const ended = flightDeckPhase(play.round, play.now) === "ended";
  const rounds = useMemo(() => flightDeckRoundHistory(play.round, ended), [play.round, ended]);
  const state = flightDeckDisplay(play, rounds);

  async function refresh() {
    if (packet) {
      retrySettlement();
      return;
    }
    const response = await fetch("/api/wallet/summary", { cache: "no-store" });
    const data = await response.json();
    if (response.ok && typeof data.balance === "number") dispatch({ type: "balance", balance: data.balance });
  }

  function act(action: FlightDeckAction) {
    if (ready || action.type === "settings" && !action.settings.autoBet) {
      dispatch({ type: "control", action, round: state.round, now: now() });
    }
  }

  return {
    state, balance: play.balance, ready, error: clockError ?? play.error,
    cashout: play.cashout,
    hasPendingSettlement: Boolean(packet), act, refresh,
  };
}
