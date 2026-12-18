"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { dictionaries, translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { formatCop, formatShortMonth } from "@/lib/format";
import { useMediaQuery, useMotionAllowed } from "@/lib/motion";
import { cssVars } from "@/lib/css-vars";
import { CheckMark, PersonIcon } from "../icons";
import { RichText } from "../rich-text";
import { PriceBand } from "../price-band";

const STEP_MS = 6500;
const STEPS = [1, 2, 3, 4] as const;
const PLANNED_BARS: [count: number, height: number][] = [[12, 80], [7, 52], [9, 66], [4, 30]];

const k = (n: number) => cssVars({ k: n });

function Scenes({ lang, step }: { lang: Lang; step: number }) {
  const t = translator(lang);
  const cop = (v: number) => formatCop(v, lang);
  const scenes: ReactNode[] = [
    <div className="hw-card" key="plan">
      <div className="hw-h"><span>{t("hw1Head")}</span><small>2027</small></div>
      <div className="hw-bars">
        {PLANNED_BARS.map(([count, height], i) => (
          <div key={i} className={i === 2 ? "hi" : ""} style={k(i)}>
            <b>{count}</b>
            <i style={cssVars({ h: `${height}%` })} />
            <span>{formatShortMonth(i, 2027, lang)}</span>
          </div>
        ))}
      </div>
      <div className="hw-item">
        <span className="hw-date"><b>2027</b><span>{formatShortMonth(2, 2027, lang)}</span></span>
        <div><b>{t("hw1Item")}</b><small>{t("hw1Entity")}</small></div>
        <em>{cop(120e6)}</em>
      </div>
    </div>,
    <div className="hw-card" key="find">
      <div className="hw-search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <span className="hw-typed">{t("hw2Query")}</span>
        <span className="hw-caret" />
      </div>
      <div className="hw-res"><span className="dot" /><b>{t("hw2R1")}</b><em>{cop(67.3e6)}</em></div>
      <div className="hw-res"><span className="dot" /><b>{t("hw2R2")}</b><em>{cop(143.9e6)}</em></div>
      <p className="hw-foot"><RichText template={dictionaries[lang].hw2Foot} values={{ n: <b>28</b> }} /></p>
    </div>,
    <div className="hw-card" key="decide">
      <div className="hw-h"><span>{t("hw3Head")}</span><span className="hw-tag">{t("hw3Level")}</span></div>
      <div className="hw-people">{[0, 1, 2, 3, 4].map((n) => <PersonIcon key={n} style={k(n)} />)}</div>
      <p className="hw-cap">{t("hw3Cap")}</p>
      <div className="hw-price">
        <div className="hw-h"><span>{t("hw3Price")}</span></div>
        <PriceBand
          low={24} high={68} at={42}
          typicalLabel={t("pbTypical")} typical={cop(80e6)}
          lowLabel={t("pbLow")} rangeLabel={t("rangeLabel")} highLabel={t("pbHigh")}
          lowTick={cop(45e6)} highTick={cop(130e6)}
        />
      </div>
    </div>,
    <div className="hw-card" key="act">
      <div className="hw-doc">
        <span className="hw-file"><b>{t("fileType")}</b></span>
        <div><b>{t("hw4Title")}</b><small>{t("closesIn", { n: 2 })}</small></div>
      </div>
      <div className="hw-lines"><i style={k(0)} /><i style={k(1)} /><i style={{ ...k(2), width: "62%" }} /></div>
      <span className="hw-go">
        <span>{t("hw4Btn")}</span>
        <svg className="hw-cursor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3l14 8-6 1.5L10 19z" fill="currentColor" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </span>
      <p className="hw-ok">
        <i><CheckMark /></i>
        <span>{t("hw4Done")}</span>
      </p>
    </div>,
  ];
  return (
    <div className="hw-stage" aria-hidden="true">
      {scenes.map((scene, i) => (
        <div key={i} className={`hw-scene${i === step ? " on" : ""}`}>{scene}</div>
      ))}
    </div>
  );
}

export function HowItWorks({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const ref = useRef<HTMLDivElement>(null);
  const narrow = useMediaQuery("(max-width: 980px)");
  const motion = useMotionAllowed();
  const [step, setStep] = useState(0);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !motion) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setStarted(true);
        setPlaying(true);
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [motion]);

  useEffect(() => {
    if (!started || !playing) return;
    const timer = window.setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEP_MS);
    return () => clearTimeout(timer);
  }, [started, playing, step]);

  const scenes = <Scenes lang={lang} step={step} />;

  return (
    <div ref={ref} className={`hw${playing ? " playing" : ""}`} style={cssVars({ "hw-ms": `${STEP_MS}ms` })}>
      <div>
        <ol className="hw-steps">
          {STEPS.map((n, i) => (
            <li key={n} className={`hw-step${i === step ? " on" : ""}`}>
              <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}>
                <span className="row">
                  <span className="n">{n}</span>
                  <span className="title">{t(`s${n}T`)}</span>
                </span>
                <span className="desc">{t(`s${n}P`)}</span>
                <span className="bar" />
              </button>
              {narrow && i === step && scenes}
            </li>
          ))}
        </ol>
        {started && (
          <button type="button" className="btn ghost hw-pause" onClick={() => setPlaying((p) => !p)}>
            {playing ? t("hwPause") : t("hwPlay")}
          </button>
        )}
      </div>
      {!narrow && scenes}
    </div>
  );
}
