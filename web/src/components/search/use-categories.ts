import { useEffect, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { type CategoryIndex, categoryName, indexCategories } from "@/lib/categories";
import { CATEGORIES_URL, type CategoriesFile, type Category, decodeCategories } from "@/lib/categories-file";

type Catalogue = { categories: Category[]; index: CategoryIndex };

// One download and one index per page, shared by every search field, and only once a field needs them. Keeping the
// result lets a field remounted after a search show the chosen name on its first paint.
let loaded: Catalogue | null = null;
let pending: Promise<Catalogue> | null = null;

export function loadCatalogue(): Promise<Catalogue> {
  pending ??= fetch(CATEGORIES_URL)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Categories: HTTP ${response.status}`);
      // null until the first daily load reaches this deployment.
      const file = (await response.json()) as CategoriesFile | null;
      if (!file) throw new Error("Categories: no load yet");
      const categories = decodeCategories(file);
      loaded = { categories, index: indexCategories(categories) };
      return loaded;
    })
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });
  return pending;
}

// Without the catalogue the search still works on process names, and a chosen category is named by its code, so a
// failed download only logs.
export function useCategories(enabled: boolean): Catalogue | { categories: null; index: null } {
  const [catalogue, setCatalogue] = useState(loaded);

  useEffect(() => {
    if (!enabled || catalogue) return;
    let current = true;
    loadCatalogue()
      .then((result) => current && setCatalogue(result))
      .catch((error: unknown) => console.error(error));
    return () => {
      current = false;
    };
  }, [enabled, catalogue]);

  return catalogue ?? { categories: null, index: null };
}

export function categoryLabel(code: string, categories: Category[] | null, lang: Lang): string {
  const category = categories?.find((c) => c.code === code);
  return category ? categoryName(category, lang) : translator(lang)("categoryCode", { code });
}
