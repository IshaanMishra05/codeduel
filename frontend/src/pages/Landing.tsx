import { Link } from "react-router-dom";
import { ArrowUpRight, Swords, Terminal } from "lucide-react";
import { Portal } from "../components/Portal";
import { SearchTrace } from "../components/SearchTrace";
import "./Landing.css";

export function Landing() {
  return (
    <main className="landing">
      <section className="hero">
        <div className="eyebrow">1v1 competitive programming</div>
        <Portal />
        <div className="pitch">
          <h1>
            Your code. Their code. <em>One winner.</em>
          </h1>
          <p>
            Race another developer to solve the same problem. First to pass
            every test wins.
          </p>
          <div className="actions">
            <Link className="primary" to="/duel">
              <Swords size={19} aria-hidden="true" /> Find a Duel{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
            <Link className="secondary" to="/practice">
              <Terminal size={19} aria-hidden="true" /> Practice Solo
            </Link>
          </div>
        </div>
      </section>
      <SearchTrace />
    </main>
  );
}
