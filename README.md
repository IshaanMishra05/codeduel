# CodeDuel

Two developers, one problem and two private editors. CodeDuel currently supports **ranked duels, casual pairing and judged solo practice**. The animated wordmark pairs custom SVG letters with a ribbed portal rendered offline.

On desktop, the workspace loads Monaco when you open a problem. Touch devices use a native text editor with shortcuts for indentation, brackets and punctuation. Focus mode follows the visible screen as the on-screen keyboard opens and closes.

![CodeDuel landing page](docs/screenshots/landing.png)

## Try the application locally

For Docker Compose, copy the template and generate local secrets.

```sh
cp .env.example .env
printf 'PGPASSWORD=%s\nJWT_SECRET=%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 48)" > .env
docker compose up --build
```

Open **http://localhost:5173**. The default match type is Ranked. Choose **Practice Solo** to use the editor immediately. For pairing, register two accounts in independent browser profiles, choose **Find a Duel**, then **Find opponent** in each. Visit **Profile** for activity, ranked performance and session replay. Use Ctrl+K or Cmd+K to navigate. Queue entries expire after five minutes. An active session closes after one hour or when either player ends it.

The local Compose configuration binds the frontend to loopback and keeps the API and database on the private Compose network. Public deployment requires an HTTPS ingress, the external origin in `APP_ORIGIN`, and persistent PostgreSQL storage. Set a stable secret before deploying. Rotating it expires existing tokens.

### Run without Docker

Use JDK 21, Maven Wrapper, PostgreSQL 16 and Node 24. Start the [private Python worker](docs/RANKED.md#worker-setup) for ranked matches and solo submissions. Create a local database and a user with permission to migrate that database. Export `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` and `JWT_SECRET`. The signing secret must contain at least 32 bytes. Run `./mvnw spring-boot:run` in the root. In a second terminal run `cd frontend && npm ci && npm run dev`. Open http://localhost:5173. The Vite server proxies /api to the backend on port 8080. For 127.0.0.1 access set `APP_ORIGIN=http://127.0.0.1:5173` in the backend environment.

### Player experience

| Experience | Source of truth |
| --- | --- |
| Searchable practice problems and Java, Python and C++ drafts | PostgreSQL problem library, browser-local per-player, per-problem, per-language drafts |
| Opponent reveal and reconnect | Authenticated membership in a PostgreSQL session |
| Replay | Queue, pairing and closure timestamps, plus your own submission times, recorded languages and verdicts in completed ranked duels |
| Leaderboard and public profiles | Persisted player rating, wins, losses and match count |
| Activity heatmap and paired-programmer achievement | Actual paired sessions over a rolling 84-day UTC window |
| Ranked problem map and language usage | Graded attempts in completed ranked duels. Pre-tracking attempts have no language label. |
| Shareable profiles, results and achievements | Public profile links and locally rendered PNGs |
| Admin catalogue creation and deletion | Server-checked administrator role |

| Paired workspace | Player profile |
| --- | --- |
| ![Two-player workspace](docs/screenshots/paired.png) | ![Player profile and replay](docs/screenshots/profile.png) |

[Mobile landing](docs/screenshots/mobile.png) · [Practice](docs/screenshots/library.png) · [Editor](docs/screenshots/studio.png) · [Lobby](docs/screenshots/lobby.png) · [Ranked performance](docs/screenshots/ranked-profile.png) · [Standings](docs/screenshots/leaderboard.png)

The screenshots come from browser tests with disposable accounts. Exported cards are editable graphics. Public profile links show current database records. See the [release assessment](docs/RELEASE-REVIEW.md) before connecting a public service.

## Architecture

React, TypeScript and Vite deliver the client. Spring Boot 4, Java 21 and PostgreSQL implement authentication, catalogue access, player profiles and session state. Nginx serves the built client and proxies the API in Compose. The editor worker and its language definitions ship with the web application.

```mermaid
stateDiagram-v2
  [*] --> WAITING: First player enters
  WAITING --> ACTIVE: Second player enters
  WAITING --> CLOSED: Cancel or expire
  ACTIVE --> CLOSED: End or expire
  CLOSED --> [*]
```

In ranked mode a verified accepted solution or a confirmed forfeit records the winner. A transaction-scoped PostgreSQL advisory lock serializes queue entry and cancellation across instances. Polls check expiry for the caller without taking the global matchmaking lock. A repeated join first returns the player's existing session. The second player claims the oldest waiting session. A late cancellation cannot forfeit a ranked match. The client confirms forfeiture before posting to the dedicated endpoint. Client animation and elapsed time have no authority over these transitions. The client refreshes the authoritative state every three seconds. A sleeping tab or network interruption can delay the display.

`duel_sessions` references two users and one published problem. Legacy tables for matches, match players, submissions and test cases are retained for existing installations. The public UI uses the new session API. Sessions preserve history by referencing the problem, so an in-use problem may not be deleted.

### Judging and ranked play

The default deployment includes an isolated Python WASI worker. Ranked submissions now run against a frozen set of hidden tests. An accepted verdict settles the match and updates both Elo ratings exactly once. Two equally rated players at 1200 finish at 1216 and 1184. Casual sessions and practice never affect Elo.

Java and C++ execution require a configured Judge0 service. See [ranked setup and language support](docs/RANKED.md) for private worker configuration, resource limits and reproducible tests.

![Verified ranked result](docs/screenshots/ranked-result.png)

### Migrations and recovery

Flyway V1 defines the supported legacy schema, V2 adds sessions, V3 installs five original practice problems, V4 adds ranked results and V5 freezes test suites per session. V6 and V7 add generated cases, authentication limits and revocable browser sessions. V8 indexes lobby membership. V9 records the language of new ranked attempts. V10 adds submission retries. V11 and V12 index leaderboard and replay queries. Hibernate validates the schema at startup. Flyway baselines a non-empty database without migration history at version zero. Rehearse adoption on a restored copy first. Custom constraints or divergent production schemas need separate review.

Back up with `pg_dump -Fc -f codeduel.dump "$DATABASE_URL"`. Restore to a separate empty database with `pg_restore --exit-on-error --no-owner -d "$RESTORE_URL" codeduel.dump`. Verify readiness, login, problem count and representative player records before switching traffic. Keep the database volume and backups when replacing application containers.

#### Rehearse recovery locally

Verify CodeDuel runs `PostgresRecoveryTest` automatically. To run just this test, use JDK 21 and a local Docker engine with the `postgres:16` image available on `/var/run/docker.sock`.

```sh
CODEDUEL_TEST_RECOVERY=1 ./mvnw -Dtest=PostgresRecoveryTest test
```

The test starts a disposable PostgreSQL 16 cluster on a random loopback port. It ignores application database credentials and keeps all data and dumps in memory inside the container. It restores three custom-format backups into separate empty databases.

1. Adopt a populated legacy schema at baseline zero and migrate it to V9.
2. Restore a V9 ranked duel and upgrade the copy through the latest migration.
3. Restore the upgraded database and verify that Flyway validates its history and applies zero further migrations.

The test compares player ratings and duel records, checks the authored judge case, verdict and indexes, then inserts a new session to check sequence recovery. It removes the container after the test, including on assertion failure. A passing rehearsal covers the test fixtures only. Validate actual backup retention and recovery separately before release.

### API and tests

See [the API contract](docs/openapi.yaml), [engineering notes](docs/ENGINEERING.md) and [release record](PROGRESS.md). Archived setup documents describe an earlier application.

```sh
./mvnw verify
cd frontend && npm ci && npm run lint && npm run build
```

Browser sessions use a revocable HttpOnly cookie. API bearer tokens now identify players by permanent database ID. API clients with older username-based tokens must sign in again after this upgrade.

Use a dedicated disposable PostgreSQL database for tests. Start the backend and frontend preview, then from the repository root run `python -m pip install playwright`, `python -m playwright install chromium` then `python tests/ranked_browser.py` and `python tests/browser_smoke.py` with the worker running. Set CHROMIUM_PATH only when using an installed Chromium executable. The smoke test registers disposable players and writes real screenshots under docs/screenshots. GitHub Actions is configured to run both builds and the browser scenario.

CI also checks problem administration in Chromium. To include that scenario locally, install `psql`, point the PostgreSQL environment variables at the same disposable database on loopback as the backend, and run `CODEDUEL_TEST_ADMIN=1 python tests/browser_smoke.py` against the default preview URL. The scenario registers a temporary player, grants only that fixture the admin role, then removes it after the test.

Firebase deployment instructions are in [docs/FIREBASE.md](docs/FIREBASE.md).

### Keyboard and screen reader checks

The browser tests inspect Chromium’s accessibility tree and exercise keyboard navigation. To check spoken feedback with a screen reader, use a profile with a completed ranked duel and at least one graded submission.

1. Tab to the activity grid. Check that Up and Down announce adjacent dates and session counts, and Left and Right move one week. Ctrl+Home and Ctrl+End reach the first and last days.
2. Tab to a ranked problem. Check its title, accepted count and attempts. Press Ctrl+K or Cmd+K, move through commands with the arrow keys, then type a search with no matches. Check that the empty result is announced and Escape returns focus to the problem.
3. Open a recent session with Enter. Use the replay slider and check that the announced milestone agrees with the selected event.
