import { Avatar } from "../components/Avatar";
import { ShareCard } from "../components/ShareCard";
import { Swords, ArrowUpRight, ScanLine } from "lucide-react";
import { useJudge, displayLanguage } from "../services/useJudge";
import "./Arena.css";
import { isAxiosError } from "axios";
import { SessionReplay } from "../components/SessionReplay";
import { useState } from "react";
import { useArenaHistory } from "../services/useArenaHistory";
import { Link } from "react-router-dom";
import client from "../services/api";
import { useAuthStore } from "../store";
import { Studio } from "./Studio";
import { Profile } from "./Profile";

function QueueClock({ seconds, deadline }: { seconds: number; deadline: string }) {
  return (
    <div className="queue-clock">
      <span role="timer" aria-label="Queue time remaining">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </span>
      <div>
        Time left in queue
        <time dateTime={deadline}>Ends at {new Date(deadline).toLocaleTimeString()}</time>
      </div>
    </div>
  );
}

export function Arena({ profile = false }: { profile?: boolean }) {
  const [selection, setRanked] = useState<boolean>();
  const [notice, setNotice] = useState("");
  const { user } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const { history, connection, seconds, refresh } = useArenaHistory();
  const ready = connection !== "loading";
  const disconnected = connection === "reconnecting";
  const last = history[0];
  const current = last?.phase === "CLOSED" ? undefined : last;
  // Keep a casual search casual when the player returns to try again.
  const retrySearch = last?.finishReason === "QUEUE_EXPIRED" || last?.finishReason === "CANCELLED";
  const ranked = selection ?? (retrySearch ? last.ranked : true);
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
      refresh();
    } catch (error) {
      if (isAxiosError(error) && !error.response) {
        // The write may have succeeded. Reconcile via GET without replaying it.
        refresh("reconnecting");
        return;
      }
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
        refresh();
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
  const checkingQueue =
    current?.phase === "WAITING" && (!ready || disconnected || seconds === 0);
  const mode = (current?.ranked ?? ranked) ? "Ranked" : "Casual";
  const won = last?.winner === user?.username;
  const score =
    last?.ratingDelta == null
      ? ""
      : (won ? "+" : "−") + last.ratingDelta + " Elo";
  const action = (
    <button
      className={current ? "secondary" : "primary"}
      disabled={
        busy || !ready || disconnected || checkingQueue ||
        (!current && ranked && judge.status !== "ready")
      }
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
            <section className={"lobby" + (current && !checkingQueue ? " waiting" : "")}>
              <div>
                <small>ARENA / {mode.toUpperCase()}</small>
                <h1>
                  {checkingQueue ? "Checking queue" : current ? "Finding a rival" : "Duel lobby"}
                  <span>.</span>
                </h1>
                {checkingQueue ? (
                  <p role="status">Waiting for the server to confirm your match status.</p>
                ) : current?.queueExpiresAt && seconds != null ? (
                  <QueueClock seconds={seconds} deadline={current.queueExpiresAt} />
                ) : current ? (
                  <p>Searching for another player.</p>
                ) : (
                  <p>
                    {ranked
                      ? "First to pass all tests wins Elo. Forfeiting gives your opponent the win."
                      : "Solve the same problem side by side. No rating changes, just private drafts."}
                  </p>
                )}
                {!current && last?.endedAt &&
                  (last.finishReason === "QUEUE_EXPIRED" || last.finishReason === "MATCH_EXPIRED") && (
                  <p className="expiry" role="status">
                    {last.finishReason === "QUEUE_EXPIRED" ? "Search expired" : "Duel timed out"}
                    {" · "}<time dateTime={last.endedAt}>{new Date(last.endedAt).toLocaleString()}</time>
                    {" · "}No rating change
                  </p>
                )}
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
                    <strong>{checkingQueue ? "Checking…" : current ? "Searching…" : "Opponent"}</strong>
                  </div>
                </div>
              </div>
            </section>
          ))}
        {notice && <p role="alert">{notice}</p>}
        {disconnected && (
          <p className="arena-sync" role="alert">
            Connection interrupted. Reconnecting…
            {last?.serverTime && (
              <> Last synced at{" "}
                <time dateTime={last.serverTime}>{new Date(last.serverTime).toLocaleTimeString()}</time>.
              </>
            )}
            <button className="judge-refresh" onClick={() => refresh("reconnecting")}>
              Retry now
            </button>
          </p>
        )}
        {connection === "restored" && (
          <p className="arena-sync" role="status">
            Reconnected. {active ? "Your duel is active." : current ? "Still searching for a rival." : "History updated."}
          </p>
        )}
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
            {!ready || (disconnected && !history.length) ? (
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
