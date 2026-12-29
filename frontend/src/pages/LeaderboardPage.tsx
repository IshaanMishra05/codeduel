import { Coil } from "../components/Coil";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { Avatar } from "../components/Avatar";
import client from "../services/api";
import type { User } from "../types";
export function LeaderboardPage() {
  const [players, setPlayers] = useState<User[] | null>(null),
    [err, setErr] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setErr(false);
    client
      .get<User[]>("/users/leaderboard")
      .then((r) => {
        if (live) setPlayers(r.data);
      })
      .catch(() => {
        if (live) setErr(true);
      });
    return () => {
      live = false;
    };
  }, [retry]);
  const rankByRating = new Map<number, number>();
  players?.forEach((p, i) => {
    if (!rankByRating.has(p.eloRating)) rankByRating.set(p.eloRating, i + 1);
  });
  return (
    <main className="page standings">
      <header className="page-intro">
        <div>
          <small>ARENA / RANKINGS</small>
          <h1>
            Leaderboard<span>.</span>
          </h1>
          <p>Players ordered by their recorded Elo rating.</p>
        </div>
        <Coil />
      </header>
      {players?.length ? (
        <div className="table-label">
          <span>Rank / Player</span>
          <span>Rating</span>
        </div>
      ) : null}
      {err ? (
        <button className="secondary" onClick={() => setRetry((n) => n + 1)}>
          Retry leaderboard
        </button>
      ) : players === null ? (
        <p>Loading standings…</p>
      ) : players.length === 0 ? (
        <p>No players on the board yet.</p>
      ) : (
        players.map((p) => (
          <Link className="row" to={"/players/" + p.id} key={p.id}>
            <small className="rank" data-rank={rankByRating.get(p.eloRating)}>
              #{rankByRating.get(p.eloRating)}
            </small>
            <Avatar name={p.username} />
            <strong>{p.username}</strong>
            <span>{p.eloRating} Elo</span>
          </Link>
        ))
      )}
    </main>
  );
}
