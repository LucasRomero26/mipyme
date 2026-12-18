export const CATEGORIES_URL = "/api/categories";

// A UNSPSC class as the catalogue stores it: names in both languages, hand-written synonyms in both languages and
// how many open processes carry it.
export type Category = { code: string; es: string; en: string; synonyms: string[]; openCount: number };

// Synonyms travel joined, since none of them contains the separator.
type CategoryRow = [code: string, es: string, en: string, synonyms: string, openCount: number];
const SEPARATOR = ";";

export type CategoriesFile = { categories: CategoryRow[] };

export function encodeCategories(categories: Category[]): CategoriesFile {
  return { categories: categories.map((c) => [c.code, c.es, c.en, c.synonyms.join(SEPARATOR), c.openCount]) };
}

export function decodeCategories(file: CategoriesFile): Category[] {
  return file.categories.map(([code, es, en, synonyms, openCount]) => ({
    code,
    es,
    en,
    synonyms: synonyms ? synonyms.split(SEPARATOR) : [],
    openCount,
  }));
}
