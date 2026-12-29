import { useState } from "react";

const values = [2, 5, 7, 11, 13, 17, 19, 23];

export function SearchTrace() {
  const [target, setTarget] = useState(19);
  const linear = values.slice(0, values.indexOf(target) + 1);
  const binary: number[] = [];
  let lo = 0,
    hi = values.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    binary.push(values[mid]);
    if (values[mid] === target) break;
    if (values[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return (
    <section className="search-trace" aria-labelledby="trace-title">
      <div className="trace-intro">
        <small>Algorithm playground</small>
        <h2 id="trace-title">Race the search.</h2>
        <p>Pick a target. See which search reaches it first.</p>
        <div className="trace-targets" role="group" aria-label="Search target">
          {values.map((value) => (
            <button
              key={value}
              aria-pressed={target === value}
              onClick={() => setTarget(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <div className="trace-lanes" aria-live="polite">
        {[
          { name: "Linear", visits: linear },
          { name: "Binary", visits: binary },
        ].map(({ name, visits }) => (
          <div className="trace-lane" key={name}>
            <div className="trace-caption">
              <strong>{name} search</strong>
              <span>
                {visits.length} {visits.length === 1 ? "probe" : "probes"}
              </span>
            </div>
            <div className="trace-strip" key={target}>
              {values.map((value) => {
                const step = visits.indexOf(value);
                return (
                  <span
                    key={value}
                    className={
                      value === target ? "found" : step >= 0 ? "visited" : ""
                    }
                    style={{ animationDelay: Math.max(0, step) * 90 + "ms" }}
                  >
                    {value}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
