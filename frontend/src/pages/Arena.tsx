import { isAxiosError } from "axios";
import { SessionReplay } from "../components/SessionReplay";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import client from "../services/api";
import { useAuthStore } from "../store";
import { Studio } from "./Studio";
import { Profile } from "./Profile";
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
  queuedAt: string;
  pairedAt: string | null;
  endedAt: string | null;
}
export function Avatar({ name }: { name: string }) {
  let h = 0;
  for (const ch of name) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return (
    <svg className="avatar" aria-hidden="true" viewBox="0 0 48 48">
      <rect width="48" height="48" fill="#292332" />
      {Array.from({ length: 9 }, (_, i) => (
        <path
          key={i}
          transform={
            "translate(" +
            (i % 3) * 16 +
            " " +
            Math.floor(i / 3) * 16 +
            ") rotate(" +
            ((h >>> (i * 2)) % 4) * 90 +
            " 8 8)"
          }
          d="M1 1H15L1 15Z"
          fill={["#a78bfa", "#ff9671", "#7dd3fc"][(h + i) % 3]}
        />
      ))}
    </svg>
  );
}
export function Arena({ profile = false }: { profile?: boolean }) {
  const [ranked, setRanked] = useState(true);
  const [notice, setNotice] = useState("");
  const { user } = useAuthStore();
  const [history, setHistory] = useState<Session[]>([]),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const r = await client.get<Session[]>("/arena");
        if (active) {
          setHistory(r.data);
          setReady(true);
          setError("");
        }
      } catch {
        if (active) setError("Connection interrupted. Reconnecting…");
      } finally {
        if (active) timeout = setTimeout(read, 3000);
      }
    }
    read();
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [version]);
  const current = history[0]?.phase === "CLOSED" ? undefined : history[0];
  async function act() {
    if (
      current?.ranked &&
      current.phase === "ACTIVE" &&
      !window.confirm(
        "Forfeit this ranked match? Your opponent will win and both ratings will update.",
      )
    )
      return;
    setNotice("");
    setBusy(true);
    try {
      if (current?.ranked && current.phase === "ACTIVE")
        await client.post("/arena/" + current.id + "/forfeit");
      else if (current) await client.delete("/arena/" + current.id);
      else await client.post("/arena", null, { params: { ranked } });
      setReady(false);
      setVersion((n) => n + 1);
    } catch (error) {
      if (current && isAxiosError(error) && error.response?.status === 409) {
        setNotice(current.phase === "WAITING"
          ? "An opponent joined before you cancelled. Your duel is active."
          : "This match has already ended.");
        setVersion((n) => n + 1);
        return;
      }
      setNotice(
        "Could not change the session. For ranked play, check that the judge is available and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  const other =
    current?.host === user?.username ? current?.guest : current?.host;
  return (
    <>
      {profile && <Profile id={String(user?.id)} />}
      <main className={current && !profile ? "page in-session" : "page"}>
        <small>
          ARENA /{" "}
          {profile
            ? "PLAYER"
            : (current?.ranked ?? ranked)
              ? "RANKED"
              : "UNRANKED"}
        </small>
        {!profile && (
          <>
            <h1>
              Duel lobby<span>.</span>
            </h1>
            {!current && (
              <label className="mode-select">
                Match type{" "}
                <select
                  value={ranked ? "ranked" : "casual"}
                  onChange={(e) => setRanked(e.target.value === "ranked")}
                >
                  <option value="casual">Casual</option>
                  <option value="ranked">Ranked</option>
                </select>
              </label>
            )}
            <p>
              {current?.phase === "ACTIVE"
                ? "Both players share the same problem. Drafts stay private."
                : current
                  ? "Looking for a second developer. Your place is held for five minutes."
                  : ranked
                    ? "The first verified solution wins. A forfeit awards the opponent the win."
                    : "Share a problem with another developer in an unrated session."}
            </p>
            {other && (
              <div className="reveal">
                <Avatar name={other} />
                <div>
                  <small>YOUR OPPONENT</small>
                  <h2>{other}</h2>
                </div>
              </div>
            )}
            <button className="primary" disabled={busy || !ready} onClick={act}>
              {!ready
                ? "Syncing lobby…"
                : busy
                  ? "Saving…"
                  : current?.phase === "ACTIVE"
                    ? current.ranked
                      ? "Forfeit match"
                      : "End session"
                    : current
                      ? "Cancel search"
                      : "Find opponent"}
            </button>
          </>
        )}
        {notice && <p role="alert">{notice}</p>}
        {!current && history[0]?.winner && (
          <div className="outcome">
            <h2>
              {history[0].winner === user?.username ? "You won" : "You lost"} ·{" "}
              {history[0].winner === user?.username ? "+" : "−"}
              {history[0].ratingDelta} Elo
            </h2>
            <p>
              {history[0].winner} won by{" "}
              {history[0].finishReason === "SOLVED"
                ? "accepted submission"
                : "forfeit"}
              .
            </p>
            <Link to="/leaderboard">View standings ↗</Link>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {(profile || !current) && (
          <>
            <h2>Recent sessions</h2>
            {!ready ? (
              <p>Loading history…</p>
            ) : !history.length ? (
              <p>Your first session will appear here.</p>
            ) : (
              history.map((s) => <SessionReplay key={s.id} session={s} />)
            )}
          </>
        )}
        {profile && user?.role === "ADMIN" && (
          <Link to="/admin">Manage problems ↗</Link>
        )}
      </main>
      {!profile && current?.phase === "ACTIVE" && current.problemId != null && (
        <Studio
          problemId={current.problemId}
          sessionId={current.ranked ? current.id : undefined}
        />
      )}
    </>
  );
}
