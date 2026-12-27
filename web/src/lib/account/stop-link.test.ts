import { describe, expect, it } from "vitest";
import { isStopLinkSigned } from "./stop-link";

// Computed with openssl; the ETL's tests expect the same one.
const SECRET = "0123456789abcdef0123456789abcdef";
const SIGNATURE = "MvOOYiJy5_zVOVWGgwCShwYIHz9yngrkxnVy6u-9Bwc";

describe("isStopLinkSigned", () => {
  it("accepts the signature the ETL writes", () => {
    expect(isStopLinkSigned("user-1", SIGNATURE, SECRET)).toBe(true);
  });

  it("refuses another account's signature, a changed one, a cut one and none", () => {
    expect(isStopLinkSigned("user-2", SIGNATURE, SECRET)).toBe(false);
    expect(isStopLinkSigned("user-1", SIGNATURE.replace(/^./, "_"), SECRET)).toBe(false);
    expect(isStopLinkSigned("user-1", SIGNATURE.slice(0, -1), SECRET)).toBe(false);
    expect(isStopLinkSigned("user-1", "", SECRET)).toBe(false);
  });

  it("refuses a signature made with another secret", () => {
    expect(isStopLinkSigned("user-1", SIGNATURE, SECRET.replace("0", "1"))).toBe(false);
  });
});
