/** Anchor to server response time without ever adding estimated request latency. */
export async function syncAviatorClock(
  read: () => Promise<{ now: number; receivedAt?: number }>,
  clock: () => number = Date.now,
): Promise<number> {
  const first = await read();
  const firstReceived = clock();
  if (!Number.isFinite(first.now)) throw new Error("Clock synchronization unavailable");
  // Network/compilation latency is asymmetric. A midpoint can put the browser
  // seconds ahead of the server. This lower bound is at most one response trip
  // behind, and cannot make the browser crash before the authoritative clock.
  return first.now - firstReceived;
}
