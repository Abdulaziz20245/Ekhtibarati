"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Current time, refreshed every `tickMs`. Returns null during server rendering
 * and hydration so time-dependent output never causes a hydration mismatch.
 */
export function useNow(tickMs: number): number | null {
  const subscribe = useCallback(
    (cb: () => void) => {
      const id = window.setInterval(cb, tickMs);
      return () => window.clearInterval(id);
    },
    [tickMs],
  );
  // Quantized so the snapshot is stable between ticks (required by useSyncExternalStore).
  const getSnapshot = useCallback(() => Math.floor(Date.now() / tickMs) * tickMs, [tickMs]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
