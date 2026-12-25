# CodeDuel release review

The release is suitable for a supervised pilot after a successful staging deployment. Public ranked launch still has open acceptance criteria.

| Area | Evidence in the release | Outstanding work |
| --- | --- | --- |
| Authentication | BCrypt password hashing, signed JWTs and server-side admin role checks. | Login and registration have no dedicated throttling in the application. The JWT persists in browser local storage for up to 24 hours. Add abuse controls and review session lifetime, revocation and storage before public signup. |
| Competitive integrity | RankedJudge checks match membership, takes locks and commits result and Elo atomically. Previous local tests exercised duplicate settlement. | V4__ranked_duels.sql publishes starter test inputs and expected outputs. Keep these for practice and provide independent private suites for ranked use. |
| Execution | Python runs with WASI memory, time and output limits. Java and C++ use the configured Judge0 endpoint. | Verify the deployed provider using representative programs, compilation errors, timeouts and unavailable-provider behavior. The judge accepts one simultaneous job per worker. Measure latency and rejection rates at expected concurrency. |
| Persistence and operations | Versioned Flyway migrations, readiness probe, database backups and point-in-time recovery in the provisioning script. | Exercise a restore into a separate database and verify monitoring, alerts and operating costs. Live Firebase deployment and a two-player acceptance match remain pending. |
| Frontend | A bundled Monaco editor, keyboard command palette, local drafts, error states and search visualization. Browser checks covered the landing experience on desktop and mobile. | The lazy editor module is roughly 671 kB gzipped. Measure editor time-to-interactive on a midrange mobile device. |
| Verification | CI defines PostgreSQL-backed tests and browser flows. Frontend lint and build plus targeted Chromium checks passed in this review. | A fresh Maven run was blocked while downloading Maven. Passing historical reports are not a current full-stack run. |

The landing animation compares two real search algorithms on a fixed input. Its colors and timings are illustrative. Player records and ranked state are independent of that demonstration.
