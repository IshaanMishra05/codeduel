"""Run real Java/C++ practice, ranked, outage and recovery checks in a disposable stack."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
PROJECT = "codeduel-check-" + secrets.token_hex(6)
ENV = dict(os.environ, PGPASSWORD=secrets.token_hex(24), JWT_SECRET=secrets.token_hex(48),
           JUDGE0_URL="", JUDGE0_JAVA_ID="", JUDGE0_CPP_ID="", JUDGE0_TOKEN="")
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def compose(*args, capture=False):
    return subprocess.run(["docker", "compose", "-p", PROJECT, "-f", "compose.yaml",
                           "-f", "tests/compose.native.yaml", *args], cwd=ROOT, check=True,
                          env=ENV, text=True, stdout=subprocess.PIPE if capture else None).stdout


def api(path, user=None, body=None):
    headers = {"Content-Type": "application/json"}
    if user:
        headers["Authorization"] = "Bearer " + user["token"]
    request = urllib.request.Request(BASE + path, headers=headers,
                                     data=None if body is None else json.dumps(body).encode())
    with HTTP.open(request, timeout=50) as response:
        return json.load(response)


def ready():
    seen = []
    for _ in range(60):
        try:
            seen = api("/arena/languages")["languages"]
            if set(seen) == {"python", "java", "cpp"}:
                return
        except OSError:
            pass
        time.sleep(2)
    raise RuntimeError(f"Missing judge languages, saw {seen}")


def test(language, template, solution, failures):
    users = [api("/auth/register", body={"username": name, "email": name + "@example.test",
                                       "password": secrets.token_urlsafe(20)})
             for name in (language + "_host", language + "_guest")]
    host, guest = users

    def ratings():
        return [api("/players/" + str(u["user"]["id"]))["player"]["eloRating"] for u in users]

    def attempt(code):
        return {"requestId": str(uuid.uuid4()), "language": language,
                "source": template.replace("BODY", code)}

    problem = next(p for p in api("/problems") if p["title"] == "Signal Streak")
    assert api("/arena/practice/" + str(problem["id"]), host, attempt(solution))["verdict"] == "ACCEPTED"
    assert ratings() == [1200, 1200]
    # Seed only this disposable session with the known practice suite. Keep all other
    # problems and cases intact. The regular browser test exercises random draws.
    waiting = api("/arena?ranked=true", host, {})
    assert waiting["phase"] == "WAITING"
    session = int(waiting["id"])
    problem_id = int(problem["id"])
    compose("exec", "-T", "db", "psql", "-U", "codeduel", "-v", "ON_ERROR_STOP=1", "-c", f"""
        BEGIN;
        UPDATE duel_sessions SET problem_id={problem_id} WHERE id={session} AND phase='WAITING';
        DELETE FROM session_cases WHERE session_id={session};
        INSERT INTO session_cases SELECT {session},id,input,expected FROM judge_cases WHERE problem_id={problem_id};
        COMMIT;""")
    match = api("/arena?ranked=true", guest, {})
    assert match["id"] == session and match["phase"] == "ACTIVE" and match["problemId"] == problem_id
    path = "/arena/" + str(session) + "/submit"
    for expected, code in failures.items():
        verdict = api(path, host, attempt(code))["verdict"]
        assert verdict == expected, (language, expected, verdict)
        assert ratings() == [1200, 1200] and api("/arena", guest)[0]["phase"] == "ACTIVE"
        print(language, verdict, "ratings unchanged", flush=True)

    compose("stop", "native")
    assert api("/arena/languages")["languages"] == ["python"]
    assert api(path, host, attempt(solution))["verdict"] == "JUDGE_ERROR"
    assert ratings() == [1200, 1200] and api("/arena", guest)[0]["phase"] == "ACTIVE"
    compose("start", "native")
    ready()
    payload = attempt(solution)
    for _ in range(2):
        assert api(path, host, payload)["verdict"] == "ACCEPTED"
        assert ratings() == [1216, 1184]
    assert api("/arena", guest)[0]["winner"] == host["user"]["username"]
    print(language, "practice, outage, recovery, ranked win and retry passed", flush=True)


if __name__ == "__main__":
    try:
        compose("up", "--build", "-d", "api", "judge")
        BASE = "http://" + compose("port", "api", "8080", capture=True).strip() + "/api"
        ready()
        test("java", """import java.util.*;
            public class Main { public static void main(String[] args) throws Exception { BODY } }""",
             """Scanner sc = new Scanner(System.in);
             int n=sc.nextInt(), prev=sc.nextInt(), best=1, cur=1;
             for(int i=1;i<n;i++){ int x=sc.nextInt(); cur=x>prev ? cur+1 : 1;
                 best=Math.max(best,cur); prev=x; }
             System.out.println(best);""", {
                 "WRONG_ANSWER": "System.out.println(3);",  # passes only the first case
                 "COMPILE_ERROR": "bad syntax",
                 "RUNTIME_ERROR": "throw new Exception();",
                 "OUTPUT_LIMIT": 'System.out.print("x".repeat(70000));',
                 "TIME_LIMIT": "while(true) {}",
             })
        test("cpp", """#include <iostream>
            #include <string>
            using namespace std;
            int main() { BODY }""",
             """int n,prev,best=1,cur=1; cin>>n>>prev;
             for(int i=1,x;i<n;i++){ cin>>x; cur=x>prev ? cur+1 : 1;
                 best=max(best,cur); prev=x; }
             cout<<best<<' ';""", {
                 "WRONG_ANSWER": "cout<<3;",
                 "COMPILE_ERROR": "bad syntax",
                 "RUNTIME_ERROR": "return 1;",
                 "OUTPUT_LIMIT": "cout<<string(70000,'x');",
                 "TIME_LIMIT": "for(;;){}",
             })
    except Exception:
        compose("logs", "--tail=80", "native", "judge", "api")
        raise
    finally:
        compose("down", "--volumes", "--remove-orphans")
