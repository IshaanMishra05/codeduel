import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { isAxiosError } from "axios";
import { useAuthStore } from "../store";
import { authAPI } from "../services/api";
import { isWorkspace } from "../services/workspace";
import "./Access.css";

export function Access({ register = false }: { register?: boolean }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const setUser = useAuthStore((s) => s.setUser);
  const [saving, setSaving] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const returnTo = isWorkspace(state?.returnTo) ? state.returnTo : null;
  const backToPractice =
    typeof state?.problem === "string" && /^\d+$/.test(state.problem);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const fields = new FormData(e.currentTarget);
    const username = String(fields.get("username")).trim();
    const password = String(fields.get("password"));
    if (!username || !password.trim())
      return setError("Enter your username and password.");
    if (register && fields.get("confirm") !== password)
      return setError("Passwords don't match. Check the second password.");
    if (register && new TextEncoder().encode(password).length > 72)
      return setError("Use a password up to 72 bytes long.");
    setSaving(true);
    setError("");
    try {
      const { data } = register
        ? await authAPI.register(
            username,
            String(fields.get("email")).trim(),
            password,
          )
        : await authAPI.login(username, password);
      setUser(data.user);
      if (returnTo) navigate(returnTo, { replace: true });
      else if (backToPractice)
        navigate("/practice/" + state.problem, {
          replace: true,
          state: { language: state.language, guestRecipient: data.user.id },
        });
      else navigate("/duel", { replace: true });
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      setError(
        !status
          ? "Connection interrupted. Please retry."
          : status === 429
            ? "Too many attempts. Try again in one minute."
            : register
              ? status === 409
                ? "That username or email is already registered."
                : "Check your details and try again."
              : "Couldn't sign in. Check your username and password.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="access">
      <div className="gate" aria-hidden="true">
        <div className="gate-orbits">
          <img src="/portal.webp" alt="" width="768" height="768" />
          <svg viewBox="-200 -200 400 400" fill="none" stroke="currentColor">
            <ellipse
              rx="196"
              ry="80"
              transform="rotate(-34)"
              strokeDasharray="3 4"
            />
            <ellipse rx="181" ry="49" transform="rotate(-34)" />
            <circle cx="140" cy="-121" r="6" fill="var(--lime)" stroke="none" />
            <circle
              cx="-120"
              cy="120"
              r="9"
              fill="var(--coral)"
              stroke="none"
            />
          </svg>
        </div>
      </div>
      <section>
        <small>{register ? "NEW PLAYER" : "PLAYER ACCESS"}</small>
        <h1>
          {register ? "Pick your handle" : "Welcome back"}
          <span>.</span>
        </h1>
        {returnTo && state.expired && !register ? (
          <p role="status">
            <span>Session expired.</span> Sign in again to return to your
            workspace.
          </p>
        ) : (
          <p>
            {backToPractice
              ? "Continue where you left off in practice."
              : register
                ? "Your username will appear on the leaderboard."
                : "Sign in to join a duel or submit a solution."}
          </p>
        )}
        <form onSubmit={submit}>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              maxLength={48}
              required
              pattern={register ? "[a-zA-Z0-9_.\\-]+" : undefined}
              title={
                register
                  ? "Letters, numbers, underscores, dots or hyphens"
                  : undefined
              }
              placeholder="Your handle"
            />
          </label>
          {register && (
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                placeholder="you@example.com"
              />
            </label>
          )}
          <div className="secret">
            <label>
              Password
              <input
                type={show ? "text" : "password"}
                name="password"
                required
                minLength={register ? 6 : undefined}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={
                  register ? "At least 6 characters" : "Your password"
                }
              />
            </label>
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              aria-pressed={show}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {register && (
            <label>
              Confirm password
              <input
                name="confirm"
                type={show ? "text" : "password"}
                required
                autoComplete="new-password"
                placeholder="Repeat password"
              />
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Connecting…" : register ? "Sign Up" : "Log In"}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
        <p>
          {register ? "Already registered? " : "New to CodeDuel? "}
          <Link state={state} to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Sign up"}
          </Link>
        </p>
      </section>
    </main>
  );
}
