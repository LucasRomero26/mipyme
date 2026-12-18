import { describe, expect, it } from "vitest";
import type { Entity } from "./open-processes-file";
import { decodePlannedPurchases, encodePlannedPurchases, isSector, type PlannedPurchaseRecord } from "./planned-purchases-file";

const buga: Entity = { code: "1", name: "Alcaldía de Buga", department: "Valle del Cauca", national: false };
const other: Entity = { code: "2", name: "Gobernación", department: "Antioquia", national: false };
const record: PlannedPurchaseRecord = {
  id: "PAA.1",
  name: "Compra de insumos de aseo",
  entityCode: "1",
  city: "Buga",
  method: "minima_cuantia",
  categories: ["47131700"],
  price: 30_000_000,
  month: "2027-02",
};

describe("planned purchases file", () => {
  it("round-trips items and lists only the entities they name", () => {
    const file = encodePlannedPurchases("2026-12-18T10:00:00Z", [buga, other], [record]);
    expect(file.entities).toHaveLength(1);
    const { entityCode, ...rest } = record;
    expect(decodePlannedPurchases(file)).toEqual([{ ...rest, entity: buga }]);
    expect(entityCode).toBe("1");
  });

  it("accepts only two-digit sectors", () => {
    expect(["47", "4", "471", "4a", "../x"].map(isSector)).toEqual([true, false, false, false, false]);
  });
});
