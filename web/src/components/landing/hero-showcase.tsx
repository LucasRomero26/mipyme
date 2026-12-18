"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { cssVars } from "@/lib/css-vars";
import { animateProgress } from "@/lib/ease";
import type { FeaturedProcess } from "@/lib/data/landing";
import { formatCop, formatDayMonth } from "@/lib/format";
import { daysLeft } from "@/lib/freshness";
import { useMotionAllowed } from "@/lib/motion";
import { useNow } from "@/lib/use-now";
import { CheckMark } from "../icons";

const SINGLE_BIDDER_IN_TEN = 4;

// Shown until the first load brings a real open process.
const ILLUSTRATIVE_DAYS_LEFT = 12;
const ILLUSTRATIVE_PRICE = 143_900_000;

type Deal = { name: string; entity: string; basePrice: number; closing: string };

// The featured process while it still takes offers; the illustrative one before the first load, or once the
// cached page outlives the featured deadline.
function useDeal(lang: Lang, featured: FeaturedProcess | null): Deal {
  const t = translator(lang);
  const now = useNow();
  const illustrative = {
    name: t("dealTitle"),
    entity: t("dealEntity"),
    basePrice: ILLUSTRATIVE_PRICE,
    closing: t("closesIn", { n: ILLUSTRATIVE_DAYS_LEFT }),
  };
  if (!featured) return illustrative;
  const deadline = new Date(featured.deadline);
  if (!now) return { ...featured, closing: t("closesOn", { d: formatDayMonth(deadline, lang) }) };
  if (deadline <= now) return illustrative;
  const days = daysLeft(deadline, now);
  const closing = days === 0 ? t("closesToday") : days === 1 ? t("closesTomorrow") : t("closesIn", { n: days });
  return { ...featured, closing };
}

export function HeroShowcase({ lang, featured }: { lang: Lang; featured: FeaturedProcess | null }) {
  const t = translator(lang);
  const deal = useDeal(lang, featured);
  const ref = useRef<HTMLDivElement>(null);
  const motion = useMotionAllowed();
  const [ready, setReady] = useState(false);
  const [chipsShown, setChipsShown] = useState(0);
  const [countShown, setCountShown] = useState(0);
  const chipsDone = motion ? chipsShown : 2;
  const inTen = motion ? countShown : SINGLE_BIDDER_IN_TEN;

  useEffect(() => {
    if (!motion) return;
    const frame = requestAnimationFrame(() => setReady(true));
    const timers = [window.setTimeout(() => setChipsShown(1), 1100), window.setTimeout(() => setChipsShown(2), 1800)];
    let cancelCount = () => {};
    timers.push(
      window.setTimeout(() => {
        cancelCount = animateProgress(1200, (p) => setCountShown(Math.round(SINGLE_BIDDER_IN_TEN * p)));
      }, 900),
    );
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      cancelCount();
    };
  }, [motion]);

  function parallax(event: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || !motion || event.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", ((event.clientX - r.left) / r.width - 0.5).toFixed(3));
    el.style.setProperty("--my", ((event.clientY - r.top) / r.height - 0.5).toFixed(3));
  }

  function resetParallax() {
    ref.current?.style.setProperty("--mx", "0");
    ref.current?.style.setProperty("--my", "0");
  }

  const delay = (seconds: number) => cssVars({ delay: `${seconds}s` });

  return (
    <div ref={ref} className={`show${ready ? " ready" : ""}`} onPointerMove={parallax} onPointerLeave={resetParallax}>
      <div className="layer slab in" style={delay(0)} />
      <div className="layer cutout in" style={delay(0.1)}>
        <Image src="/img/persona.webp" alt="" width={1050} height={1400} priority sizes="(max-width: 980px) 90vw, 400px" />
      </div>
      <div className={`layer chip c1 in bob${chipsDone > 0 ? " done" : ""}`} style={delay(0.35)} aria-hidden="true">
        <span className="box"><CheckMark /></span>
        <span>{t("chip1")}</span>
      </div>
      <div className={`layer chip c2 in bob b2${chipsDone > 1 ? " done" : ""}`} style={delay(0.5)} aria-hidden="true">
        <span className="box"><CheckMark /></span>
        <span>{t("chip2")}</span>
      </div>
      <div className="layer glass stat in bob b3" style={delay(0.65)}>
        <small>{t("statKicker")}</small>
        <div className="big num" aria-hidden="true">{t("statOf", { n: inTen })}</div>
        <span className="visually-hidden">{t("statOf", { n: SINGLE_BIDDER_IN_TEN })}</span>
        <p>{t("statText")}</p>
      </div>
      <div className="layer glass deal in bob" style={delay(0.8)} aria-hidden="true">
        <Image src="/img/contrato.webp" alt="" width={480} height={480} sizes="112px" />
        <div>
          <small className="k">{t("dealKicker")}</small>
          <div className="t">{deal.name}</div>
          <div className="e">{deal.entity}</div>
          <div className="v num">{formatCop(deal.basePrice, lang)}</div>
          <span className="tag">{deal.closing}</span>
        </div>
      </div>
    </div>
  );
}
