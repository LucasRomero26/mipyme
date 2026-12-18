"use client";

import type { Lang } from "@/i18n/lang";
import { decodeEntityIndicators, ENTITY_INDICATORS_URL, type Level } from "@/lib/entity-indicators-file";
import { isStale, WEEKLY_STALE_AFTER_MS } from "@/lib/freshness";
import type { Method } from "@/lib/open-processes-file";
import { findReferencePrice } from "@/lib/reference-price";
import { decodeSectorIndicators, sectorIndicatorsUrl, winnersKey } from "@/lib/sector-indicators-file";
import { useDataFile } from "../results/use-data-file";
import { categoryLabel, useCategories } from "../search/use-categories";
import { CompetitionCard, type Figures } from "./competition-card";
import { PriceCard, type PriceFigures, type ValueLabel } from "./price-card";
import { WinnersCard, type WinnersFigures } from "./winners-card";

type Subject = {
  entityCode: string;
  // The category (6 digits), or null when the item names none.
  category: string | null;
  method: Method;
  value: number | null;
};

// The entity's competition, then the category's competition, reference price and frequent winners, from the entity
// indicators and the sector's indicators file. Shared by both detail pages.
export function useIndicators({ entityCode, category, method }: Subject, now: Date | null) {
  const sector = category?.slice(0, 2) ?? "";
  const entities = useDataFile(ENTITY_INDICATORS_URL, decodeEntityIndicators, true);
  const sectorFile = useDataFile(sectorIndicatorsUrl(sector), decodeSectorIndicators, !!sector);
  const ready = sectorFile.status === "ready" ? sectorFile.data : null;
  const pending = sectorFile.status === "error" ? ({ status: "error" } as const) : ({ status: "loading" } as const);

  const entity: Figures =
    entities.status === "ready"
      ? { status: "ready", competition: entities.data.entities.get(entityCode) ?? null }
      : { status: entities.status };
  const categoryFigures: Figures | null = !category
    ? null
    : ready
      ? { status: "ready", competition: ready.categories.get(category) ?? null }
      : pending;
  const price: PriceFigures | null = !category
    ? null
    : ready
      ? { status: "ready", found: findReferencePrice(ready.prices, category, method) }
      : pending;
  const winners: WinnersFigures | null = !category
    ? null
    : ready
      ? { status: "ready", found: ready.winners.get(winnersKey(entityCode, category.slice(0, 4))) ?? null }
      : pending;
  const weeklyAt = entities.status === "ready" ? entities.data.updatedAt : null;
  // An entity with no awarded process on record shows the same pill as one with too few.
  const level: Level | null = entity.status === "ready" ? (entity.competition?.level ?? "insufficient") : null;

  return {
    entity,
    category: categoryFigures,
    price,
    winners,
    level,
    stale: !!weeklyAt && !!now && isStale(new Date(weeklyAt), now, WEEKLY_STALE_AFTER_MS),
    retryEntities: () => {
      if (entities.status === "error") entities.retry();
    },
    retrySector: sectorFile.retry,
  };
}

type Props = {
  lang: Lang;
  subject: Subject;
  indicators: ReturnType<typeof useIndicators>;
  valueLabel: ValueLabel;
};

export function IndicatorCards({ lang, subject, indicators: ind, valueLabel }: Props) {
  const { categories } = useCategories(!!subject.category);
  const name = subject.category ? categoryLabel(subject.category, categories, lang) : null;
  return (
    <>
      <CompetitionCard
        lang={lang}
        entity={ind.entity}
        category={ind.category && name ? { label: name, figures: ind.category } : null}
        stale={ind.stale}
        onRetry={() => {
          ind.retryEntities();
          if (ind.category?.status === "error") ind.retrySector();
        }}
      />
      {ind.price && name && (
        <PriceCard
          lang={lang}
          category={name}
          method={subject.method}
          value={subject.value}
          valueLabel={valueLabel}
          figures={ind.price}
          onRetry={ind.retrySector}
        />
      )}
      {ind.winners && name && <WinnersCard lang={lang} category={name} figures={ind.winners} onRetry={ind.retrySector} />}
    </>
  );
}
