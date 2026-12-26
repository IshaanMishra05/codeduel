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
  const dialog = useRef<HTMLDialogElement>(null);
  const nav = useNavigate(),
    location = useLocation();
  const open = () => {
    setTerm("");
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
    dialog.current?.close();
  }, [location.key]);
  const items = destinations.filter(([label]) =>
    label.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <>
      <header className="top">
        <Link className="brand" to="/">
          <svg viewBox="0 0 40 32" aria-hidden="true">
            <path
              d="m15 3-12 13 12 13M25 3l12 13-12 13M23 6l-7 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
            />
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
          {user && <Link to="/profile">Profile</Link>}
          <button onClick={open} aria-label="Open command palette">
            <Command size={15} /> K
          </button>
          {user ? (
            <button
              onClick={async () => {
                try { await authAPI.signOut(); nav("/"); }
                catch { toast.error("Sign out failed. Please retry."); }
              }}
            >
              Sign out
            </button>
          ) : (
            <Link to="/login">
              Sign in <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      </header>
      <dialog ref={dialog} className="palette">
        <div>
          <Search />
          <input
            aria-label="Search commands"
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Jump to a workspace…"
            onKeyDown={(e) => {
              if (e.key === "Enter" && items[0]) {
                dialog.current?.close();
                nav(items[0][1]);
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
        {items.map(([label, path]) => (
          <Link key={path} to={path}>
            {label}
            <ArrowUpRight size={16} />
          </Link>
        ))}
        {!items.length && <p>No matching command.</p>}
      </dialog>
    </>
  );
}
