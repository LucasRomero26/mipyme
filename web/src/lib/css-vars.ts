import type { CSSProperties } from "react";

// Sets CSS custom properties inline, e.g. cssVars({ k: 2 }) gives { "--k": 2 }.
export function cssVars(values: Record<string, string | number>): CSSProperties {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [`--${name}`, value])) as CSSProperties;
}
