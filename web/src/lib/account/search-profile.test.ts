import { describe, expect, it } from "vitest";
import { parseQuery, queryToSearch } from "@/lib/results";
import { filterSearch, isProfileSearch, profileToQuery, queryToProfile } from "./search-profile";

const ofUrl = (search: string) => parseQuery(new URLSearchParams(search));

describe("search profile", () => {
  it("keeps the category, region, amount and low competition of a search, not its order or tab", () => {
    expect(queryToProfile(ofUrl("c=471318&r=Valle del Cauca&a=s&competencia=poca&orden=valor&tab=planeadas"), true)).toEqual({
      category: "471318",
      region: "Valle del Cauca",
      amount: "s",
      lowOnly: true,
      alerts: true,
    });
  });

  it("is no profile without a category, even when words were typed", () => {
    expect(queryToProfile(ofUrl("r=Antioquia"), true)).toBeNull();
    expect(queryToProfile(ofUrl("q=aseo"), true)).toBeNull();
  });

  it("carries a search's filters to the profile form, typed words included, without its order or tab", () => {
    expect(filterSearch(ofUrl("q=aseo&r=Antioquia&orden=valor&tab=planeadas"))).toBe("?q=aseo&r=Antioquia");
    expect(filterSearch(ofUrl(""))).toBe("");
  });

  it("knows a search that is the profile's own, whatever its order or tab", () => {
    const profile = { category: "471318", region: "Antioquia", amount: "", lowOnly: false, alerts: false } as const;
    expect(isProfileSearch(ofUrl("c=471318&r=Antioquia&orden=valor&tab=planeadas"), profile)).toBe(true);
    expect(isProfileSearch(ofUrl("c=471318"), profile)).toBe(false);
    expect(isProfileSearch(ofUrl("c=471318&r=Antioquia&competencia=poca"), profile)).toBe(false);
  });

  it("opens the search with the profile applied", () => {
    const profile = { category: "471318", region: "Valle del Cauca", amount: "s", lowOnly: true, alerts: false } as const;
    expect(queryToSearch(profileToQuery(profile))).toBe("?c=471318&r=Valle+del+Cauca&a=s&competencia=poca");
    const anywhere = { category: "432115", region: "", amount: "", lowOnly: false, alerts: false } as const;
    expect(queryToSearch(profileToQuery(anywhere))).toBe("?c=432115");
  });
});
