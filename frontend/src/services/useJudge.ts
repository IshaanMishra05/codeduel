import { useEffect, useState } from "react";
import client from "./api";

export function useJudge(enabled = true) {
  const [languages, setLanguages] = useState<string[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { data } = await client.get<{ languages: string[] }>(
          "/arena/languages",
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) setLanguages(data.languages);
      } catch {
        if (!controller.signal.aborted) setLanguages([]);
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [enabled]);
  return languages;
}
export function displayLanguage(key: string) {
  return key === "cpp"
    ? "C++"
    : key === "java"
      ? "Java"
      : key === "python"
        ? "Python"
        : key;
}
