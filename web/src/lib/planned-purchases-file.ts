import { decodeEntities, type Entity, type EntityRow, indexEntities, type Method } from "./open-processes-file";

export const plannedPurchasesUrl = (sector: string) => `/api/planned-purchases/${sector}`;

// A UNSPSC sector: the first two digits of a category's code.
export const isSector = (value: string) => /^\d{2}$/.test(value);

export type PlannedPurchase = {
  id: string;
  name: string | null;
  entity: Entity;
  city: string | null;
  method: Method;
  // Every 8-digit code the item lists.
  categories: string[];
  price: number | null;
  // The month the process is expected to open, as YYYY-MM.
  month: string;
};

type PlannedPurchaseRow = [
  id: string,
  name: string | null,
  entity: number,
  city: string | null,
  method: Method,
  categories: string[],
  price: number | null,
  month: string,
];

export type PlannedPurchasesFile = { updatedAt: string | null; entities: EntityRow[]; items: PlannedPurchaseRow[] };

// A planned purchase as stored, naming its entity by code.
export type PlannedPurchaseRecord = Omit<PlannedPurchase, "entity"> & { entityCode: string };

export function encodePlannedPurchases(
  updatedAt: string | null,
  entities: Entity[],
  items: PlannedPurchaseRecord[],
): PlannedPurchasesFile {
  const { rows, index } = indexEntities(
    entities,
    items.map((p) => p.entityCode),
  );
  return {
    updatedAt,
    entities: rows,
    items: items.flatMap((p) => {
      const entity = index.get(p.entityCode);
      return entity === undefined
        ? []
        : [[p.id, p.name, entity, p.city, p.method, p.categories, p.price, p.month] satisfies PlannedPurchaseRow];
    }),
  };
}

export function decodePlannedPurchases(file: PlannedPurchasesFile): PlannedPurchase[] {
  const entities = decodeEntities(file.entities);
  return file.items.map(([id, name, entity, city, method, categories, price, month]) => ({
    id,
    name,
    entity: entities[entity],
    city,
    method,
    categories,
    price,
    month,
  }));
}
