"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { animateProgress } from "@/lib/ease";
import { formatCop, formatInt, formatPercent, formatTrillions } from "@/lib/format";
import { useMotionAllowed } from "@/lib/motion";
import { startsBelowFold, useInViewOnce } from "@/lib/use-in-view-once";

type CountFormat = "int" | "percent" | "trillions" | "cop";

function format(value: number, kind: CountFormat, lang: Lang): string {
  if (kind === "percent") return formatPercent(value, lang);
  if (kind === "trillions") return formatTrillions(value, lang);
  if (kind === "cop") return formatCop(value, lang);
  return formatInt(value, lang);
}

type Props = { value: number; kind?: CountFormat; lang: Lang; delay?: number; ms?: number; className?: string };

// Shows the final figure, and counts up to it only when it starts below the fold with motion allowed.
export function CountUp({ value, kind = "int", lang, delay = 200, ms = 1500, className }: Props) {
  const ref = useRef<HTMLElement>(null);
  const motion = useMotionAllowed();
  const [armed, setArmed] = useState(false);
  const [progress, setProgress] = useState(1);
  const inView = useInViewOnce(ref, armed);

  useEffect(() => {
    if (!motion) return;
    const frame = requestAnimationFrame(() => {
      if (!startsBelowFold(ref.current)) return;
      setArmed(true);
      setProgress(0);
    });
    return () => cancelAnimationFrame(frame);
  }, [motion]);

  useEffect(() => {
    if (!inView) return;
    return animateProgress(ms, setProgress, delay);
  }, [inView, ms, delay]);

  return (
    <b ref={ref} className={className}>
      {format(value * progress, kind, lang)}
    </b>
  );
}
