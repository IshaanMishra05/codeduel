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

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
const lastDay = 12 * 7 - 1;

function Activity({ activity, today }: Pick<Data, "activity"> & { today: string }) {
  const [index, setIndex] = useState(lastDay);
  const counts = new Map(activity.map((d) => [d.day, d.sessions]));
  const start = Date.parse(today) - lastDay * 86400000;
  const days = Array.from({ length: lastDay + 1 }, (_, i) => {
    const date = new Date(start + i * 86400000);
    const day = date.toISOString().slice(0, 10);
    const count = counts.get(day) ?? 0;
    const label = dayFormat.format(date) + " · " + count + (count === 1 ? " session" : " sessions");
    return { day, count, label, index: i };
  });

  // Weeks run across the grid, with consecutive days down each column.
  function move(event: React.KeyboardEvent) {
    if (event.altKey || event.metaKey) return;
    const row = index % 7;
    const targets: Record<string, number> = {
      ArrowLeft: index - 7,
      ArrowRight: index + 7,
      ArrowUp: row === 0 ? index : index - 1,
      ArrowDown: row === 6 ? index : index + 1,
      Home: event.ctrlKey ? 0 : row,
      End: event.ctrlKey ? lastDay : lastDay - 6 + row,
    };
    const next = targets[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (next >= 0 && next < days.length) setIndex(next);
  }

  return (
    <div>
      <div
        className="heat"
        role="grid"
        tabIndex={0}
        aria-label="Daily sessions (UTC)"
        aria-describedby="activity-help"
        aria-activedescendant={"day-" + days[index].day}
        onKeyDown={move}
      >
        {Array.from({ length: 7 }, (_, row) => (
          <div role="row" key={row}>
            {days.filter((d) => d.index % 7 === row).map(({ day, index: i, label, count }) => (
              <span
                key={day}
                id={"day-" + day}
                role="gridcell"
                aria-label={label}
                aria-selected={index === i}
                title={label}
                onClick={() => setIndex(i)}
                style={{ background: count > 2 ? "var(--lime)" : count ? "#8b75be" : "#34313b" }}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="activity-day">
        <time dateTime={days[index].day}>{days[index].label}</time>
      </p>
    </div>
  );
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
    setShare("");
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
        <p role={error ? "alert" : "status"}>
          {error ? "Player profile unavailable." : "Loading player profile…"}
        </p>
      </section>
    );
  const p = data.player,
    total = data.activity.reduce((n, d) => n + d.sessions, 0);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="page dna" aria-labelledby="player-name">
      <small>DEVELOPER DNA / PLAYER PROFILE</small>
      <div className="identity">
        <div className="reveal">
          <Avatar name={p.username} />
          <h1 id="player-name">
            {p.username}
            <span aria-hidden="true">.</span>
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
          Share profile <span aria-hidden="true">↗</span>
        </button>
      </div>
      <div role="status">{share}</div>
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
          <p id="activity-help">Use Up and Down to move by day, Left and Right to move by week.</p>
        </div>
        <Activity activity={data.activity} today={today} />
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
