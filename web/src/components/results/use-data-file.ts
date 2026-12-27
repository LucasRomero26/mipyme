import { useCallback, useEffect, useState } from "react";

export type DataFile<T> = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };

// Downloads one of the cached data files the ETL refreshes; a file is null until the first load reaches this
// deployment, which counts as an error so the page offers to retry. When the URL changes (another sector), the
// previous file's data is not shown while the new one loads.
export function useDataFile<F, T>(url: string, decode: (file: F) => T, enabled: boolean): DataFile<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ url: string; file: DataFile<T> } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
        const file = (await response.json()) as F | null;
        if (!file) throw new Error(`${url}: no load yet`);
        setLoaded({ url, file: { status: "ready", data: decode(file) } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setLoaded({ url, file: { status: "error" } });
      });
    return () => controller.abort();
    // decode is a module-level function, the same on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, enabled, attempt]);

  const retry = useCallback(() => {
    setLoaded(null);
    setAttempt((n) => n + 1);
  }, []);
  const current: DataFile<T> = loaded?.url === url ? loaded.file : { status: "loading" };
  return { ...current, retry };
}
