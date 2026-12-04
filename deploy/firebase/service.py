"""Render a Cloud Run Knative service using immutable Cloud Build image digests."""
import json
import sys

project, region, api, judge = sys.argv[1:]
account = f"codeduel-runtime@{project}.iam.gserviceaccount.com"

def env(name, value):
    return {"name": name, "value": value}

def secret(name, key):
    return {"name": name, "valueFrom": {"secretKeyRef": {"name": key, "key": "latest"}}}

def container(name, image, port, memory, path=None):
    probe = {"httpGet": {"path": path, "port": port}} if path else {"tcpSocket": {"port": port}}
    return {"name": name, "image": image, "resources": {"limits": {"cpu": "1", "memory": memory}},
            "startupProbe": {**probe, "periodSeconds": 4, "timeoutSeconds": 3, "failureThreshold": 50}}

spring = container("api", api, 8080, "1Gi", "/api/health/ready")
spring["ports"] = [{"containerPort": 8080}]
spring["env"] = [env("PGHOST", "127.0.0.1"), env("PGPORT", "5432"), env("PGDATABASE", "codeduel"),
                 env("PGUSER", "codeduel"), env("JUDGE_URL", "http://127.0.0.1:8090"),
                 env("APP_ORIGIN", f"https://{project}.web.app"), env("SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE", "5"),
                 secret("PGPASSWORD", "codeduel-db-password"), secret("JWT_SECRET", "codeduel-jwt")]
worker = container("judge", judge, 8090, "2Gi", "/ready")
worker["env"] = [env("PORT", "8090")] + [secret(name, key) for name, key in [
    ("JUDGE0_URL", "codeduel-judge-url"), ("JUDGE0_JAVA_ID", "codeduel-java-id"),
    ("JUDGE0_CPP_ID", "codeduel-cpp-id"), ("JUDGE0_TOKEN", "codeduel-judge-token")]]
sql = container("sql", "gcr.io/cloud-sql-connectors/cloud-sql-proxy:2.18.2", 5432, "256Mi")
sql["args"] = ["--structured-logs", "--address=127.0.0.1", "--port=5432", f"{project}:{region}:codeduel-db"]
# The platform probes the container IP. The proxy only accepts loopback connections.
sql["startupProbe"] = {"httpGet": {"path": "/startup", "port": 9801}, "periodSeconds": 3, "failureThreshold": 40}
sql["args"] += ["--health-check", "--http-address=0.0.0.0", "--http-port=9801"]
annotations = {"run.googleapis.com/container-dependencies": json.dumps({"api": ["sql", "judge"]}),
               "run.googleapis.com/execution-environment": "gen2", "autoscaling.knative.dev/maxScale": "12",
               "autoscaling.knative.dev/minScale": "1", "run.googleapis.com/startup-cpu-boost": "true"}
print(json.dumps({"apiVersion": "serving.knative.dev/v1", "kind": "Service",
                  "metadata": {"name": "codeduel-api"}, "spec": {"template": {"metadata": {"annotations": annotations},
                  "spec": {"serviceAccountName": account, "containerConcurrency": 4, "timeoutSeconds": 55,
                           "containers": [spring, worker, sql]}}}}, indent=2))
