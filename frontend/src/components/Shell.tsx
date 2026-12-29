import { authAPI } from "../services/api";
import toast from "react-hot-toast";
import { useState, useRef, useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Command, Search, ArrowUpRight, X } from "lucide-react";
import { useAuthStore } from "../store";

const destinations = [
  ["Duel lobby", "/duel"],
  ["Solo practice", "/practice"],
  ["Leaderboard", "/leaderboard"],
  ["Player profile", "/profile"],
];
export function Shell() {
  const { user } = useAuthStore();
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const nav = useNavigate(),
    location = useLocation();
  const open = () => {
    setTerm("");
    setSelected(0);
    dialog.current?.showModal();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    dialog.current?.close();
  }, [location.key]);
  const items = destinations.filter(([label]) =>
    label.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <>
      <header className="top">
        <Link className="brand" to="/">
          <svg viewBox="0 0 40 34" aria-hidden="true">
            <path fill="currentColor" d="M14 1h10L10 17l8 9-5 6L0 17z" />
            <path fill="#d6c6ff" d="M26 33H16l14-16-8-9 5-6 13 15z" />
          </svg>
          CodeDuel
        </Link>
        <nav>
          {destinations.slice(0, 3).map(([label, path]) => (
            <NavLink key={path} to={path}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="tools">
          {user && (
            <Link className="profile-link" to="/profile">
              Profile
            </Link>
          )}
          <button
            className="command"
            onClick={open}
            aria-label="Open command palette"
            aria-keyshortcuts="Control+k Meta+k"
          >
            <Search size={17} />
            <kbd>
              <Command size={12} /> K
            </kbd>
          </button>
          {user ? (
            <button
              className="sign"
              onClick={async () => {
                try {
                  await authAPI.signOut();
                  nav("/");
                } catch {
                  toast.error("Sign out failed. Please retry.");
                }
              }}
            >
              Sign out
            </button>
          ) : (
            <Link className="sign" to="/login">
              Sign in <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      </header>
      <dialog ref={dialog} className="palette" aria-label="Quick navigation">
        <div>
          <Search />
          <input
            aria-label="Search commands"
            autoFocus
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              setSelected(0);
            }}
            placeholder="Jump to a workspace…"
            onKeyDown={(e) => {
              if (!items.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setSelected((selected + step + items.length) % items.length);
              }
              if (e.key === "Enter" && items[selected]) {
                dialog.current?.close();
                nav(items[selected][1]);
              }
            }}
          />
          <button
            aria-label="Close commands"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <span className="sr-only" role="status">
          {items[selected]?.[0]}
        </span>
        {items.map(([label, path], index) => (
          <Link
            key={path}
            to={path}
            data-current={selected === index}
            onMouseMove={() => setSelected(index)}
            onFocus={() => setSelected(index)}
          >
            {label}
            <ArrowUpRight size={16} />
          </Link>
        ))}
        {!items.length && <p>No matching command.</p>}
      </dialog>
    </>
  );
}
