import type { Lang } from "@/i18n/lang";
import type { Category } from "./categories-file";
import { normalize, searchWords } from "./text";

export function categoryName(category: Pick<Category, "es" | "en">, lang: Lang): string {
  return lang === "en" ? category.en : category.es;
}

// Every category with its names and synonyms in both languages, normalized once rather than on each keystroke.
type Indexed = { category: Category; words: string[]; phrases: string[] };
export type CategoryIndex = Indexed[];

export function indexCategories(categories: Category[]): CategoryIndex {
  return categories.map((category) => {
    const phrases = [category.es, category.en, ...category.synonyms].map(normalize);
    return { category, phrases, words: phrases.flatMap(searchWords) };
  });
}

// A typed word matches the start of a word in the category, so suggestions follow the typing; a plural typed for a
// singular name ("combustibles" for "combustible") matches too.
function matchesWord(typed: string, words: string[]): boolean {
  const singular = typed.length > 4 ? typed.replace(/e?s$/, "") : typed;
  return words.some((word) => word.startsWith(typed) || word.startsWith(singular));
}

export function suggestCategories(index: CategoryIndex, text: string, limit = 8): Category[] {
  const typed = searchWords(text);
  if (!typed.length) return [];
  const whole = typed.join(" ");
  return index
    .filter(({ words }) => typed.every((word) => matchesWord(word, words)))
    .map((entry) => ({ entry, exact: entry.phrases.includes(whole) }))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.entry.category.openCount - a.entry.category.openCount)
    .slice(0, limit)
    .map(({ entry }) => entry.category);
}
