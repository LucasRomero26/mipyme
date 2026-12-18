import { describe, expect, it } from "vitest";
import { isPlannedPurchaseId, mailHref, telHref } from "./plan-contact";

describe("mailHref", () => {
  it("links an address with the purchase as the subject", () => {
    expect(mailHref("compras@entidad.gov.co", "Compra de papel")).toBe("mailto:compras@entidad.gov.co?subject=Compra%20de%20papel");
  });

  it("leaves out the subject when the purchase has no description", () => {
    expect(mailHref("compras@entidad.gov.co", null)).toBe("mailto:compras@entidad.gov.co");
  });

  it("does not link text that is not an address", () => {
    expect(mailHref("Oficina de compras", null)).toBeNull();
  });
});

describe("telHref", () => {
  it("dials the number and drops the extension", () => {
    expect(telHref("6022280000 105")).toBe("tel:6022280000");
  });

  it("joins the groups of a spaced number, keeping a leading plus", () => {
    expect(telHref("+57 (602) 228-0000")).toBe("tel:+576022280000");
    expect(telHref("602-228-0000")).toBe("tel:6022280000");
  });

  it("does not link a number too short to dial", () => {
    expect(telHref("105")).toBeNull();
  });
});

describe("isPlannedPurchaseId", () => {
  it("accepts planned purchase ids and refuses anything that could change the query", () => {
    expect(isPlannedPurchaseId("MarketplaceCO1662313085")).toBe(true);
    expect(isPlannedPurchaseId("PAA.9000001")).toBe(true);
    expect(isPlannedPurchaseId("x' OR '1'='1")).toBe(false);
  });
});
