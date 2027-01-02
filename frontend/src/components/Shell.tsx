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

const optionId = (path: string) => "command-" + path.slice(1);

export function Shell() {
  const { user } = useAuthStore();
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const currentOption = useRef<HTMLAnchorElement>(null);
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
        if (e.repeat) return;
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
  const active = items[selected];
  useEffect(() => {
    if (dialog.current?.open)
      currentOption.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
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
            aria-haspopup="dialog"
            aria-controls="command-palette"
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
      <dialog ref={dialog} id="command-palette" className="palette" aria-label="Quick navigation">
        <div className="palette-search">
          <Search aria-hidden="true" />
          <input
            role="combobox"
            aria-label="Search commands"
            aria-describedby="command-help"
            aria-autocomplete="list"
            aria-expanded={!!active}
            aria-controls="command-options"
            aria-activedescendant={active ? optionId(active[1]) : undefined}
            autoFocus
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              setSelected(0);
            }}
            placeholder="Jump to a workspace…"
            onKeyDown={(e) => {
              if (!active || e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const step = e.key === "ArrowDown" ? 1 : -1;
                setSelected((selected + step + items.length) % items.length);
              }
              if (e.key === "Enter") {
                e.preventDefault();
                dialog.current?.close();
                nav(active[1]);
              }
            }}
          />
          <button
            aria-label="Close commands"
            onClick={() => dialog.current?.close()}
          >
            <X aria-hidden="true" />
          </button>
        </div>
        <span className="sr-only" id="command-help">
          Use Up and Down to choose a command. Enter opens it. Escape closes the palette.
        </span>
        <div id="command-options" role="listbox" aria-label="Destinations" tabIndex={-1} hidden={!active}>
          {items.map(([label, path], index) => (
            <Link
              key={path}
              id={optionId(path)}
              ref={selected === index ? currentOption : null}
              to={path}
              role="option"
              tabIndex={-1}
              aria-selected={selected === index}
              onMouseMove={() => setSelected(index)}
            >
              {label}
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
        <p role="status">{!active && "No matching command."}</p>
      </dialog>
    </>
  );
}
