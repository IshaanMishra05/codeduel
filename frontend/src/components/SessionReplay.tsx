import { LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import client from "../services/api";
import type { Session } from "../services/useArenaHistory";
import { displayLanguage } from "../services/useJudge";

const endings = new Map([
  ["QUEUE_EXPIRED", "Queue expired"],
  ["CANCELLED", "Search cancelled"],
  ["MATCH_EXPIRED", "Duel timed out"],
]);

type Verdict = { submittedAt: string; language: string | null; verdict: string };

function OwnSubmissions({ id }: { id: number }) {
  const [rows, setRows] = useState<Verdict[] | "loading" | "error">("loading");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    client.get<Verdict[]>("/arena/" + id + "/verdicts", { signal })
      .then(({ data }) => {
        if (!signal.aborted) setRows(Array.isArray(data) ? data : "error");
      })
      .catch(() => {
        if (!signal.aborted) setRows("error");
      });
    return () => controller.abort();
  }, [id, revision]);

  function refresh() {
    setRows("loading");
    setRevision((value) => value + 1);
  }

  return (
    <section className="replay-verdicts" aria-labelledby={"submissions-" + id}>
      <h3 id={"submissions-" + id}>
        <LockKeyhole size={15} aria-hidden="true" /> Your submissions
      </h3>
      {rows === "loading" ? (
        <p role="status">Loading verdicts…</p>
      ) : rows === "error" ? (
        <p role="alert">
          Couldn’t load your submissions.
          <button className="judge-refresh" onClick={refresh}>Retry verdicts</button>
        </p>
      ) : rows.length === 0 ? (
        <p>You made no submissions in this duel.</p>
      ) : (
        <>
          <ol>
            {rows.map(({ submittedAt, language, verdict }, i) => (
              <li key={submittedAt + "-" + i}>
                <time dateTime={submittedAt}>{new Date(submittedAt).toLocaleTimeString()}</time>
                <span>{language && displayLanguage(language)}</span>
                <strong data-verdict={verdict}>{verdict.replaceAll("_", " ")}</strong>
              </li>
            ))}
          </ol>
          {rows.some((row) => row.verdict === "PENDING") && (
            <button className="judge-refresh" onClick={refresh}>Refresh verdicts</button>
          )}
        </>
      )}
    </section>
  );
}

export function SessionReplay({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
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
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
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
          aria-valuetext={selected.name}
          min="0"
          max={events.length - 1}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
        />
        {open && session.ranked && session.pairedAt && session.phase === "CLOSED" && (
          <OwnSubmissions id={session.id} />
        )}
      </div>
    </details>
  );
}
