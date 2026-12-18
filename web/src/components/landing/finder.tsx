"use client";

import { useEffect, useRef } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { DEPARTMENTS } from "@/lib/departments";
import { useMotionAllowed } from "@/lib/motion";
import { localePath } from "@/lib/routes";
import { CategoryField } from "../search/category-field";

export function Finder({ lang }: { lang: Lang }) {
  const t = translator(lang);
  const input = useRef<HTMLInputElement>(null);
  const motion = useMotionAllowed();

  useEffect(() => {
    const el = input.current;
    if (!el || !motion) return;
    const words = t("phWords").split("|");
    let word = 0;
    let chars = 0;
    let erasing = false;
    let timer = 0;
    const tick = () => {
      if (document.activeElement === el || el.value) {
        el.placeholder = t("fieldWhatPh");
        chars = 0;
        erasing = false;
        timer = window.setTimeout(tick, 600);
        return;
      }
      const w = words[word % words.length];
      chars = Math.min(chars + (erasing ? -1 : 1), w.length);
      el.placeholder = w.slice(0, chars);
      let wait = erasing ? 35 : 75;
      if (!erasing && chars >= w.length) {
        erasing = true;
        wait = 1600;
      } else if (erasing && chars <= 0) {
        erasing = false;
        word++;
        wait = 350;
      }
      timer = window.setTimeout(tick, wait);
    };
    tick();
    return () => clearTimeout(timer);
    // The dictionary for a language never changes while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, motion]);

  return (
    <section className="finder" id="buscar">
      <div className="wrap">
        <div className="finder-card">
          <div>
            <h2>{t("finderTitle")}</h2>
          </div>
          <div>
            <form className="search" action={localePath(lang, "/buscar")} method="get" role="search">
              <div className="field">
                <label htmlFor="finder-q">{t("fieldWhat")}</label>
                <CategoryField
                  lang={lang}
                  id="finder-q"
                  inputRef={input}
                  placeholder={t("fieldWhatPh")}
                  defaultText=""
                  defaultCategory=""
                />
              </div>
              <div className="field">
                <label htmlFor="finder-r">{t("fieldWhere")}</label>
                <select id="finder-r" name="r" defaultValue="">
                  <option value="">{t("allCountry")}</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
              <button className="btn" type="submit">
                {t("searchBtn")}
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
