import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { Avatar } from "../components/Avatar";
import { Coil } from "../components/Coil";
import client from "../services/api";

type Standing = { id: number; username: string; eloRating: number; rank: number };
type Result = {
  page: number;
  size: number;
  players: Standing[] | null;
  hasNext: boolean;
};

const sizes = [5, 10, 25, 50];

export function LeaderboardPage() {
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get("page"));
  const page = Number.isInteger(requested) && requested > 0 && requested <= 2147483647
    ? requested
    : 1;
  const size = sizes.find((n) => n === Number(params.get("size"))) ?? 10;
  const [result, setResult] = useState<Result>();
  const [retry, setRetry] = useState(0);
  // Never show the last page's rows under a different page number.
  const current = result?.page === page && result.size === size ? result : undefined;

  function go(next: number, count = size) {
    setParams({ page: String(next), size: String(count) });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    client
      .get<Standing[]>("/users/leaderboard", { params: { page, size }, signal })
      .then(({ data, headers }) => {
        if (!signal.aborted) {
          setResult({ page, size, players: data, hasNext: headers["x-has-next-page"] === "true" });
        }
      })
      .catch(() => {
        if (!signal.aborted) setResult({ page, size, players: null, hasNext: false });
      });
    return () => controller.abort();
  }, [page, size, retry]);

  return (
    <main className="page standings">
      <header className="page-intro">
        <div>
          <small>ARENA / RANKINGS</small>
          <h1>
            Leaderboard<span>.</span>
          </h1>
          <p>Players with the same Elo share a rank.</p>
        </div>
        <Coil />
      </header>
      <nav className="standings-controls" aria-label="Leaderboard pages">
        <label>
          Per page
          <select value={size} onChange={(event) => go(1, Number(event.target.value))}>
            {sizes.map((count) => <option key={count}>{count}</option>)}
          </select>
        </label>
        <div>
          <button aria-label="Previous page" disabled={page === 1} onClick={() => go(page - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span role="status">Page {page}</span>
          <button aria-label="Next page" disabled={!current?.hasNext} onClick={() => go(page + 1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </nav>
      {!current ? (
        <p role="status">Loading standings…</p>
      ) : !current.players ? (
        <>
          <p role="alert">Couldn’t load page {page}.</p>
          <button className="secondary" onClick={() => {
            setResult(undefined);
            setRetry((n) => n + 1);
          }}>
            Retry leaderboard
          </button>
        </>
      ) : current.players.length === 0 ? (
        page === 1 ? (
          <p>No players on the board yet.</p>
        ) : (
          <>
            <p role="status">No players on this page.</p>
            <button className="secondary" onClick={() => go(1)}>Back to first page</button>
          </>
        )
      ) : (
        <>
          <div className="table-label">
            <span>Rank / Player</span>
            <span>Rating</span>
          </div>
          {current.players.map((player) => (
            <Link className="row" to={"/players/" + player.id} key={player.id}>
              <small className="rank" data-rank={player.rank}>#{player.rank}</small>
              <Avatar name={player.username} />
              <strong>{player.username}</strong>
              <span>{player.eloRating} Elo</span>
            </Link>
          ))}
        </>
      )}
    </main>
  );
}
