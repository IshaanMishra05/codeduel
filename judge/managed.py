"""Optional operator-configured Judge0 CE integration for Java and C++."""
import base64
import json
import os
import urllib.request
import time

URL = os.environ.get("JUDGE0_URL", "").rstrip("/")
IDS = {lang: int(value) for lang, value in (
    ("java", os.environ.get("JUDGE0_JAVA_ID")), ("cpp", os.environ.get("JUDGE0_CPP_ID"))
) if URL and value}
if URL and not URL.startswith("https://"):
    raise ValueError("Configure an HTTPS Judge0 endpoint")


def evaluate(language, source, cases):
    headers = {"Content-Type": "application/json"}
    if token := os.environ.get("JUDGE0_TOKEN"):
        headers["X-Auth-Token"] = token
    deadline=time.monotonic()+32
    for case in cases:
        remaining=deadline-time.monotonic()
        if remaining<1: return "JUDGE_ERROR"
        payload = {"language_id": IDS[language], "enable_network": False,
                   "wall_time_limit": 5, "cpu_time_limit": 2, "memory_limit": 262144,
                   "max_file_size": 64, "number_of_runs": 1}
        for field, value in (("source_code", source), ("stdin", case["input"])):
            payload[field] = base64.b64encode(value.encode()).decode()
        request = urllib.request.Request(URL + "/submissions?base64_encoded=true&wait=true&fields=status,stdout",
                                         data=json.dumps(payload).encode(), headers=headers)
        with urllib.request.urlopen(request, timeout=min(8,remaining)) as response:
            result = json.loads(response.read(131072))
            code = result["status"]["id"]
        if code != 3:
            if code == 4: return "WRONG_ANSWER"
            if code == 5: return "TIME_LIMIT"
            if code == 6: return "COMPILE_ERROR"
            if 7 <= code <= 12: return "RUNTIME_ERROR"
            return "JUDGE_ERROR"
        output = base64.b64decode(result.get("stdout") or "", validate=True)
        if len(output) >= 65536:
            return "OUTPUT_LIMIT"
        if output.split() != case["expected"].encode().split():
            return "WRONG_ANSWER"
    return "ACCEPTED"
