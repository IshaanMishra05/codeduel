#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
project=${1:?Pass your billing-enabled Firebase project ID}
region=us-central1
for tool in gcloud firebase npm python3 openssl curl; do command -v "$tool" >/dev/null; done
g=(gcloud --quiet --project="$project")
runtime="codeduel-runtime@$project.iam.gserviceaccount.com"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
npm --prefix frontend ci
npm --prefix frontend run lint
npm --prefix frontend run build
"${g[@]}" services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com sqladmin.googleapis.com secretmanager.googleapis.com firebasehosting.googleapis.com iam.googleapis.com
for name in codeduel-judge-url codeduel-java-id codeduel-cpp-id codeduel-judge-token; do
  "${g[@]}" secrets versions describe latest --secret="$name" >/dev/null
done
if ! "${g[@]}" iam service-accounts describe "$runtime" >/dev/null 2>&1; then
  "${g[@]}" iam service-accounts create codeduel-runtime
fi
for key in codeduel-jwt codeduel-db-password; do
  if ! "${g[@]}" secrets describe "$key" >/dev/null 2>&1; then
    openssl rand -hex 48 | tr -d '\n' | "${g[@]}" secrets create "$key" --replication-policy=automatic --data-file=-
  fi
done
for key in codeduel-jwt codeduel-db-password codeduel-judge-url codeduel-java-id codeduel-cpp-id codeduel-judge-token; do
  "${g[@]}" secrets add-iam-policy-binding "$key" --member="serviceAccount:$runtime" --role=roles/secretmanager.secretAccessor >/dev/null
done
"${g[@]}" projects add-iam-policy-binding "$project" --member="serviceAccount:$runtime" --role=roles/cloudsql.client >/dev/null
if ! "${g[@]}" sql instances describe codeduel-db >/dev/null 2>&1; then
  "${g[@]}" sql instances create codeduel-db --database-version=POSTGRES_16 --edition=ENTERPRISE --cpu=2 --memory=7680MiB --region="$region" --availability-type=REGIONAL --backup-start-time=20:00 --enable-point-in-time-recovery --storage-auto-increase --deletion-protection
fi
if ! "${g[@]}" sql databases describe codeduel --instance=codeduel-db >/dev/null 2>&1; then
  "${g[@]}" sql databases create codeduel --instance=codeduel-db
fi
if ! "${g[@]}" sql users list --instance=codeduel-db --format='value(name)' | grep -Fxq codeduel; then
  "${g[@]}" sql users create codeduel --instance=codeduel-db --password="$("${g[@]}" secrets versions access latest --secret=codeduel-db-password)"
fi
if ! "${g[@]}" artifacts repositories describe codeduel --location="$region" >/dev/null 2>&1; then
  "${g[@]}" artifacts repositories create codeduel --repository-format=docker --location="$region"
fi
build_image() {
  local image="$region-docker.pkg.dev/$project/codeduel/$1"
  local digest
  digest=$("${g[@]}" builds submit "$2" --tag="$image" --format='value(results.images[0].digest)' --suppress-logs)
  [[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "Missing build digest for $1" >&2; return 1; }
  printf '%s@%s' "$image" "$digest"
}
api=$(build_image api .)
judge=$(build_image judge judge)
python3 deploy/firebase/service.py "$project" "$region" "$api" "$judge" >"$tmp/service.json"
"${g[@]}" run services replace "$tmp/service.json" --region="$region"
"${g[@]}" run services add-iam-policy-binding codeduel-api --region="$region" --member=allUsers --role=roles/run.invoker >/dev/null
url=$("${g[@]}" run services describe codeduel-api --region="$region" --format='value(status.url)')
check() {
  curl --fail --silent --show-error "$1/api/health/ready" >/dev/null
  curl --fail --silent --show-error "$1/api/arena/languages" | python3 -c 'import json,sys; assert set(json.load(sys.stdin)["languages"]) >= {"cpp","java","python"}'
}
check "$url"
firebase deploy --project "$project" --only hosting --non-interactive
check "https://$project.web.app"
