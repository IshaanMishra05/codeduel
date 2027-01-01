import { useState } from "react";
import type { Session } from "../services/useArenaHistory";

const endings = new Map([
  ["QUEUE_EXPIRED", "Queue expired"],
  ["CANCELLED", "Search cancelled"],
  ["MATCH_EXPIRED", "Duel timed out"],
]);

export function SessionReplay({ session }: { session: Session }) {
  const ending = endings.get(session.finishReason ?? "");
  const events = [
    {
      name: "Queued",
      at: session.queuedAt,
      detail: session.host + " entered the lobby.",
    },
    {
      name: "Matched",
      at: session.pairedAt,
      detail: session.guest + " joined the workspace.",
    },
    {
      name: ending ?? "Closed",
      at: session.endedAt,
      detail: session.winner
        ? session.winner +
          " won by " +
          (session.finishReason === "SOLVED"
            ? "accepted submission"
            : "forfeit") +
          " (+" +
          session.ratingDelta +
          " Elo)."
        : (ending ?? "The session ended") + " without a rating change.",
    },
  ].filter((event) => event.at);
  const [index, setIndex] = useState(0);
  const selected = events[index];
  return (
    <details>
      <summary>
        #{session.id} · {session.host} {session.guest && "× " + session.guest} ·{" "}
        {ending ?? session.phase.toLowerCase()}
      </summary>
      <div className="trace">
        <div className="steps">
          {events.map((event, i) => (
            <button
              key={event.name}
              aria-pressed={index === i}
              onClick={() => setIndex(i)}
            >
              {event.name} · {new Date(event.at!).toLocaleTimeString()}
            </button>
          ))}
        </div>
        <p aria-live="polite">{selected.detail}</p>
        <input
          type="range"
          aria-label="Replay milestone"
          min="0"
          max={events.length - 1}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
        />
      </div>
    </details>
  );
}
