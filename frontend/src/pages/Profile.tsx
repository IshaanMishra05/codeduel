import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Avatar } from "./Arena";
import client from "../services/api";
interface Data {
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
      <p role="status">{share}</p>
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
      <h2>Session activity</h2>
      <p>
        {total} paired {total === 1 ? "session" : "sessions"} in the last 12
        weeks · UTC
      </p>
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
      {!!total && (
        <div className="achievement">
          <strong>◇ Paired programmer</strong>
          <p>Met an opponent in the last 12 weeks.</p>
          <button
            className="secondary"
            onClick={() => {
              const canvas = document.createElement("canvas");
              canvas.width = 1000;
              canvas.height = 520;
              const g = canvas.getContext("2d");
              if (!g) return;
              g.fillStyle = "#101014";
              g.fillRect(0, 0, 1000, 520);
              g.strokeStyle = "#302d39";
              for (let x = 0; x < 1000; x += 32) {
                g.beginPath();
                g.moveTo(x, 0);
                g.lineTo(x, 520);
                g.stroke();
              }
              g.fillStyle = "#a78bfa";
              g.font = "bold 32px monospace";
              g.fillText("〈/〉 CodeDuel", 52, 72);
              g.fillStyle = "#c4f56a";
              g.font = "bold 64px sans-serif";
              g.fillText("Paired programmer", 52, 220);
              g.fillStyle = "#eeeae6";
              g.font = "36px monospace";
              g.fillText(p.username, 52, 300, 895);
              g.font = "24px monospace";
              g.fillText(
                total + " paired sessions · 12 weeks ending " + today,
                52,
                425,
              );
              const a = document.createElement("a");
              a.download = "codeduel-paired-programmer.png";
              a.href = canvas.toDataURL("image/png");
              a.click();
            }}
          >
            Save achievement card ↓
          </button>
        </div>
      )}
    </section>
  );
}
