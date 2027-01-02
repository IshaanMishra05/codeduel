import { useJudge, displayLanguage } from "../services/useJudge";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Maximize2, Minimize2, FileCode2 } from "lucide-react";
import { isAxiosError } from "axios";
import { SessionStatus } from "../components/ProtectedRoute";
import { TouchEditor } from "../components/TouchEditor";
import { useStudioViewport } from "../services/useStudioViewport";
import { readDraft, saveDraft } from "../services/drafts";
import { Catalog } from "./Catalog";
import "./Studio.css";
import { SubmissionControls } from "../components/SubmissionControls";
import { problemsAPI } from "../services/api";
import { useAuthStore } from "../store";
import type { Problem } from "../types";
const Editor = lazy(() => import("../components/Editor"));
// A same-tab sign-in can remount either workspace, even with storage disabled.
const editorLanguages = new Map<string, string>();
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
  const { user, status } = useAuthStore();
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
  if (id && p) {
    if (status !== "ready") return <SessionStatus />;
    const prefix =
      "codeduel:draft:" +
      (user?.id ?? "guest") +
      ":" +
      (sessionId ? "ranked:" + sessionId + ":" : "") +
      p.id +
      ":";
    return (
      <Draft
        key={prefix}
        prefix={prefix}
        problem={p}
        duel={!!problemId}
        sessionId={sessionId}
      />
    );
  }
  return <Catalog problems={problems} loaded={loaded} missing={!!id} />;
}
function Draft({
  prefix,
  problem,
  duel,
  sessionId,
}: {
  prefix: string;
  problem: Problem;
  duel: boolean;
  sessionId?: number;
}) {
  const { state } = useLocation();
  const user = useAuthStore((s) => s.user);
  const languageKey = (duel ? "duel:" : "practice:") + prefix;
  const [language, setLanguage] = useState<string>(
    !duel &&
      state?.guestRecipient === user?.id &&
      typeof state?.language === "string" &&
      Object.hasOwn(templates, state.language)
      ? state.language
      : editorLanguages.get(languageKey) ??
        (duel && !sessionId ? "java" : "python"),
  );
  useEffect(() => {
    editorLanguages.set(languageKey, language);
  }, [languageKey, language]);
  const casual = duel && !sessionId;
  const judge = useJudge(!casual);
  const supported = judge.languages.includes(language);
  const checking = !casual && judge.status === "checking";
  const [focused, setFocused] = useState(false);
  // Never swap editors mid-draft on rotation or a keyboard resize.
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const studio = useStudioViewport(focused, touch);
  const [problemWidth, setProblemWidth] = useState(32);
  useEffect(() => {
    if (!focused) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocused(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [focused]);
  return (
    <section
      ref={studio}
      className={"studio" + (focused ? " focus-studio" : "") + (touch ? " touch-studio" : "")}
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
          <button
            aria-pressed={focused}
            onClick={() => {
              if (!focused && touch)
                studio.current?.querySelector("textarea")?.focus({ preventScroll: true });
              setFocused((v) => !v);
            }}
          >
            {focused ? (
              <Minimize2 aria-hidden="true" size={15} />
            ) : (
              <Maximize2 aria-hidden="true" size={15} />
            )}
            {focused ? "Exit focus" : "Focus editor"}
          </button>
          <select
            aria-label="Editor language"
            aria-describedby="language-status"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {Object.keys(templates).map((s) => (
              <option key={s} value={s}>
                {displayLanguage(s)}
                {checking ? " · checking" : !judge.languages.includes(s) && " · editor only"}
              </option>
            ))}
          </select>
        </div>
        <Buffer
          key={prefix + language}
          touch={touch}
          storageKey={prefix + language}
          owner={user ? "@" + user.username : "Guest"}
          guestKey={
            user && !duel && state?.guestRecipient === user.id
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
          enabled={!!user && supported}
          refreshJudge={judge.refresh}
        />
        <footer>
          <span id="language-status" role="status">
            {casual && "Casual session · private drafts only."}
            {checking && "Checking judge availability…"}
            {judge.status === "unverified" && "Couldn’t check the judge. Editing is still available."}
            {judge.status === "offline" && "Judge offline. You can still edit your code."}
            {judge.status === "ready" && !supported &&
              displayLanguage(language) + " is editor only. Switch to " +
              judge.languages.map(displayLanguage).join(" or ") + " to submit."}
            {supported && user && "Read from standard input and print your answer to standard output."}
          </span>
          {(judge.status === "offline" || judge.status === "unverified") && (
            <button className="judge-refresh" onClick={judge.refresh}>
              Recheck judge
            </button>
          )}
          {!user && (
            <Link to="/login" state={{ problem: String(problem.id), language }}>
              {supported ? "Sign in to submit a practice solution ↗" : " Sign in for practice ↗"}
            </Link>
          )}
        </footer>
      </div>
    </section>
  );
}
function Buffer({
  touch,
  storageKey,
  owner,
  guestKey,
  language,
  submitPath,
  enabled,
  refreshJudge,
}: {
  touch: boolean;
  storageKey: string;
  owner: string;
  guestKey?: string;
  submitPath?: string;
  enabled: boolean;
  refreshJudge: () => void;
  language: string;
}) {
  const [draft, setDraft] = useState(() => readDraft(storageKey));
  const value = draft.value ?? templates[language];
  const [guest, setGuest] = useState(() =>
    guestKey ? readDraft(guestKey).value : null,
  );
  const write = (value: string) => {
    setDraft({ value, status: saveDraft(storageKey, value) });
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
      <div className="code-area">
        {touch ? (
          <TouchEditor value={value} language={language} onChange={write} />
        ) : (
          <Suspense
            fallback={
              <textarea
                className="code-input"
                aria-label="Solution editor"
                value={value}
                onChange={(e) => write(e.target.value)}
              />
            }
          >
            <Editor value={value} language={language} onChange={write} />
          </Suspense>
        )}
      </div>
      <div className="editor-status">
        <small className="saved" role="status">
          {owner} · {draft.status}
        </small>
        {submitPath && (
          <SubmissionControls
            scope={storageKey}
            path={submitPath}
            source={value}
            language={language}
            enabled={enabled}
            refreshJudge={refreshJudge}
          />
        )}
      </div>
    </>
  );
}
