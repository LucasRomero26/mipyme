"use client";

import { type KeyboardEvent, type MouseEvent, type PointerEvent, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { cssVars } from "@/lib/css-vars";
import { formatCop, formatInt } from "@/lib/format";
import {
  type Bounds,
  clampView,
  degreesPerPixel,
  fitAspect,
  MAINLAND,
  panBy,
  type Place,
  regionBounds,
  type Size,
  toPixels,
  zoomAt,
} from "@/lib/map-view";
import { useMediaQuery } from "@/lib/motion";
import type { MapTown } from "@/lib/results-map";
import type { Tab } from "@/lib/results";
import { countLabel, LEVEL_LABELS, whenLabel } from "../results/labels";

type Department = { name: string; d: string };
type Shapes = Department[] | "loading" | "error";
type Tip = { key: string; x: number; y: number };

const PHONE = "(max-width: 640px)";
// On a short phone screen the town card shows one result, so it leaves room for the map.
const SHORT = "(max-height: 640px)";
const ZOOM_STEP = 0.6;
const DOUBLE_CLICK_ZOOM = 0.5;
// Zoom per wheel unit: lines (deltaMode 1) or pixels (deltaMode 0).
const WHEEL_PER_LINE = 0.05;
const WHEEL_PER_PIXEL = 0.0018;
const FOCUS_SPAN = 3.4;
// The zoom buttons' corner, which a card near the top keeps clear of.
const CONTROLS_BOTTOM_PX = 140;
const CONTROLS_CLEARANCE_PX = 62;
const MOVE_THRESHOLD_PX = 3;
const VIEW_ANIMATION_MS = 600;
const CARD_GAP_PX = 14;
// The bubbles pop in over at most this many stagger steps, however many towns there are.
const POP_STEPS = 20;

// Bubble radius in screen pixels, growing with the square root of the results so area tracks the count.
const radius = (count: number) => Math.min(26, 5 + 3.2 * Math.sqrt(count));

type Props = {
  lang: Lang;
  // Open processes or planned purchases: the tab the list shows.
  kind: Tab;
  towns: MapTown[];
  // The chosen region's towns, which the view fits; empty for the whole country.
  regionPlaces: Place[];
  region: string;
  busy: boolean;
  now: Date | null;
  selected: string | null;
  onSelect: (key: string | null) => void;
  highlighted: string | null;
  onHover: (key: string | null) => void;
  // Without the weekly town figures no town can be placed.
  townsMissing: boolean;
  // Results of national entities, which stay off the map (cleaning rule 9).
  nationalCount: number;
  // On phones the map replaces the list, so the town card offers the way back to it.
  onShowList?: () => void;
};

export function ResultsMap(props: Props) {
  const { lang, towns, regionPlaces, region, busy, now, selected, onSelect, highlighted, onHover, onShowList } = props;
  const { kind, townsMissing, nationalCount } = props;
  const t = translator(lang);
  const titleId = useId();
  const phone = useMediaQuery(PHONE);
  const short = useMediaQuery(SHORT);
  const [shapes, setShapes] = useState<Shapes>("loading");
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const view = useRef<Bounds>(MAINLAND);
  const animation = useRef(0);
  const pointers = useRef(new Map<number, [number, number]>());
  const gesture = useRef<{ moved: boolean; town: string | null }>({ moved: false, town: null });
  // The bubble a tap landed on: pointer capture sends the following click to the whole map.
  const tapped = useRef<string | null>(null);
  const focusCard = useRef(false);
  const regionView = useRef<Bounds>(MAINLAND);

  const chosen = towns.find((town) => town.key === selected) ?? null;
  const lit = towns.find((town) => town.key === (highlighted ?? selected)) ?? null;

  useEffect(() => {
    import("./departments.json").then(
      (module) => setShapes(module.default),
      () => setShapes("error"),
    );
  }, []);

  const size = useCallback((): Size => {
    const rect = box.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
  }, []);

  const placeCard = useCallback(() => {
    const el = card.current;
    const town = el && towns.find((candidate) => candidate.key === el.dataset.town);
    if (!el || !town) return;
    if (phone) {
      el.style.left = el.style.top = el.style.visibility = "";
      return;
    }
    const area = size();
    const [px, py] = toPixels(view.current, area, town);
    const r = radius(town.items.length);
    const { offsetWidth: w, offsetHeight: h } = el;
    const above = py - r - CARD_GAP_PX - h >= 8 || py + r + CARD_GAP_PX + h > area.height - 8;
    const top = above ? Math.max(8, py - r - CARD_GAP_PX - h) : py + r + CARD_GAP_PX;
    // Below the zoom buttons the card keeps clear of them.
    const clearance = top < CONTROLS_BOTTOM_PX ? CONTROLS_CLEARANCE_PX : 12;
    const left = Math.max(12, Math.min(px - w / 2, area.width - w - clearance));
    el.classList.toggle("above", above);
    el.classList.toggle("below", !above);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.setProperty("--ax", `${Math.min(Math.max(px - left, 20), w - 20)}px`);
    const outside = px < -10 || px > area.width + 10 || py < -10 || py > area.height + 10;
    el.style.visibility = outside ? "hidden" : "";
  }, [towns, phone, size]);

  const applyView = useCallback(
    (next: Bounds) => {
      const area = size();
      if (!svg.current || !area.width || !area.height) return;
      view.current = next;
      const [x0, y0, x1, y1] = next;
      svg.current.setAttribute("viewBox", `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`);
      const unit = degreesPerPixel(next, area);
      svg.current.querySelectorAll<SVGCircleElement>("circle[data-px]").forEach((circle) => {
        circle.setAttribute("r", String(Number(circle.dataset.px) * unit));
      });
      placeCard();
    },
    [size, placeCard],
  );

  const setView = useCallback(
    (target: Bounds, animate = true) => {
      const area = size();
      if (!area.width || !area.height) return;
      const to = clampView(fitAspect(target, area), area);
      const from = view.current;
      const instant = !animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = performance.now();
      cancelAnimationFrame(animation.current);
      const step = (time: number) => {
        const progress = instant ? 1 : Math.min(1, (time - start) / VIEW_ANIMATION_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        const at = (i: number) => from[i] + (to[i] - from[i]) * eased;
        applyView([at(0), at(1), at(2), at(3)]);
        if (progress < 1) animation.current = requestAnimationFrame(step);
      };
      animation.current = requestAnimationFrame(step);
    },
    [size, applyView],
  );

  // Bubble radii and the card follow every render, since React draws them without knowing the zoom.
  useLayoutEffect(() => applyView(view.current));

  const regionKey = `${region}|${regionPlaces.length}`;
  const fitted = useRef("");
  const fitRegion = useCallback(
    (animate: boolean) => {
      fitted.current = regionKey;
      regionView.current = regionBounds(regionPlaces);
      setView(regionView.current, animate);
    },
    [regionKey, regionPlaces, setView],
  );

  useEffect(() => {
    if (!busy && fitted.current !== regionKey) fitRegion(fitted.current !== "");
  }, [busy, regionKey, fitRegion]);

  // The observer outlives renders, so it reaches the latest view functions through a ref.
  const viewActions = useRef({ setView, applyView });
  useLayoutEffect(() => {
    viewActions.current = { setView, applyView };
  });

  // The map may start hidden (the list comes first on phones): it fits its region once it has a size.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let wasEmpty = true;
    const observer = new ResizeObserver(() => {
      const area = size();
      if (!area.width || !area.height) {
        wasEmpty = true;
        return;
      }
      if (wasEmpty) viewActions.current.setView(regionView.current, false);
      else viewActions.current.applyView(clampView(fitAspect(view.current, area), area));
      wasEmpty = false;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [size]);

  // A chosen town is brought into view with room for its card.
  useEffect(() => {
    if (!chosen) return;
    const area = size();
    if (!area.width) return;
    const width = Math.min(view.current[2] - view.current[0], FOCUS_SPAN);
    const unit = width / area.width;
    const height = area.height * unit;
    const r = radius(chosen.items.length);
    const cardHeight = card.current?.offsetHeight || 220;
    const py = phone
      ? Math.max(r + 16, (area.height - cardHeight - 8) / 2)
      : Math.min(area.height - r - 16, cardHeight + r + 30);
    const cy = chosen.latitude + (py - area.height / 2) * unit;
    setView([chosen.longitude - width / 2, cy - height / 2, chosen.longitude + width / 2, cy + height / 2]);
    if (focusCard.current) card.current?.focus({ preventScroll: true });
    focusCard.current = false;
    // Only when another town is chosen, not when its results change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen?.key]);

  // Closing the card hands focus back to its bubble, so keyboard users keep their place on the map.
  const closeCard = useCallback(() => {
    if (!selected) return;
    onSelect(null);
    svg.current?.querySelector<SVGElement>(`[data-town="${CSS.escape(selected)}"]`)?.focus({ preventScroll: true });
  }, [selected, onSelect]);

  useEffect(() => {
    if (!selected) return;
    const close = (event: globalThis.KeyboardEvent) => {
      // An Escape that closed a suggestion list, or that was typed in a field, is not meant for the map.
      const target = event.target as Element | null;
      if (event.key !== "Escape" || event.defaultPrevented || target?.closest("input, select, textarea")) return;
      if (card.current?.contains(document.activeElement)) closeCard();
      else onSelect(null);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [selected, onSelect, closeCard]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(event.deltaY * (event.deltaMode ? WHEEL_PER_LINE : WHEEL_PER_PIXEL));
      cancelAnimationFrame(animation.current);
      applyView(zoomAt(view.current, size(), event.clientX - rect.left, event.clientY - rect.top, factor));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [applyView, size]);

  useEffect(() => () => cancelAnimationFrame(animation.current), []);

  const local = (event: PointerEvent | MouseEvent): [number, number] => {
    const rect = svg.current!.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, local(event));
    const town = (event.target as Element).closest<SVGElement>("[data-town]")?.dataset.town ?? null;
    gesture.current = { moved: false, town: pointers.current.size === 1 ? town : null };
    event.currentTarget.classList.add("grabbing");
    setTip(null);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const now = local(event);
    cancelAnimationFrame(animation.current);
    if (pointers.current.size === 1) {
      const [dx, dy] = [now[0] - previous[0], now[1] - previous[1]];
      if (!gesture.current.moved && Math.hypot(dx, dy) < MOVE_THRESHOLD_PX) return;
      gesture.current.moved = true;
      pointers.current.set(event.pointerId, now);
      applyView(panBy(view.current, size(), dx, dy));
      return;
    }
    const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (!other) return;
    const before = Math.hypot(previous[0] - other[0], previous[1] - other[1]);
    const after = Math.hypot(now[0] - other[0], now[1] - other[1]);
    gesture.current.moved = true;
    pointers.current.set(event.pointerId, now);
    if (before > 0 && after > 0) {
      applyView(zoomAt(view.current, size(), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2, before / after));
    }
  };

  const onPointerEnd = (event: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    if (!pointers.current.size) event.currentTarget.classList.remove("grabbing");
    if (event.type === "pointerup") tapped.current = gesture.current.moved ? null : gesture.current.town;
    if (!pointers.current.size) gesture.current = { moved: false, town: null };
  };

  // A tap, a click or a screen reader's activation, which clicks the bubble itself, all choose the town.
  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const town = (event.target as Element).closest<SVGElement>("[data-town]")?.dataset.town ?? tapped.current;
    tapped.current = null;
    if (town) onSelect(town);
  };

  // A bubble reached with Tab outside the view is brought into it.
  const reveal = (town: MapTown) => {
    onHover(town.key);
    const area = size();
    const [x, y] = toPixels(view.current, area, town);
    if (x >= 0 && y >= 0 && x <= area.width && y <= area.height) return;
    const [x0, y0, x1, y1] = view.current;
    const [w, h] = [x1 - x0, y1 - y0];
    setView([town.longitude - w / 2, town.latitude - h / 2, town.longitude + w / 2, town.latitude + h / 2]);
  };

  const zoomBy = (factor: number) => {
    const area = size();
    setView(zoomAt(view.current, area, area.width / 2, area.height / 2, factor));
  };

  const onBubbleKey = (event: KeyboardEvent<SVGCircleElement>, key: string) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    focusCard.current = key !== selected;
    onSelect(key);
  };

  const showTip = (town: MapTown | null, target?: SVGCircleElement) => {
    onHover(town?.key ?? null);
    if (!town || !target || pointers.current.size || town.key === selected || !box.current) {
      setTip(null);
      return;
    }
    const circle = target.getBoundingClientRect();
    const area = box.current.getBoundingClientRect();
    const x = Math.min(Math.max(circle.left + circle.width / 2 - area.left, 70), area.width - 70);
    setTip({ key: town.key, x, y: circle.top - area.top });
  };

  const countText = (count: number) => countLabel(kind, count, lang, "town");
  const tipTown = tip && towns.find((town) => town.key === tip.key);
  const shown = phone && short ? 1 : 2;

  return (
    <aside className="map-card" aria-labelledby={titleId}>
      <div className="map-head">
        <span id={titleId}>{t("mapTitle")}</span>
        <small>
          {busy || !towns.length
            ? ""
            : towns.length === 1
              ? t("mapSubOne")
              : t("mapSubOpen", { n: formatInt(towns.length, lang) })}
        </small>
      </div>
      <div className="map-box" ref={box}>
        <svg
          ref={svg}
          viewBox={`${MAINLAND[0]} ${-MAINLAND[3]} ${MAINLAND[2] - MAINLAND[0]} ${MAINLAND[3] - MAINLAND[1]}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-labelledby={titleId}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onClick={onClick}
          onDoubleClick={(event) => {
            const [x, y] = local(event);
            setView(zoomAt(view.current, size(), x, y, DOUBLE_CLICK_ZOOM));
          }}
        >
          <g aria-hidden="true">
            {Array.isArray(shapes) &&
              shapes.map((d) => <path key={d.name} className={d.name === region ? "dept on" : "dept"} d={d.d} />)}
          </g>
          {lit && (
            <circle
              className={`ring ${lit.level}`}
              cx={lit.longitude}
              cy={-lit.latitude}
              data-px={radius(lit.items.length)}
              aria-hidden="true"
            />
          )}
          {/* A new set of towns remounts the group, so the bubbles pop in again. */}
          <g key={towns.map((town) => town.key).join()} className="bubs" onPointerLeave={() => showTip(null)}>
            {towns.map((town, k) => (
              <circle
                key={town.key}
                className={[
                  "bub",
                  town.level,
                  selected && selected !== town.key ? "dim" : "",
                  lit?.key === town.key ? "hl" : "",
                ].join(" ")}
                style={cssVars({ k: Math.floor((k * POP_STEPS) / Math.max(towns.length, POP_STEPS)) })}
                cx={town.longitude}
                cy={-town.latitude}
                data-px={radius(town.items.length)}
                data-town={town.key}
                tabIndex={0}
                role="button"
                aria-pressed={selected === town.key}
                aria-label={`${town.name}, ${countText(town.items.length)}, ${t(LEVEL_LABELS[town.level])}`}
                onPointerEnter={(event) => showTip(town, event.currentTarget)}
                onFocus={() => reveal(town)}
                onBlur={() => onHover(null)}
                onKeyDown={(event) => onBubbleKey(event, town.key)}
              />
            ))}
          </g>
        </svg>
        {shapes === "loading" || (busy && shapes !== "error") ? (
          <div className="map-msg loading">
            <span>{t("mapLoading")}</span>
          </div>
        ) : shapes === "error" ? (
          <div className="map-msg">{t("mapError")}</div>
        ) : townsMissing ? (
          <div className="map-msg note">{t("mapNoTowns")}</div>
        ) : (
          !towns.length && nationalCount > 0 && <div className="map-msg note">{t("mapOnlyNational")}</div>
        )}
        {tipTown && tip && (
          <div className="map-tip" style={{ left: tip.x, top: tip.y }} aria-hidden="true">
            <b>{tipTown.name}</b>
            {countText(tipTown.items.length)}
          </div>
        )}
        <div className="map-ctrl" role="group" aria-label={t("mapZoom")}>
          <button type="button" aria-label={t("zoomIn")} title={t("zoomIn")} onClick={() => zoomBy(ZOOM_STEP)}>
            +
          </button>
          <button type="button" aria-label={t("zoomOut")} title={t("zoomOut")} onClick={() => zoomBy(1 / ZOOM_STEP)}>
            −
          </button>
          <button type="button" aria-label={t("zoomFit")} title={t("zoomFit")} onClick={() => fitRegion(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </button>
        </div>
        {chosen && (
          <div
            ref={card}
            key={chosen.key}
            className={phone ? "pop in sheet" : "pop in"}
            role="dialog"
            aria-label={chosen.name}
            tabIndex={-1}
            data-town={chosen.key}
          >
            <button type="button" className="pop-x" aria-label={t("close")} onClick={closeCard}>
              <span aria-hidden="true">×</span>
            </button>
            <div className="pop-h">
              <b>{chosen.name}</b>
              <span>
                <small>{countText(chosen.items.length)}</small>
                <span className={`pill lvl ${chosen.level}`}>{t(LEVEL_LABELS[chosen.level])}</span>
              </span>
            </div>
            <ul>
              {chosen.items.slice(0, shown).map((p) => {
                const body = (
                  <>
                    <span className="pop-n">{p.name ?? (p.kind === "open" ? p.reference : null)}</span>
                    <span className="pop-m">
                      <em>{p.price === null ? t("valueUnknown") : formatCop(p.price, lang)}</em>
                      {now && ` · ${whenLabel(p, now, lang)}`}
                    </span>
                  </>
                );
                return (
                  <li key={p.id}>
                    {p.kind === "open" && p.url ? (
                      <a href={p.url} target="_blank" rel="noopener noreferrer">
                        {body}
                        <span className="visually-hidden"> {t("newTab")}</span>
                      </a>
                    ) : (
                      <div>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            {onShowList && (
              <button type="button" className="btn sm" onClick={onShowList}>
                {chosen.items.length > shown
                  ? t("popAll", { n: formatInt(chosen.items.length, lang) })
                  : t("popList")}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="map-legend">
        <span>
          <i className="low" />
          {t("lvlLow")}
        </span>
        <span>
          <i className="some" />
          {t("lvlSome")}
        </span>
        <span>
          <i className="high" />
          {t("lvlHigh")}
        </span>
        <span>
          <i className="insufficient" />
          {t("lvlNa")}
        </span>
        <span className="size">
          <i>
            <b style={{ width: 6, height: 6 }} />
            <b style={{ width: 10, height: 10 }} />
            <b style={{ width: 14, height: 14 }} />
          </i>
          {t("legendSize")}
        </span>
        {nationalCount > 0 && <span className="nat-note">{t("mapNationalNote")}</span>}
      </div>
    </aside>
  );
}
