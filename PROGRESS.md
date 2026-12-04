# Engineering record

## Ranked release

The current branch supersedes the unranked checkpoint below. Ranked Python submissions run in the private WASI worker. The API records accepted and forfeited matches and updates Elo transactionally. See [ranked setup and release status](docs/RANKED.md).

## Earlier unranked checkpoint
Baseline 507a9ba. The Spring Boot 4.0.6 API and the React client disagree on login, room creation and leaderboard contracts. The original judge compiled and launched submissions on the server. Legacy STOMP commands accepted a supplied player ID. The frontend lockfile and vendored Windows binaries broke a clean Linux build.

1. P0 Remove host execution and close untrusted submission, identity and match mutation paths.
2. P1 Restore real authentication, atomic opponent pairing, reconnect and cancellation using PostgreSQL.
3. P2 Ship the portal, keyboard navigation, practice drafts and live competitive views with real data.
4. P3 Verify browser flows and document release gates for ranked judging and historical analytics.

Implemented the original letter sculpture as SVG with a static reduced-motion rendering, a native dialog command palette, problem search, local Monaco drafts, real leaderboard, deterministic player avatars, PostgreSQL pairing and recorded session milestones. Judging is disabled; unranked session closure does not write ratings.

## Verification and release decision

- A clean npm installation, strict TypeScript production build and frontend lint completed.
- Four Maven tests passed against a disposable PostgreSQL 16.4 instance, including concurrent duplicate queue entry and HTTP authorization checks.
- A representative upgrade from the Hibernate-generated legacy schema retained a registered player's credentials and primary key. Catalogue latency measurements are in docs/ENGINEERING.md.
- Only an unranked pairing workflow is available. An isolated judge and the ranked transaction path remain release gates. Live Railway, hosted CI and Docker Compose execution have not been verified.

## Branch handoff

The deliverable contains the source tree and an incremental Git bundle based on main at 507a9ba. To bring the exact commits into an existing clone, run the following from that clone, substituting the bundle's actual path.

```sh
git fetch /path/to/CodeDuel-Ranked.bundle refs/heads/feature/ranked-judge:refs/heads/feature/ranked-judge
git switch feature/ranked-judge
git log --oneline 507a9ba..HEAD
git diff --stat 507a9ba..HEAD -- . ':(exclude)frontend/node_modules' ':(exclude)frontend/dist'
```

Final Chromium production-preview run passed. It covered account registration and sign-in, two independent players, cancellation, confirmed pairing, refresh, an interrupted arena request followed by recovery, participant closure, replay navigation, achievement download, player/admin route separation, mobile layout, keyboard commands, editor focus mode, panel resizing and reloaded drafts. The capture directory contains eight actual browser screenshots from this run.
