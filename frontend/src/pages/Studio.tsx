import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Maximize2, Minimize2, Play, FileCode2 } from "lucide-react";
import { isAxiosError } from "axios";
import { Catalog } from "./Catalog";
import "./Studio.css";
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
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setErr(false);
    setLoaded(false);
    const request =
      id && /^\d+$/.test(String(id))
        ? problemsAPI
            .getById(id)
            .then((r) => [r.data])
            .catch((error) => {
              if (isAxiosError(error) && error.response?.status === 404)
                return problemsAPI.getAll().then((r) => r.data);
              throw error;
            })
        : problemsAPI.getAll().then((r) => r.data);
    request
      .then((r) => {
        if (active) {
          setProblems(r);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setErr(true);
      });
    return () => {
      active = false;
    };
  }, [retry, id]);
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
  return <Catalog problems={problems} loaded={loaded} missing={!!id} />;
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
  const { state } = useLocation();
  const [language, setLanguage] = useState<string>(
    !duel &&
      typeof state?.language === "string" &&
      Object.hasOwn(templates, state.language)
      ? state.language
      : duel && !sessionId
        ? "java"
        : "python",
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
        <b className="chip" data-level={problem.difficulty}>
          {problem.difficulty}
        </b>
        {problem.description
          .split(/(?=(?:Example|Input|Output|Constraints):)/)
          .map((line, i) => (
            <p key={i}>{line.trim()}</p>
          ))}
        {!duel && (
          <Link to="/practice">
            <ArrowLeft aria-hidden="true" size={15} /> Browse problems
          </Link>
        )}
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
          <strong>
            <FileCode2 size={16} aria-hidden="true" />
            {language === "java"
              ? "Main.java"
              : language === "cpp"
                ? "main.cpp"
                : "main.py"}
          </strong>
          <button aria-pressed={focused} onClick={() => setFocused((v) => !v)}>
            {focused ? (
              <Minimize2 aria-hidden="true" size={15} />
            ) : (
              <Maximize2 aria-hidden="true" size={15} />
            )}
            {focused ? "Exit focus" : "Focus editor"}
          </button>
          <select
            aria-label="Editor language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {Object.keys(templates).map((s) => (
              <option key={s} value={s}>
                {s === "cpp" ? "C++" : s === "java" ? "Java" : "Python"}
              </option>
            ))}
          </select>
        </div>
        <Buffer
          key={prefix + language}
          storageKey={prefix + language}
          guestKey={
            user && !duel && state?.fromGuest
              ? "codeduel:draft:guest:" + problem.id + ":" + language
              : undefined
          }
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
            <Link to="/login" state={{ problem: String(problem.id), language }}>
              Sign in to submit a practice solution ↗
            </Link>
          ) : duel && !sessionId ? (
            "Casual session · drafts stay private."
          ) : supported.includes(language) ? (
            "Read from standard input and print your answer to standard output."
          ) : supported.length ? (
            "Editor only for this language. Switch to " +
            supported
              .map((s) =>
                s === "cpp" ? "C++" : s === "java" ? "Java" : "Python",
              )
              .join(" or ") +
            " to submit."
          ) : (
            "Judge unavailable. You can still edit your code."
          )}
        </footer>
      </div>
    </section>
  );
}
function readDraft(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function Buffer({
  storageKey,
  guestKey,
  language,
  submitPath,
  enabled,
}: {
  storageKey: string;
  guestKey?: string;
  submitPath?: string;
  enabled: boolean;
  language: string;
}) {
  const [value, setValue] = useState(
      () => readDraft(storageKey) ?? templates[language],
    ),
    [status, setStatus] = useState("Local draft");
  const [guest, setGuest] = useState(() =>
    guestKey ? readDraft(guestKey) : null,
  );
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
    } catch (error) {
      const code = isAxiosError(error) ? error.response?.status : undefined;
      setVerdict(
        code === 429
          ? "Too many submissions. Wait a minute and retry."
          : code === 409
            ? submitPath.includes("practice")
              ? "This problem has no test suite yet."
              : "This match is closed."
            : "Submission unavailable. Check your connection and retry.",
      );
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
      {guest && guest !== value && (
        <div className="guest-prompt">
          <span>A guest draft is available on this device.</span>
          <button
            onClick={() => {
              if (
                value !== templates[language] &&
                !window.confirm(
                  "Replace this account’s current draft with the guest draft?",
                )
              )
                return;
              write(guest);
              setGuest(null);
            }}
          >
            Load guest draft
          </button>
          <button onClick={() => setGuest(null)}>Dismiss</button>
        </div>
      )}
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
      <div className="editor-status">
        <small className="saved">{status}</small>
        {submitPath && (
          <div className="judge-controls">
            <button
              className="primary"
              disabled={!enabled || busy || !value.trim()}
              onClick={submit}
            >
              <Play size={14} fill="currentColor" aria-hidden="true" />
              {busy ? "Judging…" : "Submit solution"}
            </button>
            <output data-verdict={verdict} aria-live="polite">
              {verdict}
            </output>
          </div>
        )}
      </div>
    </>
  );
}
