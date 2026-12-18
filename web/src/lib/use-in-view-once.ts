import { useEffect, useState, type RefObject } from "react";

// Becomes true the first time the element scrolls into view, when `enabled`; it never turns back.
export function useInViewOnce(ref: RefObject<Element | null>, enabled: boolean, rootMargin = "0px 0px -10% 0px"): boolean {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setInView(true);
        observer.disconnect();
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, enabled, rootMargin]);

  return inView;
}

// True when the element starts below the fold, so animating it in will not hide something already seen.
export function startsBelowFold(el: Element | null): boolean {
  return Boolean(el) && el!.getBoundingClientRect().top > window.innerHeight;
}
