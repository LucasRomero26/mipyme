import { useSyncExternalStore } from "react";

let now = Date.now();
const listeners = new Set<() => void>();
let timer: number | undefined;

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  if (listeners.size === 1) {
    now = Date.now();
    timer = window.setInterval(() => {
      now = Date.now();
      listeners.forEach((listener) => listener());
    }, 60_000);
  }
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.clearInterval(timer);
  };
}

// The visitor's clock, refreshed every minute. Null on the server and during hydration: a cached page is
// prerendered days before it is read, so anything relative to now ("today", "closes in 3 days") is client-side.
export function useNow(): Date | null {
  const value = useSyncExternalStore(subscribe, () => now, () => null);
  return value === null ? null : new Date(value);
}
