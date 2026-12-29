import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Avatar } from "../components/Avatar";
import client from "../services/api";
import { Performance, type PerformanceData } from "../components/Performance";
import { ShareCard } from "../components/ShareCard";
interface Data extends PerformanceData {
  player: {
    id: number;
    username: string;
    eloRating: number;
    wins: number;
    losses: number;
    matchesPlayed: number;
  };
  activity: { day: string; sessions: number }[];
}
export function Profile({ id }: { id?: string }) {
  const params = useParams();
  const playerId = id ?? params.id;
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(false),
    [share, setShare] = useState("");
  useEffect(() => {
    let live = true;
    setError(false);
    setData(null);
    client
      .get<Data>("/players/" + playerId)
      .then((r) => {
        if (live) setData(r.data);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [playerId]);
  if (!data)
    return (
      <section className="page">
        <p>
          {error ? "Player profile unavailable." : "Loading player profile…"}
        </p>
      </section>
    );
  const p = data.player,
    total = data.activity.reduce((n, d) => n + d.sessions, 0);
  const today = new Date().toISOString().slice(0, 10);
  const days = Array.from({ length: 84 }, (_, i) =>
    new Date(Date.parse(today) + (i - 83) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  return (
    <section className="page dna">
      <small>DEVELOPER DNA / PLAYER PROFILE</small>
      <div className="identity">
        <div className="reveal">
          <Avatar name={p.username} />
          <h1>
            {p.username}
            <span>.</span>
          </h1>
        </div>
        <button
          className="secondary"
          onClick={async () => {
            const url = location.origin + "/players/" + p.id;
            try {
              await navigator.clipboard.writeText(url);
              setShare("Profile link copied");
            } catch {
              setShare(url);
            }
          }}
        >
          Share profile ↗
        </button>
      </div>
      {share && <p role="status">{share}</p>}
      <div className="stats">
        {[
          [p.eloRating, "Elo rating"],
          [p.matchesPlayed, "Rated matches"],
          [p.wins, "Wins"],
          [p.losses, "Losses"],
        ].map(([v, t]) => (
          <div key={t}>
            <strong>{v}</strong>
            <small>{t}</small>
          </div>
        ))}
      </div>
      <div className="activity">
        <div>
          <h2>Session activity</h2>
          <p>
            {total} paired {total === 1 ? "session" : "sessions"} in the last 12
            weeks · UTC
          </p>
        </div>
        <div className="heat">
          {days.map((day) => {
            const n = data.activity.find((d) => d.day === day)?.sessions ?? 0;
            return (
              <span
                key={day}
                title={day + " · " + n + " sessions"}
                style={{
                  background: n > 2 ? "#c4f56a" : n ? "#8b75be" : "#34313b",
                }}
              />
            );
          })}
        </div>
      </div>
      <Performance
        challenges={data.challenges ?? []}
        languages={data.languages ?? []}
        key={p.id}
      />
      {!!total && (
        <div className="achievement">
          <div>
            <strong>◇ Paired programmer</strong>
            <p>Met an opponent in the last 12 weeks.</p>
          </div>
          <ShareCard
            title="Paired programmer"
            subtitle={p.username}
            detail={total + " paired sessions · 12 weeks ending " + today}
            label="Save achievement card"
            file="paired-programmer"
          />
        </div>
      )}
    </section>
  );
}
