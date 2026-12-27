import { describe, expect, it } from "vitest";
import { parseQuery, queryToSearch } from "@/lib/results";
import { profileToQuery, queryToProfile } from "./search-profile";

const ofUrl = (search: string) => parseQuery(new URLSearchParams(search));

describe("search profile", () => {
  it("keeps the category, region, amount and low competition of a search, not its order or tab", () => {
    expect(queryToProfile(ofUrl("c=471318&r=Valle del Cauca&a=s&competencia=poca&orden=valor&tab=planeadas"))).toEqual({
      category: "471318",
      region: "Valle del Cauca",
      amount: "s",
      lowOnly: true,
    });
  });

  it("is no profile without a category, even when words were typed", () => {
    expect(queryToProfile(ofUrl("r=Antioquia"))).toBeNull();
    expect(queryToProfile(ofUrl("q=aseo"))).toBeNull();
  });

  it("opens the search with the profile applied", () => {
    const profile = { category: "471318", region: "Valle del Cauca", amount: "s", lowOnly: true } as const;
    expect(queryToSearch(profileToQuery(profile))).toBe("?c=471318&r=Valle+del+Cauca&a=s&competencia=poca");
    const anywhere = { category: "432115", region: "", amount: "", lowOnly: false } as const;
    expect(queryToSearch(profileToQuery(anywhere))).toBe("?c=432115");
  });
});
