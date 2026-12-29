# CodeDuel release review

**Decision for 30 December 2026** — Keep public ranked registration closed until the staging checks below pass. The Python path is ready for a supervised staging trial.

## Verified in this revision

- Two Chromium sessions registered disposable accounts against Spring Boot, PostgreSQL 16 and a private Python WASI worker. A wrong answer preserved both 1200 ratings. A passing solution produced 1216 and 1184. Two concurrent correct answers settled once, and retrying the winning request preserved the result.
- A queued player cannot read the draw before pairing. A late cancellation returns HTTP 409 once a ranked game starts. An explicit forfeit awards the opponent a win. An accepted practice submission leaves ratings untouched.
- The Java generator produced 600 cases across five problems. Independent Python reference solutions agreed on all expected outputs.
- A closed duel with one incorrect and one accepted submission produced two recorded Python attempts and one solve. The public problem map omitted that duel while it was live. Profile activity records pairing, including casual games. Activity alone earns no ranked win.
- Browser tests covered the keyboard palette, the portal with and without motion, filters, device drafts, returning to practice after signup, pairing, reconnect, session revocation, replay and two PNG downloads. The screenshots in this directory use disposable users.
- A clean frontend install, lint and production build passed. The full npm audit reported zero known vulnerabilities at review time. Monaco pins an older DOMPurify version, so the package manifest overrides it to 3.5.2. Recheck that override on Monaco upgrades. The npm result covers the JavaScript tree only.

## Gates before public ranked play

| Priority | Evidence still needed | Acceptance check |
| --- | --- | --- |
| Blocker | Hosted end-to-end play | Run a two-account match through the Firebase Hosting URL. Confirm HTTPS cookie handling, forwarded client identity and login throttling, logout revocation, reconnect and persisted ratings after a backend restart. |
| Blocker for Java and C++ | Private Judge0 integration | Only advertise languages that pass readiness checks. Verify correct, incorrect, non-compiling, timed-out and unavailable-provider cases on each enabled runtime. Confirm failure leaves Elo unchanged. |
| Blocker | Concurrent load and isolation | The worker accepts one job at a time. Measure queue time, completion time and busy responses with simultaneous matches, mixed languages and slow programs. Test worker loss and recovery. Confirm no judge ingress from public networks. |
| Blocker | Data recovery and monitoring | Restore a backup into a fresh database. Exercise migrations on production-shaped data, compare player and session totals, verify alerts on API failures and judge errors, then practice rollback. |
| Before wider rollout | Fairness and scale | Expand the five-problem starter set. Test repeat opponents, queue abandonment and rating manipulation. Bound leaderboard queries as the player population grows. Verify the leaderboard under concurrent updates. |
| Before wider rollout | Client performance and accessibility | The lazy editor is about 718 kB gzipped. Measure the first editable keystroke on a midrange phone, check screen-reader navigation, and test slow networks and restricted device storage. |

The API now binds signed tokens to a player ID and issuer. Existing API clients using older tokens must authenticate again. Browser cookie sessions retain their existing format. Apply Flyway V8 and V9 before running the new API. Coordinate the client upgrade with the dedicated forfeit endpoint described in [the ranked guide](RANKED.md).

## Reproduction

Use a disposable environment following [the setup guide](../README.md). Run the following checks from the repository root with the API, worker and frontend preview listening on their test ports for both browser scripts.

```sh
./mvnw verify
python tests/generated_cases.py
npm --prefix frontend ci
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix frontend audit
python tests/ranked_browser.py
python tests/browser_smoke.py
```
