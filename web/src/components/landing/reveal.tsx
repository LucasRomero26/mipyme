"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMotionAllowed } from "@/lib/motion";
import { startsBelowFold, useInViewOnce } from "@/lib/use-in-view-once";

// Content is visible by default. Only a section that starts below the fold, with motion allowed,
// is hidden until it scrolls into view, so nothing the visitor has already seen disappears.
export function Reveal({ className = "", id, children }: { className?: string; id?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const motion = useMotionAllowed();
  const [armed, setArmed] = useState(false);
  const inView = useInViewOnce(ref, armed);

  useEffect(() => {
    if (!motion) return;
    const frame = requestAnimationFrame(() => setArmed(startsBelowFold(ref.current)));
    return () => cancelAnimationFrame(frame);
  }, [motion]);

  const state = !armed ? "" : inView ? " armed in" : " armed";
  return (
    <section ref={ref} id={id} className={className + state} data-reveal>
      {children}
    </section>
  );
}
