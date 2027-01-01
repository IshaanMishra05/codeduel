import { Avatar } from "../components/Avatar";
import { ShareCard } from "../components/ShareCard";
import { Swords, ArrowUpRight, ScanLine } from "lucide-react";
import { useJudge, displayLanguage } from "../services/useJudge";
import "./Arena.css";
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
  const judge = useJudge(!profile && !current && ranked);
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
      if (!current && ranked && isAxiosError(error) && error.response?.status === 503) {
        judge.refresh();
        return;
      }
      if (current && isAxiosError(error) && error.response?.status === 409) {
        setNotice(
          current.phase === "WAITING"
            ? "An opponent joined before you cancelled. Your duel is active."
            : "This match has already ended.",
        );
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
  const active = current?.phase === "ACTIVE";
  const mode = (current?.ranked ?? ranked) ? "Ranked" : "Casual";
  const last = history[0];
  const won = last?.winner === user?.username;
  const score =
    last?.ratingDelta == null
      ? ""
      : (won ? "+" : "−") + last.ratingDelta + " Elo";
  const action = (
    <button
      className={current ? "secondary" : "primary"}
      disabled={busy || !ready || (!current && ranked && judge.status !== "ready")}
      onClick={act}
    >
      {!current && <Swords size={17} aria-hidden="true" />}
      {!ready
        ? "Syncing lobby…"
        : busy
          ? "Saving…"
          : active
            ? current.ranked
              ? "Forfeit match"
              : "End session"
            : current
              ? "Cancel search"
              : "Find opponent"}
    </button>
  );
  return (
    <>
      {profile && <Profile id={String(user?.id)} />}
      <main
        className={
          active && !profile
            ? "live-match"
            : profile
              ? "page personal-history"
              : "page arena"
        }
      >
        {!profile &&
          (active ? (
            <header className="match-bar">
              <small>
                {mode} / #{current.id}
              </small>
              {other && (
                <div className="reveal" key={current.id}>
                  <Avatar name={other} />
                  <div>
                    <small>OPPONENT</small>
                    <h2>{other}</h2>
                  </div>
                </div>
              )}
              {action}
            </header>
          ) : (
            <section className={"lobby" + (current ? " waiting" : "")}>
              <div>
                <small>ARENA / {mode.toUpperCase()}</small>
                <h1>
                  {current ? "Finding a rival" : "Duel lobby"}
                  <span>.</span>
                </h1>
                <p>
                  {current
                    ? "Searching for another player. Your spot is held for five minutes."
                    : ranked
                      ? "First to pass all tests wins Elo. Forfeiting gives your opponent the win."
                      : "Solve the same problem side by side. No rating changes, just private drafts."}
                </p>
                <div className="lobby-actions">
                  {!current && (
                    <select
                      aria-label="Match type"
                      value={ranked ? "ranked" : "casual"}
                      onChange={(e) => setRanked(e.target.value === "ranked")}
                    >
                      <option value="ranked">Ranked</option>
                      <option value="casual">Casual</option>
                    </select>
                  )}
                  {action}
                </div>
                {!current && ranked && (
                  <p role="status" className="availability">
                    {judge.status === "checking" && "Checking judge availability…"}
                    {judge.status === "ready" &&
                      "Judging available · " + judge.languages.map(displayLanguage).join(", ")}
                    {judge.status === "offline" && "Judge offline. Switch to Casual."}
                    {judge.status === "unverified" && "Couldn’t check the judge. Try Casual."}
                    {(judge.status === "offline" || judge.status === "unverified") && (
                      <button className="judge-refresh" onClick={judge.refresh}>
                        Recheck judge
                      </button>
                    )}
                  </p>
                )}
              </div>
              <div className="pairing">
                <svg viewBox="0 0 400 210" aria-hidden="true" fill="none">
                  {Array.from({ length: 15 }, (_, i) => (
                    <ellipse
                      key={i}
                      cx="200"
                      cy="105"
                      rx={184 - i * 2}
                      ry={76 - i * 3}
                      stroke="currentColor"
                      opacity={0.12 + 0.027 * i}
                      transform={`rotate(${i * 2.3 - 17} 200 105)`}
                    />
                  ))}
                </svg>
                <div className="versus">
                  <div>
                    <Avatar name={user?.username ?? ""} />
                    <strong>{user?.username}</strong>
                  </div>
                  <b>VS</b>
                  <div>
                    <span>
                      <ScanLine size={26} />
                    </span>
                    <strong>{current ? "Searching…" : "Opponent"}</strong>
                  </div>
                </div>
              </div>
            </section>
          ))}
        {notice && <p role="alert">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {!current && !profile && last?.winner && (
          <section className={"outcome" + (won ? " won" : "")} key={last.id}>
            <div>
              <small>RANKED RESULT / #{last.id}</small>
              <h2>
                {won ? "You won" : "You lost"} · <span>{score}</span>
              </h2>
              <p>
                {last.winner} won by{" "}
                {last.finishReason === "SOLVED"
                  ? "accepted submission"
                  : "forfeit"}
                .
              </p>
            </div>
            <div>
              <ShareCard
                title={score}
                subtitle={
                  user?.username +
                  " vs " +
                  (last.host === user?.username ? last.guest : last.host)
                }
                detail={
                  "Duel #" +
                  last.id +
                  " · " +
                  last.winner +
                  " won by " +
                  (last.finishReason === "SOLVED" ? "solution" : "forfeit")
                }
                file={"duel-" + last.id}
                label="Save result card"
                accent={won ? "#c4f56a" : "#ff9671"}
              />
              <Link to="/leaderboard">
                View standings <ArrowUpRight aria-hidden="true" size={15} />
              </Link>
            </div>
          </section>
        )}
        {(profile || !current) && (
          <section className="history">
            <h2>Recent sessions</h2>
            {!ready ? (
              <p>Loading history…</p>
            ) : !history.length ? (
              <p>
                Once you join a queue, your session history and replays will
                appear here.
              </p>
            ) : (
              history.map((s) => <SessionReplay key={s.id} session={s} />)
            )}
          </section>
        )}
        {profile && user?.role === "ADMIN" && (
          <Link to="/admin">Manage problems ↗</Link>
        )}
      </main>
      {!profile && active && current.problemId != null && (
        <Studio
          key={current.id}
          problemId={current.problemId}
          sessionId={current.ranked ? current.id : undefined}
        />
      )}
    </>
  );
}
