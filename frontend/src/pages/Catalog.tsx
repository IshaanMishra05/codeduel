import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Search } from "lucide-react";
import { Coil } from "../components/Coil";
import type { Problem } from "../types";

export function Catalog({
  problems,
  loaded,
  missing,
}: {
  problems: Problem[];
  loaded: boolean;
  missing: boolean;
}) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("All");
  const levels = ["EASY", "MEDIUM", "HARD"];
  const filtered = problems
    .filter(
      (p) =>
        p.title.toLowerCase().includes(query.trim().toLowerCase()) &&
        (level === "All" ||
          level.toUpperCase() === p.difficulty?.toUpperCase()),
    )
    .sort(
      (a, b) =>
        levels.indexOf(a.difficulty) - levels.indexOf(b.difficulty) ||
        a.title.localeCompare(b.title),
    );
  return (
    <main className="page catalog">
      <header className="page-intro">
        <div>
          <small>SOLO / PROBLEM LIBRARY</small>
          <h1>
            Practice studio<span>.</span>
          </h1>
          <p>Pick a problem. Drafts save on this device as you type.</p>
        </div>
        <Coil color="ice" />
      </header>
      {missing && loaded && (
        <p role="alert">
          This problem is unavailable. Choose another one below.
        </p>
      )}
      <div className="filters">
        <label>
          <Search size={17} />
          <input
            type="search"
            aria-label="Search problems"
            placeholder="Search problems…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div role="group" aria-label="Difficulty">
          {["All", "Easy", "Medium", "Hard"].map((l) => (
            <button
              key={l}
              aria-pressed={l === level}
              onClick={() => setLevel(l)}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="table-label">
        <span aria-live="polite">
          {loaded
            ? filtered.length +
              " " +
              (filtered.length === 1 ? "problem" : "problems")
            : "Loading problems…"}
        </span>
        <span>Difficulty</span>
      </div>
      {filtered.map((p, index) => (
        <Link className="row" to={"/practice/" + p.id} key={p.id}>
          <span aria-hidden="true" className="index">
            {String(index + 1).padStart(2, "0")}
          </span>
          <strong>{p.title}</strong>
          <small data-level={p.difficulty}>{p.difficulty}</small>
          <ArrowUpRight aria-hidden="true" size={19} />
        </Link>
      ))}
      {loaded &&
        !filtered.length &&
        (problems.length ? (
          <p>
            No matches.{" "}
            <button
              className="reset"
              onClick={() => {
                setLevel("All");
                setQuery("");
              }}
            >
              Clear filters
            </button>
          </p>
        ) : (
          <p>The library is empty. Published problems will appear here.</p>
        ))}
    </main>
  );
}
