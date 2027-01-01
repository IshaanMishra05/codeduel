import { useEffect, useState } from "react";
import client from "./api";

const names = new Map([
  ["python", "Python"],
  ["java", "Java"],
  ["cpp", "C++"],
]);

export function displayLanguage(key: string) {
  return names.get(key) ?? key;
}

type Availability = {
  status: "checking" | "ready" | "offline" | "unverified";
  languages: string[];
};

const checking: Availability = { status: "checking", languages: [] };
const unverified: Availability = { status: "unverified", languages: [] };

export function useJudge(enabled = true) {
  const [state, setState] = useState(checking);
  const [revision, setRevision] = useState(0);
  function refresh() {
    setState(checking);
    setRevision((value) => value + 1);
  }

  useEffect(() => {
    if (!enabled) {
      setState(checking);
      return;
    }
    let active: AbortController | undefined;
    function disconnect() {
      active?.abort();
      setState(unverified);
    }
    async function load() {
      active?.abort();
      const controller = new AbortController();
      active = controller;
      try {
        const { data } = await client.get<{ languages: unknown }>(
          "/arena/languages",
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const reported = data?.languages;
        if (!Array.isArray(reported)) return setState(unverified);
        const languages = [...names.keys()].filter((key) => reported.includes(key));
        setState({ status: languages.length ? "ready" : "offline", languages });
      } catch {
        if (!controller.signal.aborted) setState(unverified);
      }
    }
    function reconnect() {
      if (document.hidden) return;
      setState(checking);
      void load();
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      active?.abort();
      clearInterval(timer);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [enabled, revision]);
  return { ...state, refresh };
}
