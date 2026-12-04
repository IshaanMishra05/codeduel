# Engineering review and interview notes

The current ranked lifecycle, scoring transaction and worker model are documented in [Ranked CodeDuel](RANKED.md). The review below describes the earlier unranked checkpoint.

| Decision | Why it matters | Trade-off and test |
| --- | --- | --- |
| PostgreSQL serializes queue mutations | Two simultaneous joins could otherwise assign multiple opponents to a player. A transaction alone does not coordinate independent reads. | A single queue lock favors simple invariants over high throughput. The concurrent integration test starts three requests for two users and verifies a single session, participant-only closure and repeat-safe end. |
| Authenticated REST polling | The old STOMP commands accepted client-supplied identities. The frontend previously called room endpoints absent from the backend. | One authenticated contract covers initial state and reconnect. Polling adds up to one interval of display lag and serializes history reads. A browser test reloads an active session and interrupts its network connection. |
| Fail closed on code execution | The application host previously held both player code and database credentials. Process limits alone do not provide tenant isolation. | An isolated judge is a release dependency for ranked matches. Server-side rules block legacy submissions. Drafts and shared problems remain available. |
| Stable database migrations | Hibernate update provided no reviewable rollout sequence. | Flyway applies additive SQL and Hibernate validates mappings. A migration rehearsal registered a player against the entity-generated legacy schema, migrated, then signed in with the same credentials and primary key. |
| SVG portal and lazy Monaco | The landing page benefits from recognizable lettering. The editor needs workers and a significantly larger bundle. | Vector paths render without WebGL. Motion is optional. The editor is loaded separately and the browser test changes language, types code, reloads and verifies the draft. |
| Metrics with explicit provenance | Session participation proves activity, but says nothing about algorithm mastery. | The profile shows persisted Elo and participation separately. Achievements and replay use actual pairing records. |

## Security review

Registration assigns PLAYER on the server. Administrative writes and test-case reads require ADMIN. Player profiles exclude email and password. Legacy raw entity submission and socket routes are denied. Public profile links expose handles and session activity. Drafts and bearer tokens use device storage, so shared devices and cross-site scripting remain relevant risks. Public hosting needs HTTPS, origin configuration, backups, monitoring and abuse controls at the ingress. Compose includes an auth request limit in Nginx. Direct API access needs an equivalent gateway limit.

## Deployment gates

- Backend and client builds, clean frontend install and PostgreSQL-backed tests run locally.
- Browser coverage includes two real accounts, an active session, cancellation, saved drafts, history, leaderboard and role routing.
- The fresh schema and a representative entity-generated legacy schema were exercised. A copy of the target production database still needs a migration rehearsal.
- Container recipes and a GitHub Actions workflow are included. Hosted CI, container startup and a Railway rollout were not verified here.
- Rated competition, hidden-test adjudication, throughput under load and exactly-once rating transactions remain pending. The old rating routine is unreachable from the new session flow.
- No production deployment, production data modification, or dependency-security certification was performed.

## Measurement

On a shared Linux x86-64 executor reporting an AMD EPYC 7763, a single client sent 100 sequential GET requests to /api/problems over a persistent localhost connection after five warmups. With PostgreSQL 16.4 and five starter problems, median end-to-end time was 4.15 ms and p95 was 6.67 ms. This measures the catalogue read path at concurrency one. It does not measure matchmaking capacity or judge throughput.
