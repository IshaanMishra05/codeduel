"""Only offer a compiler that has passed a real input, output and wrong-answer check."""
import threading
import time

import managed
import native_client

PROBES = {
    "java": """public class Main {
        public static void main(String[] args) throws Exception {
            System.out.println(System.in.read() + 1);
        }
    }""",
    "cpp": "#include <iostream>\nint main() { std::cout << std::cin.get() + 1; }",
}
# An operator selecting Judge0 controls exactly which languages are enabled.
LOCAL = bool(native_client.SOCKET and not managed.URL)
CONFIGURED = tuple(native_client.LANGUAGES if LOCAL else managed.IDS)
run = native_client.evaluate if LOCAL else managed.evaluate
_lock = threading.Lock()
_ready = set()


def unavailable(language):
    with _lock:
        _ready.discard(language)


def languages():
    if LOCAL and not native_client.connected():
        with _lock:
            _ready.clear()
    with _lock:
        return [language for language in CONFIGURED if language in _ready]


def evaluate(language, source, cases):
    try:
        result = run(language, source, cases)
    except Exception as error:
        print(f"{language} judge unavailable: {type(error).__name__}", flush=True)
        result = "JUDGE_ERROR"
    if result == "JUDGE_ERROR":
        unavailable(language)
    return result


def probe(language):
    for expected, verdict in (("66", "ACCEPTED"), ("0", "WRONG_ANSWER")):
        if evaluate(language, PROBES[language], [{"input": "A", "expected": expected}]) != verdict:
            unavailable(language)
            print(f"{language} failed {verdict} check", flush=True)
            return
    with _lock:
        _ready.add(language)
    print(f"{language} ready", flush=True)


def recover(slots):
    while True:
        time.sleep(30)
        missing = set(CONFIGURED).difference(languages())
        for language in missing:
            if slots.acquire(blocking=False):
                try:
                    probe(language)
                finally:
                    slots.release()
