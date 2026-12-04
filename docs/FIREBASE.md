# Deploy CodeDuel to Firebase

Use an existing Firebase project on the Blaze plan with its default Hosting site, an authenticated Google Cloud CLI and Firebase CLI, Node 22.12+ or 24, Bash, Python 3, curl and OpenSSL. Run the deployment from a trusted workstation with project provisioning rights. Cloud Build's build identity needs permission to write images to Artifact Registry. The default region in the script and firebase.json is us-central1. Use a dedicated project. This creates billable regional PostgreSQL, Cloud Run capacity, image storage, builds and secret versions. Judge service usage may be billed separately.

## Connect the Java and C++ judge

Provision a licensed or private HTTPS Judge0 CE service that accepts synchronous submissions, supports the X-Auth-Token header, allows the supplied resource limits and disables guest networking. Source code and test inputs are sent to that provider. Read its /languages endpoint to find its Java and C++ IDs. A RapidAPI-only credential uses different headers and is incompatible with this adapter.

In the Firebase project's Google Cloud console, enable Secret Manager and create the following secrets with one enabled version each. Enter raw values without trailing newlines.

| Secret | Value |
| --- | --- |
| codeduel-judge-url | HTTPS Judge0 base URL |
| codeduel-judge-token | Judge0 authentication token |
| codeduel-java-id | Numeric ID for the installed Java runtime |
| codeduel-cpp-id | Numeric ID for the installed C++ compiler |

## Publish

Run `deploy/firebase/deploy.sh YOUR_PROJECT_ID` from the repository root. The script builds the frontend, provisions the database with regional availability, backups and point-in-time recovery, builds the API and judge images, then deploys them with a Cloud SQL Auth Proxy in a multi-container Cloud Run service. Only the Spring API is exposed to HTTP callers. The worker runs real passing and failing probes for each configured native language before accepting traffic. The script checks database health and advertised languages before and after publishing Hosting. Existing data from another installation requires a separate PostgreSQL migration before switching traffic.

Open https://YOUR_PROJECT_ID.web.app in two browser profiles, register distinct players, enter ranked matchmaking and submit a failing and passing solution. Verify that both results agree, that the winner and loser ratings move once and that refreshing preserves the outcome. Run practice submissions in each language and verify that practice leaves the leaderboard unchanged. The application requires at least one ranked problem with hidden cases.

Keep the image digests and Hosting release for rollback. Firebase Hosting version rollback can restore pinned Cloud Run revisions. Review database migrations separately before rolling back application code. Configure billing and Cloud Monitoring alerts in the destination project, including judge errors, exhausted database connections and failed backups.
