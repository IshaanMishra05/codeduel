import { useEffect, useState } from "react";
import client from "./api";

export interface Session {
  ranked: boolean;
  winner: string | null;
  ratingDelta: number | null;
  finishReason: string | null;
  id: number;
  problemId: number | null;
  phase: "WAITING" | "ACTIVE" | "CLOSED";
  host: string;
  guest: string | null;
  serverTime: string;
  queuedAt: string;
  queueExpiresAt: string | null;
  pairedAt: string | null;
  endedAt: string | null;
}

type Connection = "loading" | "ready" | "reconnecting" | "restored";

export function useArenaHistory() {
  const [history, setHistory] = useState<Session[]>([]);
  const [connection, setConnection] = useState<Connection>("loading");
  const [seconds, setSeconds] = useState<number | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let poll: ReturnType<typeof setTimeout>;
    let tick: ReturnType<typeof setTimeout>;
    let pending: AbortController | undefined;

    function disconnect() {
      pending?.abort();
      pending = undefined;
      clearTimeout(poll);
      clearTimeout(tick);
      setConnection("reconnecting");
      poll = setTimeout(read, 3000);
    }

    async function read() {
      if (pending) return;
      clearTimeout(poll);
      pending = new AbortController();
      const { signal } = pending;
      try {
        const { data } = await client.get<Session[]>("/arena", { signal });
        if (signal.aborted) return;
        if (!Array.isArray(data)) return disconnect();
        pending = undefined;
        setHistory(data);
        setConnection((state) => state === "reconnecting" ? "restored" : "ready");

        // Anchor each reading to the database clock. A device clock change
        // cannot shorten the wait or close a session on the player's behalf.
        clearTimeout(tick);
        const session = data[0];
        const remaining = session?.queueExpiresAt
          ? Date.parse(session.queueExpiresAt) - Date.parse(session.serverTime)
          : NaN;
        if (Number.isFinite(remaining)) {
          const deadline = performance.now() + remaining;
          function update() {
            const ms = Math.max(0, deadline - performance.now());
            setSeconds(Math.ceil(ms / 1000));
            if (ms > 0) tick = setTimeout(update, ms % 1000 || 1000);
          }
          update();
        } else {
          setSeconds(null);
        }
        // At zero, ask for the outcome. An opponent may have just joined.
        poll = setTimeout(read, remaining > 0 ? Math.min(remaining, 3000) : 3000);
      } catch {
        if (!signal.aborted) disconnect();
      }
    }

    function resume() {
      if (!document.hidden) void read();
    }
    void read();
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      pending?.abort();
      clearTimeout(poll);
      clearTimeout(tick);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [version]);

  function refresh(state: "loading" | "reconnecting" = "loading") {
    setConnection(state);
    setVersion((value) => value + 1);
  }

  return { history, connection, seconds, refresh };
}
