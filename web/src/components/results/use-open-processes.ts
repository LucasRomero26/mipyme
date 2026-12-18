import { useEffect, useState } from "react";
import { decodeOpenProcesses, OPEN_PROCESSES_URL, type OpenProcess, type OpenProcessesFile } from "@/lib/open-processes-file";

type Loaded = { status: "loading" } | { status: "error" } | { status: "ready"; processes: OpenProcess[]; updatedAt: string | null };

export function useOpenProcesses(enabled: boolean): Loaded & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch(OPEN_PROCESSES_URL, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Open processes: HTTP ${response.status}`);
        // null until the first daily load reaches this deployment.
        const file = (await response.json()) as OpenProcessesFile | null;
        if (!file) throw new Error("Open processes: no load yet");
        setLoaded({ status: "ready", processes: decodeOpenProcesses(file), updatedAt: file.updatedAt });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setLoaded({ status: "error" });
      });
    return () => controller.abort();
  }, [enabled, attempt]);

  const retry = () => {
    setLoaded({ status: "loading" });
    setAttempt((n) => n + 1);
  };
  return { ...loaded, retry };
}
