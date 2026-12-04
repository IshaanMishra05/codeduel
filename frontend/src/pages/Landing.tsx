import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ArrowRight,
  Swords,
  Terminal,
  GitBranch,
} from "lucide-react";
import { Portal } from "../components/Portal";
export function Landing() {
  return (
    <main className="landing">
      <section className="hero">
        <div className="ruler">
          <span>
            <i /> THE COMPETITIVE CODE EDITOR
          </span>
          <span>ARENA / INDEX</span>
        </div>
        <div className="board">
          <span className="mark tl">+</span>
          <span className="mark tr">+</span>
          <Portal />
          <span className="sample" aria-hidden="true">
            ƒ(x) → solution
          </span>
          <span className="verdict-art" aria-hidden="true">
            SAMPLE &nbsp; ✓ Accepted &nbsp; / &nbsp; +16 Elo
          </span>
          <span className="spec" aria-hidden="true">
            FIG 01 — LETTER PORTAL
          </span>
        </div>
        <div className="pitch">
          <div>
            <h1>
              Your code. Their code.
              <br />
              <em>One winner.</em>
            </h1>
            <p>
              Meet another developer over the same problem,
              <br className="desktop" /> or take a challenge at your own pace.
            </p>
          </div>
          <div className="actions">
            <Link className="primary" to="/duel">
              <Swords size={18} /> Find a Duel <ArrowUpRight size={19} />
            </Link>
            <Link className="secondary" to="/practice">
              <Terminal size={18} /> Practice Solo <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
      <section className="paths">
        <h2>Pick your workspace.</h2>
        {[
          [Swords, "Duel lobby", "Pair up on a shared problem.", "/duel"],
          [
            Terminal,
            "Practice studio",
            "Choose a problem and write a draft.",
            "/practice",
          ],
          [
            GitBranch,
            "Leaderboard",
            "Explore the player rankings.",
            "/leaderboard",
          ],
        ].map(([Icon, title, desc, path]) => {
          const I = Icon as typeof Terminal;
          return (
            <Link to={String(path)} key={String(path)}>
              <I />
              <div>
                <strong>{String(title)}</strong>
                <p>{String(desc)}</p>
              </div>
              <ArrowUpRight size={18} />
            </Link>
          );
        })}
      </section>
    </main>
  );
}
