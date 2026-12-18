import { dictionaries, translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import type { LandingFigures } from "@/lib/data/landing";
import type { WeeklyFigures } from "@/lib/data/weekly-figures";
import { formatCop, formatInt, formatPercent } from "@/lib/format";
import { bandPositions, type ReferencePrice } from "@/lib/reference-price";
import { localePath } from "@/lib/routes";
import { cssVars } from "@/lib/css-vars";
import { CheckIcon, PersonIcon } from "../icons";
import { LEVEL_LABELS } from "../results/labels";
import { PriceBand } from "../price-band";
import { RichText } from "../rich-text";
import { SiteFooter } from "../site/site-footer";
import { SiteHeader } from "../site/site-header";
import { CountUp } from "./count-up";
import { Finder } from "./finder";
import { HeroShowcase } from "./hero-showcase";
import { HowItWorks } from "./how-it-works";
import { LastUpdate } from "./last-update";
import { Reveal } from "./reveal";
import "./landing.css";

const BIDDERS_PER_CONTRACT_EXAMPLE = [1, 3, 2, 1, 4, 1, 2, 5, 1, 3];
const SINGLE_BIDDER_SHARE_EXAMPLE: [town: string, share: number][] = [["Buga", 0.62], ["Cartago", 0.51], ["Palmira", 0.34], ["Tuluá", 0.22]];

function Checks({ items }: { items: string[] }) {
  return (
    <ul className="checks">
      {items.map((item) => (
        <li key={item}>
          <CheckIcon />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

// The pin marks the typical value, since the example has no contract of its own.
function bandProps(price: ReferencePrice) {
  const { lo, hi, at } = bandPositions(price, price.median);
  return { low: lo, high: hi, at };
}

type Props = { lang: Lang; figures: LandingFigures | null; weekly: WeeklyFigures | null };

export function Landing({ lang, figures, weekly }: Props) {
  const t = translator(lang);
  const cop = (v: number) => formatCop(v, lang);
  const search = "#buscar";
  const pending = <span className="v num pending">{t("dataPending")}</span>;
  let aloneOrder = 0;
  const competition = weekly?.exampleCompetition ?? null;
  const price = weekly?.examplePrice ?? null;

  return (
    <>
      <SiteHeader lang={lang} />
      <main id="content" className="landing">
        <section className="hero">
          <div className="wrap grid">
            <div>
              <h1>{t("heroTitle")}</h1>
              <p className="sub">{t("heroSub")}</p>
              <div className="cta-row">
                <a className="btn" href={search}>{t("ctaSearch")}</a>
                <a className="btn ghost" href="#recorrido">
                  <span>{t("ctaHow")}</span>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
                </a>
              </div>
              <ul className="trust">
                {[t("trust1"), t("trust2"), t("trust3")].map((item) => (
                  <li key={item}><CheckIcon /><span>{item}</span></li>
                ))}
              </ul>
            </div>
            <HeroShowcase lang={lang} featured={figures?.featured ?? null} />
          </div>
        </section>

        <Finder lang={lang} />

        <Reveal className="live">
          <div className="wrap row">
            <div className="cell">
              {figures ? <div className="v num"><CountUp value={figures.openCount} lang={lang} /></div> : pending}
              <div className="l"><span className="pulse" />{t("liveOpen")}</div>
            </div>
            <div className="cell">
              {figures ? <div className="v num">{cop(figures.openValue)}</div> : pending}
              <div className="l">{t("liveMoney")}</div>
            </div>
            <div className="cell">
              {weekly?.contracts ? (
                <div className="v num">
                  <CountUp value={weekly.singleBidder / weekly.contracts} kind="percent" lang={lang} />
                </div>
              ) : (
                pending
              )}
              <div className="l">{t("liveSingle")}</div>
            </div>
            <div className="cell">
              {figures ? <LastUpdate updatedAt={figures.updatedAt} lang={lang} /> : pending}
              <div className="l">{t("liveUpdated")}</div>
            </div>
          </div>
        </Reveal>

        <section className="block how" id="recorrido">
          <div className="wrap">
            <div className="head">
              <h2>{t("jTitle")}</h2>
              <p>{t("jSub")}</p>
            </div>
            <HowItWorks lang={lang} />
          </div>
        </section>

        <Reveal className="block argument" id="arg">
          <div className="wrap grid">
            <div>
              <h2>{t("argTitle")}</h2>
              <p>{t("argText")}</p>
              <div className="arg-money">
                {weekly ? (
                  <div className="big num">{cop(weekly.awardedValue)}</div>
                ) : (
                  <div className="big num pending">{t("dataPending")}</div>
                )}
                <div className="big-l">{weekly ? t("argMoneyL", { year: String(weekly.valueYear) }) : t("argMoneyLPending")}</div>
              </div>
            </div>
            <figure className="arg-viz">
              <div className="arg-tiles" aria-hidden="true">
                {BIDDERS_PER_CONTRACT_EXAMPLE.map((bidders, i) => {
                  const alone = bidders === 1;
                  const style = cssVars({ k: i, o: alone ? aloneOrder++ : 0 });
                  return (
                    <div key={i} className={`arg-tile${alone ? " alone" : ""}`} style={style}>
                      {Array.from({ length: bidders }, (_, j) => <PersonIcon key={j} style={cssVars({ j })} />)}
                    </div>
                  );
                })}
              </div>
              <figcaption className="arg-legend">
                <span><i className="a" />{t("tenAlone")}</span>
                <span><i />{t("tenMore")}</span>
              </figcaption>
            </figure>
          </div>
        </Reveal>

        <Reveal className="block example" id="ejemplo">
          <div className="wrap">
            <div className="head">
              <h2>{t("exTitle")}</h2>
              <p>{t("exText")}</p>
            </div>
            <div className="ex-card card-ui rv">
              <div className="ex-top">
                <div>
                  <h3>{t("exCaseTitle")}</h3>
                  <p>{t("exCaseSub")}</p>
                </div>
                {competition && <span className={`hw-tag ${competition.level}`}>{t(LEVEL_LABELS[competition.level])}</span>}
              </div>
              <div className="ex-stats">
                <div className="rv" style={cssVars({ d: ".15s" })}>
                  {competition ? <CountUp value={competition.contracts} lang={lang} delay={400} className="num" /> : pending}
                  <span>{t("exStat1")}</span>
                </div>
                <div className="rv hi" style={cssVars({ d: ".25s" })}>
                  {competition?.contracts ? (
                    <CountUp value={competition.singleBidder / competition.contracts} kind="percent" lang={lang} delay={500} className="num" />
                  ) : (
                    pending
                  )}
                  <span>{t("exStat2")}</span>
                </div>
                <div className="rv" style={cssVars({ d: ".35s" })}>
                  {price ? <CountUp value={price.median} kind="cop" lang={lang} delay={600} className="num" /> : pending}
                  <span>{t("exStat3")}</span>
                </div>
              </div>
              {price && (
                <div className="ex-price">
                  <div className="hw-h"><span>{t("exPriceT")}</span></div>
                  <PriceBand
                    {...bandProps(price)}
                    typicalLabel={t("pbTypical")} typical={cop(price.median)}
                    lowLabel={t("pbLow")} rangeLabel={t("rangeLabel")} highLabel={t("pbHigh")}
                    lowTick={cop(price.p25)} highTick={cop(price.p75)}
                  />
                  <p className="ex-foot">
                    <RichText template={dictionaries[lang].exFoot} values={{ n: formatInt(price.contracts, lang), lo: <b>{cop(price.p25)}</b>, hi: <b>{cop(price.p75)}</b> }} />
                  </p>
                </div>
              )}
            </div>
          </div>
        </Reveal>

        <Reveal className="block audience" id="para-quien">
          <div className="wrap">
            <div className="head"><h2>{t("audTitle")}</h2></div>
            <div className="audiences">
              <div className="aud card-ui rv" style={cssVars({ d: ".1s" })}>
                <div className="aud-demo" aria-hidden="true">
                  <div className="aud-row" style={cssVars({ k: 0 })}><span className="dot" /><div><b>{t("hw2R1")}</b><small>Alcaldía de Buga</small></div><em>{cop(67.3e6)}</em></div>
                  <div className="aud-row" style={cssVars({ k: 1 })}><span className="dot" /><div><b>{t("hw2R2")}</b><small>Alcaldía de Tuluá</small></div><em>{cop(143.9e6)}</em></div>
                </div>
                <h3>{t("aud1T")}</h3>
                <p>{t("aud1P")}</p>
                <Checks items={[t("aud1a"), t("aud1b"), t("aud1c")]} />
                <a className="btn" href={search}>{t("ctaSearch")}</a>
              </div>
              <div className="aud card-ui rv" style={cssVars({ d: ".25s" })}>
                <div className="aud-demo" aria-hidden="true">
                  <div className="aud-chart-h">{t("aud2Demo")}</div>
                  <div>
                    {SINGLE_BIDDER_SHARE_EXAMPLE.map(([town, share], i) => (
                      <div key={town} className={`aud-bar${share >= 0.5 ? " hot" : ""}`} style={cssVars({ k: i, v: `${share * 100}%` })}>
                        <span>{town}</span><i /><b>{formatPercent(share, lang)}</b>
                      </div>
                    ))}
                  </div>
                </div>
                <h3>{t("aud2T")}</h3>
                <p>{t("aud2P")}</p>
                <Checks items={[t("aud2a"), t("aud2b"), t("aud2c")]} />
                <a className="btn light" href={localePath(lang, "/ciudadana")}>{t("aud2Cta")}</a>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal className="block pricing" id="precios">
          <div className="wrap">
            <div className="head"><h2>{t("pricingTitle")}</h2><p>{t("pricingSub")}</p></div>
            <div className="plans">
              <div className="plan card-ui rv" style={cssVars({ d: ".1s" })}>
                <h3>{t("planFree")}</h3>
                <div className="p num">{t("planFreePrice")}</div>
                <div className="pd">{t("planFreeD")}</div>
                <Checks items={[t("free1"), t("free2"), t("free3"), t("free4")]} />
                <a className="btn" href={search}>{t("ctaSearch")}</a>
              </div>
              <div className="plan pro card-ui rv" style={cssVars({ d: ".25s" })}>
                <h3><span>{t("planPro")}</span><span className="hw-tag">{t("soon")}</span></h3>
                <div className="pd">{t("planProD")}</div>
                <Checks items={[t("pro1"), t("pro2"), t("pro3")]} />
                <a className="btn light" href={search}>{t("proCta")}</a>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal className="block faq" id="preguntas">
          <div className="wrap">
            <div className="head"><h2>{t("faqTitle")}</h2><p>{t("faqSub")}</p></div>
            <div className="faq-list rv">
              {([1, 2, 3, 4, 5] as const).map((n) => (
                <details key={n}>
                  <summary>{t(`q${n}`)}</summary>
                  <p>{t(`a${n}`)}</p>
                </details>
              ))}
            </div>
          </div>
        </Reveal>

        <Reveal className="final">
          <div className="wrap">
            <div className="final-card rv">
              <h2>{t("finalTitle")}</h2>
              <p>{t("finalSub")}</p>
              <a className="btn light" href={search}>{t("ctaSearch")}</a>
            </div>
          </div>
        </Reveal>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
