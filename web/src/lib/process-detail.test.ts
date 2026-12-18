import { describe, expect, it } from "vitest";
import { closingParts, formatDay } from "./format";
import { durationLabel, findProcess, peopleOn } from "./process-detail";
import type { OpenProcess } from "./open-processes-file";
import { processPath } from "./routes";

const process = (id: string) => ({ id }) as OpenProcess;

describe("the process detail", () => {
  it("has a path per language that avoids dots and finds its process again", () => {
    expect(processPath("es", "CO1.REQ.123")).toBe("/proceso/CO1-REQ-123");
    expect(processPath("en", "CO1.REQ.123")).toBe("/en/proceso/CO1-REQ-123");
    const processes = [process("CO1.REQ.1"), process("CO1.REQ.123")];
    expect(findProcess(processes, "CO1-REQ-123")?.id).toBe("CO1.REQ.123");
    expect(findProcess(processes, "CO1-REQ-999")).toBeNull();
  });

  it("names the duration in its unit, singular or plural, or says it was not given", () => {
    expect(durationLabel([3, "month"], "es")).toBe("3 meses");
    expect(durationLabel([1, "month"], "en")).toBe("1 month");
    expect(durationLabel([45, "day"], "en")).toBe("45 days");
    expect(durationLabel([2, "year"], "es")).toBe("2 años");
    expect(durationLabel(null, "es")).toBe("Sin dato");
  });

  it("gives the closing day and time in Bogotá", () => {
    // 2:00 a.m. UTC on 23 December is still the evening of the 22nd in Bogotá.
    const [day, when] = closingParts("2026-12-23T02:00:00Z", "es");
    expect(day).toBe("22 de diciembre");
    expect(when).toMatch(/^Martes, 9:00/);
    expect(closingParts("2026-12-23T02:00:00Z", "en")[0]).toBe("December 22");
  });

  it("writes the published day without shifting it by the time zone", () => {
    expect(formatDay("2026-12-01", "es")).toBe("1 de diciembre de 2026");
    expect(formatDay("2026-12-01", "en")).toBe("December 1, 2026");
  });

  it("draws one person per usual bidder, at least one and at most five", () => {
    expect([peopleOn(1), peopleOn(2.5), peopleOn(4), peopleOn(9), peopleOn(0.5)]).toEqual([1, 3, 4, 5, 1]);
  });
});
