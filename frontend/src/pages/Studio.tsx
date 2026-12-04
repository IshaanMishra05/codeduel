import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, Terminal } from "lucide-react";
import client, { problemsAPI } from "../services/api";
import { useAuthStore } from "../store";
import type { Problem } from "../types";
const Editor = lazy(() => import("../components/Editor"));
const templates: Record<string, string> = {
  java: "public class Main {\n    public static void main(String[] args) {\n        \n    }\n}",
  python: "# Write your solution here\n",
  cpp: "#include <iostream>\n\nint main() {\n    return 0;\n}",
};
export function Studio({
  problemId,
  sessionId,
}: {
  problemId?: number;
  sessionId?: number;
}) {
  const route = useParams(),
    id = problemId ?? route.id;
  const [problems, setProblems] = useState<Problem[]>([]),
    [err, setErr] = useState(false),
    [loaded, setLoaded] = useState(false),
    [retry, setRetry] = useState(0),
    [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    setErr(false);
    setLoaded(false);
    problemsAPI
      .getAll()
      .then((r) => {
        if (active) {
          setProblems(r.data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setErr(true);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  const p = problems.find((x) => String(x.id) === String(id));
  if (err)
    return (
      <main className="page">
        <h2>Problem library unavailable</h2>
        <button className="secondary" onClick={() => setRetry((v) => v + 1)}>
          Retry connection
        </button>
      </main>
    );
  if (id && p)
    return (
      <Draft key={p.id} problem={p} duel={!!problemId} sessionId={sessionId} />
    );
  return (
    <main className="page">
      <small>WORKSPACE / PRACTICE</small>
      <h1>
        Practice studio<span>.</span>
      </h1>
      <p>Choose a problem and work through it at your own pace.</p>
      <input
        className="search"
        aria-label="Search problems"
        placeholder="Search problems…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!loaded ? (
        <p>Loading problems…</p>
      ) : id ? (
        <p>
          Problem unavailable. <Link to="/practice">Browse the library</Link>
        </p>
      ) : (
        <>
          {problems
            .filter((p) => p.title.toLowerCase().includes(query.toLowerCase()))
            .map((p) => (
              <Link className="row" to={"/practice/" + p.id} key={p.id}>
                <Terminal />
                <strong>{p.title}</strong>
                <small>{p.difficulty}</small>
                <ArrowUpRight />
              </Link>
            ))}
          {!problems.some((p) =>
            p.title.toLowerCase().includes(query.toLowerCase()),
          ) && <p>No problems match this search.</p>}
        </>
      )}
    </main>
  );
}
function Draft({
  problem,
  duel,
  sessionId,
}: {
  problem: Problem;
  duel: boolean;
  sessionId?: number;
}) {
  const [language, setLanguage] = useState(
    duel && !sessionId ? "java" : "python",
  );
  const [supported, setSupported] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    client
      .get<{ languages: string[] }>("/arena/languages")
      .then((r) => {
        if (live) setSupported(r.data.languages);
      })
      .catch(() => {
        if (live) setSupported([]);
      });
    return () => {
      live = false;
    };
  }, [sessionId]);
  const [focused, setFocused] = useState(false);
  const [problemWidth, setProblemWidth] = useState(32);
  useEffect(() => {
    if (!focused) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocused(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [focused]);
  const user = useAuthStore((s) => s.user);
  const prefix =
    "codeduel:draft:" + (user?.id ?? "guest") + ":" + problem.id + ":";
  return (
    <section
      className={"studio" + (focused ? " focus-studio" : "")}
      style={{ "--problem-width": problemWidth + "%" } as React.CSSProperties}
    >
      <aside>
        <small>
          {duel ? "DUEL" : "PRACTICE"} / PROBLEM {problem.id}
        </small>
        <h1>{problem.title}</h1>
        <b className="chip">{problem.difficulty}</b>
        <p>{problem.description}</p>
        <Link to="/practice">Browse problems ↗</Link>
        <label className="panel-size">
          Problem panel width{" "}
          <input
            type="range"
            min="20"
            max="55"
            value={problemWidth}
            onChange={(e) => setProblemWidth(Number(e.target.value))}
          />
        </label>
      </aside>
      <div className="source">
        <div className="bar">
          <Terminal size={16} />
          <strong>Solution</strong>
          <button aria-pressed={focused} onClick={() => setFocused((v) => !v)}>
            {focused ? "Exit focus" : "Focus editor"}
          </button>
          <select
            aria-label="Editor language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {Object.keys(templates).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <Buffer
          key={prefix + language}
          storageKey={prefix + language}
          language={language}
          submitPath={
            sessionId
              ? "/arena/" + sessionId + "/submit"
              : !duel
                ? "/arena/practice/" + problem.id
                : undefined
          }
          enabled={!!user && supported.includes(language)}
        />
        <footer>
          {!user ? (
            <Link to="/login">Sign in to submit a practice solution ↗</Link>
          ) : duel && !sessionId ? (
            "Casual session · drafts stay private."
          ) : supported.length ? (
            "Judging available for " +
            supported.join(", ") +
            ". Each submission runs against hidden tests."
          ) : (
            "Judge unavailable. Your draft is saved locally."
          )}
        </footer>
      </div>
    </section>
  );
}
function Buffer({
  storageKey,
  language,
  submitPath,
  enabled,
}: {
  storageKey: string;
  submitPath?: string;
  enabled: boolean;
  language: string;
}) {
  const [value, setValue] = useState(
      () => localStorage.getItem(storageKey) ?? templates[language],
    ),
    [status, setStatus] = useState("Local draft");
  const [busy, setBusy] = useState(false),
    [verdict, setVerdict] = useState("");
  const submit = async () => {
    if (!submitPath || busy || !enabled) return;
    setBusy(true);
    setVerdict("Judging…");
    try {
      const r = await client.post<{ verdict: string }>(
        submitPath,
        { requestId: crypto.randomUUID(), source: value, language },
        { timeout: 50000 },
      );
      setVerdict(r.data.verdict.replaceAll("_", " "));
    } catch {
      setVerdict("Submission unavailable. Check the session and retry.");
    } finally {
      setBusy(false);
    }
  };
  const write = (v: string) => {
    setValue(v);
    try {
      localStorage.setItem(storageKey, v);
      setStatus("Saved on this device");
    } catch {
      setStatus("Device storage unavailable");
    }
  };
  return (
    <>
      <Suspense
        fallback={
          <textarea
            aria-label="Solution editor"
            value={value}
            onChange={(e) => write(e.target.value)}
          />
        }
      >
        <Editor value={value} language={language} onChange={write} />
      </Suspense>
      <small className="saved">{status}</small>
      {submitPath && (
        <div className="judge-controls">
          <button
            className="primary"
            disabled={!enabled || busy || !value.trim()}
            onClick={submit}
          >
            {busy ? "Judging…" : "Submit solution"}
          </button>
          <output aria-live="polite">{verdict}</output>
        </div>
      )}
    </>
  );
}
