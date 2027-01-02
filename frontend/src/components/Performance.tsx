import { useState } from "react";
export interface PerformanceData {
  challenges: { id: number; title: string; attempts: number; solves: number }[];
  languages: { name: string; attempts: number }[];
}
const names: Record<string, string> = {
  cpp: "C++",
  python: "Python",
  java: "Java",
};

export function Performance({ challenges, languages }: PerformanceData) {
  const [id, setId] = useState<number>();
  const total = languages.reduce((sum, l) => sum + l.attempts, 0);
  const nodes = challenges.map((point, i) => {
    const a = (2 * Math.PI * i) / challenges.length - 0.55;
    const radius = challenges.length === 1 ? 0 : i % 2 ? 0.86 : 1;
    const x = 50 + Math.cos(a) * radius * 38;
    const y = 50 + Math.sin(a) * radius * 34;
    const summary = point.solves + " accepted / " + point.attempts +
      (point.attempts === 1 ? " attempt" : " attempts");
    return { ...point, x, y, summary };
  });
  const selected = nodes.find((c) => c.id === id) ?? nodes[0];
  return (
    <section className="performance">
      <div>
        <small>RANKED / PROBLEM MAP</small>
        {selected ? (
          <>
            <div
              className="map"
              role="group"
              aria-label="Most attempted problems"
            >
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <polyline
                  points={nodes.map((p) => p.x + "," + p.y).join(" ")}
                  fill="none"
                  stroke="#8f7cc8"
                  strokeDasharray="1.5 1.5"
                  strokeWidth=".45"
                />
              </svg>
              {nodes.map((p) => (
                <button
                  key={p.id}
                  aria-label={p.title}
                  aria-describedby={"attempts-" + p.id}
                  title={p.title}
                  aria-pressed={p.id === selected.id}
                  style={{
                    left: p.x + "%",
                    top: p.y + "%",
                    color: p.solves ? "var(--lime)" : "var(--brand)",
                  }}
                  onClick={() => setId(p.id)}
                >
                  <span hidden id={"attempts-" + p.id}>{p.summary}</span>
                  <i
                    style={{
                      width: 12 + Math.min(17, Math.log2(p.attempts) * 5),
                    }}
                  />
                </button>
              ))}
            </div>
            <div role="status" aria-atomic="true">
              <strong>{selected.title}</strong>
              <p>{selected.summary}</p>
            </div>
            <p>
              Select a point to see its problem. Size shows the number of
              attempts. Lime marks a solve.
            </p>
          </>
        ) : (
          <p>
            Finish a ranked duel with a judged submission to put a problem on
            your map.
          </p>
        )}
      </div>
      <div>
        <small>RANKED / LANGUAGES</small>
        {languages.map((l) => (
          <div className="language-stat" key={l.name}>
            <span>{names[l.name] ?? l.name}</span>
            <span>
              {l.attempts} {l.attempts === 1 ? "submission" : "submissions"}
            </span>
            <meter
              min={0}
              max={total}
              value={l.attempts}
              aria-label={(names[l.name] ?? l.name) + " share"}
              aria-valuetext={l.attempts + " of " + total + (total === 1 ? " submission" : " submissions")}
            />
          </div>
        ))}
        <p>
          {total
            ? "Includes graded submissions from completed duels with a recorded language."
            : "Your first recorded language will appear after a graded ranked duel."}
        </p>
      </div>
    </section>
  );
}
