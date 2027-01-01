# Running ranked CodeDuel

## Play locally

From the project root, create a local .env file with PGPASSWORD and JWT_SECRET using the README commands. Start the four services with `docker compose up --build`. Open http://localhost:5173 in two separate browser profiles, register two accounts and choose **Find a Duel → Ranked → Find opponent** in both. Both players receive the same problem. Choose Python, read the input from standard input, print the answer and click **Submit solution**.

The API keeps source code and raw judge output out of the opponent's responses. Accepted practice solutions do not affect standings. A wrong answer, runtime error, timeout, output limit or worker error cannot settle a ranked match. Both players learn the problem ID only after pairing. A player may cancel a waiting match with `DELETE /api/arena/{id}`. A late cancellation on an active ranked duel returns HTTP 409 and leaves scores unchanged. Only an explicit `POST /api/arena/{id}/forfeit` forfeits that duel. Forfeiting an active ranked match awards a win to the opponent. Both players see the result after the next lobby refresh.

## How scoring works

The first passing verdict that Spring Boot commits while the match is active wins. A PostgreSQL row lock serializes accepted verdicts, expiry and forfeiture. The transaction locks the two player rows in ID order, computes Elo with K=32, updates both ratings, records the win and loss, and closes the match with its winner and rating delta. If the transaction rolls back, all of those writes roll back. Two players starting at 1200 finish at 1216 and 1184. If a ranked session reaches one hour without settlement, it closes unrated.

The submission API authenticates the player, verifies membership and reserves a unique request ID. Judging runs outside the database transaction. The case snapshot taken when the session opens ensures that later administrator edits apply only to future ranked sessions. Tests compare output by whitespace-separated tokens.

## Recover a submission

If a response is lost, choose **Retry submission** with the original draft. If the server reports `PENDING`, use **Check verdict**. Both actions send the same request ID. A draft change starts a new attempt on submission. Reloading never submits automatically. The editor can recover an outstanding ID for 24 hours in the same tab when session storage and the matching draft are available. With storage blocked, keep the page open.

Ranked and practice requests have separate ID namespaces. Send the same UUID, player, target, language and exact source to retrieve a result without another judge run or quota charge. Flyway V10 stores a fingerprint for new submissions and leaves prior ranked records intact. Practice IDs are optional for older clients and practice receipts are eligible for cleanup after 24 hours. A retry of a reservation still pending after two minutes marks it as `JUDGE_ERROR`. A new run after a terminal verdict needs a fresh UUID.

## Worker setup

The standard Docker Compose stack includes the private judge and bundled Python execution. It downloads a checksum-pinned CPython 3.12 WASI binary when building the image. Each test gets a fresh Wasmtime store. Guest capabilities consist of stdin, stdout and stderr. The worker passes no preopened host directories, network sockets, inherited environment variables or database credentials into the guest. Each store has a 96 MiB linear memory ceiling, an instruction-fuel budget and a three-second execution deadline. Each output file is capped at 64 KiB. These limits include interpreter startup.

To start the worker without Docker on Linux:

```sh
cd judge
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python install_runtime.py
python server.py
```

The worker listens on port 8090. The API defaults to http://127.0.0.1:8090. For separate hosts set JUDGE_URL on the API to the **private** worker URL. Bind or firewall the worker to an internal network. Public browsers only access the frontend and Spring endpoints.

### Java and C++

The editor supports all three languages. The default worker advertises Python. Operators can additionally configure a private or licensed Judge0 CE endpoint that supports synchronous submissions, disables guest networking, enforces execution limits, and has the desired Java and C++ runtimes installed. Set JUDGE0_URL to its HTTPS base URL, JUDGE0_JAVA_ID and/or JUDGE0_CPP_ID to the IDs reported by that instance, and JUDGE0_TOKEN if required. Supply these to the judge service only. Enabling this adapter sends submitted source, input and expected output to that endpoint. Verify a real passing and failing submission with each enabled language before exposing it to users.

## Operations and verification

- Check `/api/arena/languages` through the frontend and `/ready` on the private worker. When the API reports no supported languages, new ranked entries and new submissions return HTTP 503. If a ready worker lacks the requested language, a new submission returns HTTP 400. Neither rejection consumes an attempt. Stored results remain available by request ID.
- The editor marks unavailable languages as **editor only** and keeps their drafts accessible. If the browser cannot verify availability, use **Recheck judge** in the editor or ranked lobby. Casual pairing works independently of the judge.
- Only administrators can load or replace hidden cases through the admin dashboard. Problems with an empty suite remain available in the catalogue and are excluded from ranked matchmaking.
- Flyway V4 adds ranked fields, attempt IDs and cases. V5 snapshots ranked cases and stores practice rate-limit windows. Existing sessions remain casual.
- The worker limits concurrent execution and Spring caps admission. Infrastructure failures return JUDGE_ERROR. Failed attempts can be submitted again. Long-lived job queues, automatic retry after a server restart and abuse monitoring remain future improvements.
- For a disposable integration environment, start PostgreSQL, the worker, backend and frontend. Run `./mvnw verify`, `npm ci && npm run lint && npm run build` in frontend, then `python tests/ranked_browser.py` and `python tests/browser_smoke.py` from the root. Browser tests require Playwright Chromium.
- For Railway, deploy the database, API, private judge and frontend as separate services. Set the API's PG variables, JWT_SECRET, APP_ORIGIN and JUDGE_URL. Set API_UPSTREAM on the frontend to the API service’s private HTTP URL (for example, http://api.railway.internal:8080 if that is the service DNS and port). The Nginx template reads PORT from the platform. Keep the judge private. The downloadable branch has not been deployed to Railway.
