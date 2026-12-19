"use client";

import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { EMPTY_FIGURES, type Figures, SHARE_BINS, SHARE_COLORS, shareColor } from "@/lib/citizen";
import { cssVars } from "@/lib/css-vars";
import { animateProgress } from "@/lib/ease";
import { formatInt, formatPercent } from "@/lib/format";
import { type Bounds, degreesPerPixel, fitAspect, MAINLAND, type Size } from "@/lib/map-view";
import { BackIcon } from "../icons";

type Department = { name: string; d: string };
type Shapes = Department[] | "loading" | "error";
type Tip = { name: string; figures: Figures; x: number; y: number };

export type CitizenMapTown = { townIndex: number; city: string; latitude: number; longitude: number; figures: Figures };

const VIEW_ANIMATION_MS = 650;
const COUNTRY_PADDING = 0.02;
const DEPARTMENT_PADDING = 0.12;
// The tooltip keeps this far from the map's edges and from the pointer.
const TIP_MARGIN_PX = 8;
const TIP_GAP_PX = 14;
// About 130 km: a small department is still shown with some of its surroundings.
const MIN_SPAN = 1.2;
// The bubbles pop in over at most this many stagger steps.
const POP_STEPS = 20;

// Bubble radius in screen pixels, growing with the square root of the contracts so area tracks the count.
const radius = (contracts: number) => Math.min(24, 6 + 3.4 * Math.sqrt(contracts / 12));

const fillOf = (figures: Figures) => (figures.share === null ? null : shareColor(figures.share));

type Props = {
  lang: Lang;
  department: string;
  // Per department, null while the figures load or when they failed.
  departments: Map<string, Figures> | null;
  // The chosen department's towns that can be placed.
  towns: CitizenMapTown[];
  onSelect: (department: string) => void;
  // A tapped town opens its row in the ranking.
  onTown: (townIndex: number) => void;
};

export function CitizenMap({ lang, department, departments, towns, onSelect, onTown }: Props) {
  const t = translator(lang);
  const hatch = useId();
  const [shapes, setShapes] = useState<Shapes>("loading");
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const tipBox = useRef<HTMLDivElement>(null);
  const view = useRef<Bounds | null>(null);
  const cancelAnimation = useRef(() => {});

  useEffect(() => {
    import("../map/departments.json").then(
      (module) => setShapes(module.default),
      () => setShapes("error"),
    );
  }, []);

  const size = useCallback((): Size => {
    const rect = box.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
  }, []);

  const applyView = useCallback(
    (next: Bounds) => {
      const area = size();
      if (!svg.current || !area.width) return;
      view.current = next;
      const [x0, y0, x1, y1] = next;
      svg.current.setAttribute("viewBox", `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`);
      const unit = degreesPerPixel(next, area);
      svg.current.querySelectorAll<SVGCircleElement>("circle[data-px]").forEach((circle) => {
        circle.setAttribute("r", String(Number(circle.dataset.px) * unit));
      });
      // The map draws in degrees; the hatching keeps 6 screen pixels between its lines at any zoom.
      svg.current.querySelector("pattern")?.setAttribute("patternTransform", `rotate(45) scale(${unit})`);
    },
    [size],
  );

  const targetView = useCallback((): Bounds => {
    const area = size();
    const paths = [...(svg.current?.querySelectorAll<SVGPathElement>("path.dept.sel") ?? [])];
    if (!department || !paths.length) return pad(fitAspect(MAINLAND, area), COUNTRY_PADDING);
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const path of paths) {
      const b = path.getBBox();
      [x0, x1] = [Math.min(x0, b.x), Math.max(x1, b.x + b.width)];
      [y0, y1] = [Math.min(y0, -(b.y + b.height)), Math.max(y1, -b.y)];
    }
    for (const town of towns) {
      [x0, x1] = [Math.min(x0, town.longitude), Math.max(x1, town.longitude)];
      [y0, y1] = [Math.min(y0, town.latitude), Math.max(y1, town.latitude)];
    }
    const grow = (a: number, b: number) =>
      b - a < MIN_SPAN ? [(a + b - MIN_SPAN) / 2, (a + b + MIN_SPAN) / 2] : [a, b];
    [x0, x1] = grow(x0, x1);
    [y0, y1] = grow(y0, y1);
    return pad(fitAspect([x0, y0, x1, y1], area), DEPARTMENT_PADDING);
  }, [department, towns, size]);

  const setView = useCallback(
    (target: Bounds, animate: boolean) => {
      const from = view.current;
      cancelAnimation.current();
      if (!from || !animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        applyView(target);
        return;
      }
      cancelAnimation.current = animateProgress(VIEW_ANIMATION_MS, (eased) => {
        const at = (i: number) => from[i] + (target[i] - from[i]) * eased;
        applyView([at(0), at(1), at(2), at(3)]);
      });
    },
    [applyView],
  );

  const ready = Array.isArray(shapes);
  // Bubble radii follow every render, since React draws them without knowing the view.
  useLayoutEffect(() => {
    if (view.current) applyView(view.current);
  });

  const fitted = useRef<string | null>(null);
  useEffect(() => {
    // The departments are drawn only once their figures arrive, and a department's view is fitted to its outline.
    if (!ready || !departments || fitted.current === department) return;
    setView(targetView(), fitted.current !== null);
    fitted.current = department;
  }, [ready, departments, department, targetView, setView]);

  // The observer outlives renders, so it reaches the latest view through a ref.
  const latest = useRef({ targetView, applyView });
  useLayoutEffect(() => {
    latest.current = { targetView, applyView };
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (view.current) latest.current.applyView(latest.current.targetView());
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => cancelAnimation.current(), []);

  // The tooltip sits above the pointer, or below it near the top, and never past the map's sides.
  useLayoutEffect(() => {
    const el = tipBox.current;
    const area = box.current?.getBoundingClientRect();
    if (!tip || !el || !area) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const left = Math.max(TIP_MARGIN_PX, Math.min(tip.x - w / 2, area.width - w - TIP_MARGIN_PX));
    const above = tip.y - TIP_GAP_PX - h >= TIP_MARGIN_PX;
    el.style.left = `${left}px`;
    el.style.top = `${above ? tip.y - TIP_GAP_PX - h : tip.y + TIP_GAP_PX}px`;
  }, [tip]);

  const tipLine = (figures: Figures) =>
    figures.share === null
      ? t("citTipNa", { n: formatInt(figures.contracts, lang) })
      : t("citTipLine", {
          p: formatPercent(figures.share, lang),
          n: formatInt(figures.contracts, lang),
        });

  const showTip = (name: string, figures: Figures, clientX: number, clientY: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setTip({ name, figures, x: clientX - rect.left, y: clientY - rect.top });
  };

  const targetOf = (el: EventTarget) => {
    const node = (el as Element).closest?.("[data-name]") as SVGElement | null;
    if (!node) return null;
    // Zoomed in, the departments are only the backdrop.
    if (department && node.classList.contains("dept")) return null;
    return node;
  };

  const figuresAt = (node: SVGElement): Figures | null => {
    if (node.classList.contains("town")) return towns[Number(node.dataset.k)]?.figures ?? null;
    return departments?.get(node.dataset.name!) ?? EMPTY_FIGURES;
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const node = targetOf(event.target);
    const figures = node && figuresAt(node);
    if (!node || !figures) return setTip(null);
    showTip(node.dataset.name!, figures, event.clientX, event.clientY);
  };

  const onFocus = (event: FocusEvent<SVGSVGElement>) => {
    const node = targetOf(event.target);
    const figures = node && figuresAt(node);
    if (!node || !figures) return;
    const r = node.getBoundingClientRect();
    showTip(node.dataset.name!, figures, r.left + r.width / 2, r.top + r.height / 2);
  };

  const activate = (target: EventTarget) => {
    const node = targetOf(target);
    if (node?.classList.contains("dept")) {
      setTip(null);
      onSelect(node.dataset.name!);
    } else if (node?.classList.contains("town")) {
      const town = towns[Number(node.dataset.k)];
      if (town) onTown(town.townIndex);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && department) {
      setTip(null);
      onSelect("");
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!targetOf(event.target)) return;
    event.preventDefault();
    activate(event.target);
  };

  const message = shapes === "error" ? t("citMapFailed") : !ready || !departments ? t("citMapLoading") : null;
  const label = department ? t("citMapDeptLabel", { d: department }) : t("citMapLabel");

  return (
    <div ref={box} className={department ? "map-box zoomed" : "map-box"} onKeyDown={onKeyDown}>
      <svg
        ref={svg}
        role="group"
        aria-label={label}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setTip(null)}
        onClick={(event) => activate(event.target)}
        onFocus={onFocus}
        onBlur={() => setTip(null)}
      >
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="#fff" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#8A99A8" strokeWidth="1.2" />
          </pattern>
        </defs>
        <g>
          {ready &&
            departments &&
            shapes.map((shape) => {
              const figures = departments.get(shape.name) ?? EMPTY_FIGURES;
              const selected = shape.name === department;
              const fill = department ? undefined : (fillOf(figures) ?? `url(#${hatch})`);
              return (
                <path
                  key={shape.name}
                  className={selected ? "dept sel" : "dept"}
                  d={shape.d}
                  data-name={shape.name}
                  style={fill ? { fill } : undefined}
                  tabIndex={department ? -1 : 0}
                  role={department ? undefined : "button"}
                  aria-label={department ? undefined : `${shape.name}: ${tipLine(figures)}`}
                />
              );
            })}
        </g>
        <g className="towns" key={department}>
          {ready &&
            department &&
            towns.map((town, k) => {
              const { figures } = town;
              const fill = fillOf(figures);
              return (
                <circle
                  key={town.city}
                  className={fill ? "town" : "town na"}
                  cx={town.longitude}
                  cy={-town.latitude}
                  r={0}
                  data-px={radius(figures.contracts).toFixed(1)}
                  data-k={k}
                  data-name={town.city}
                  style={{
                    ...cssVars({ k: Math.min(k, POP_STEPS) }),
                    fill: fill ?? `url(#${hatch})`,
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${town.city}: ${tipLine(figures)}`}
                />
              );
            })}
        </g>
      </svg>
      {department && (
        <button className="btn light sm map-back" type="button" onClick={() => onSelect("")}>
          <BackIcon />
          {t("citAllCountry")}
        </button>
      )}
      {message && <p className="map-msg">{message}</p>}
      {tip && (
        <div ref={tipBox} className="tip" aria-hidden="true">
          <b>{tip.name}</b>
          <span>{tipLine(tip.figures)}</span>
        </div>
      )}
    </div>
  );
}

function pad([x0, y0, x1, y1]: Bounds, by: number): Bounds {
  const [dx, dy] = [(x1 - x0) * by, (y1 - y0) * by];
  return [x0 - dx, y0 - dy, x1 + dx, y1 + dy];
}

export function Legend({ lang, department }: { lang: Lang; department: string }) {
  const t = translator(lang);
  return (
    <div className="legend">
      <div className="scale" aria-hidden="true">
        <span>{t("citLegendScale")}</span>
        <div className="scale-bar">
          {SHARE_COLORS.map((color) => (
            <i key={color} style={{ background: color }} />
          ))}
        </div>
        <div className="scale-lbl num">
          <span />
          {SHARE_BINS.map((bin) => (
            <span key={bin}>{formatPercent(bin, lang)}</span>
          ))}
        </div>
      </div>
      <span className="key">
        <i />
        {t("citLegendNa")}
      </span>
      {department && (
        <span className="key">
          <i className="dot" />
          <i className="dot" />
          {t("citLegendSize")}
        </span>
      )}
    </div>
  );
}
