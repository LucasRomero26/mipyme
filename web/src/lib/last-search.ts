// Lets a detail page return to the search the visitor came from, as they left it.
const SEARCH_KEY = "mipyme-search";
const FROM_RESULTS_KEY = "mipyme-from-results";

// Session storage can be unavailable (privacy modes); the detail page then links to a fresh search.
function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberSearch(search: string): void {
  storage()?.setItem(SEARCH_KEY, search);
}

export function lastSearch(): string {
  return storage()?.getItem(SEARCH_KEY) ?? "";
}

// Set when a result opens its detail page, so going back can reuse the browser's history and scroll position.
export function markOpenedFromResults(path: string): void {
  storage()?.setItem(FROM_RESULTS_KEY, path);
}

export function openedFromResults(path: string): boolean {
  return storage()?.getItem(FROM_RESULTS_KEY) === path;
}
