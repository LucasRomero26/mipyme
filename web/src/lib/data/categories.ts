import { unstable_cache } from "next/cache";
import { type CategoriesFile, type Category, encodeCategories } from "../categories-file";
import { DAILY_TAG } from "./landing";
import { readRows } from "./source";

async function readCategoriesFile(): Promise<CategoriesFile | null> {
  const categories = await readRows<Category>(
    "categories",
    `select code, name_es as es, name_en as en, synonyms, open_count as "openCount"
       from public.categories
      order by code`,
  );
  return categories && encodeCategories(categories);
}

export const getCategoriesFile = unstable_cache(readCategoriesFile, ["categories"], { tags: [DAILY_TAG] });
