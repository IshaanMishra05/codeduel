"""Private, compile-once protocol. Expected results never enter the native container."""
import base64
import json
import os
import socket
import time
from contextlib import closing

SOCKET = os.getenv("NATIVE_SOCKET")
LANGUAGES = ("java", "cpp")
FAILURES = {"RUNTIME_ERROR", "TIME_LIMIT", "OUTPUT_LIMIT"}


def connected():
    if not SOCKET:
        return False
    try:
        with socket.socket(socket.AF_UNIX) as sock:
            sock.settimeout(0.25)
            sock.connect(SOCKET)
        return True
    except OSError:
        return False


def evaluate(language, source, cases):
    deadline = time.monotonic() + 33
    with socket.socket(socket.AF_UNIX) as sock:
        sock.settimeout(1)
        sock.connect(SOCKET)
        with closing(sock.makefile("rb")) as stream:
            def exchange(**message):
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError()
                sock.settimeout(remaining)
                sock.sendall(json.dumps(message, ensure_ascii=False).encode() + b"\n")
                return json.loads(stream.readline(98304))

            status = exchange(language=language, source=source)["status"]
            if status != "COMPILED":
                return "COMPILE_ERROR" if status == "COMPILE_ERROR" else "JUDGE_ERROR"
            for case in cases:
                result = exchange(input=case["input"])
                status = result["status"]
                if status != "OK":
                    return status if status in FAILURES else "JUDGE_ERROR"
                output = base64.b64decode(result["stdout"], validate=True)
                if len(output) >= 65536:
                    return "OUTPUT_LIMIT"
                if output.split() != case["expected"].encode().split():
                    return "WRONG_ANSWER"
    return "ACCEPTED"
