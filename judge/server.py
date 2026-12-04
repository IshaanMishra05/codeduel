"""Private judge. Each test starts with a fresh, capability-limited WASI instance."""
import json
import os
import resource
import signal
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import wasmtime as wasm
import managed

config = wasm.Config()
config.consume_fuel = True
config.memory_init_cow = False
config.epoch_interruption = True
engine = wasm.Engine(config)
module = wasm.Module.from_file(engine, os.environ.get("PYTHON_WASM", "python.wasm"))
output_limit = 65536
resource.setrlimit(resource.RLIMIT_FSIZE, (output_limit, output_limit))
signal.signal(signal.SIGXFSZ, signal.SIG_IGN)


def tick():
    while True:
        time.sleep(0.1)
        engine.increment_epoch()


def evaluate(source, cases):
    for case in cases:
        with tempfile.TemporaryDirectory() as directory, wasm.Store(engine) as store:
            root = Path(directory)
            (root / "input").write_text(case["input"])
            wasi = wasm.WasiConfig()
            wasi.argv = ["python", "-I", "-S", "-u", "-c", source]
            wasi.stdin_file = str(root / "input")
            wasi.stdout_file = str(root / "output")
            wasi.stderr_file = str(root / "error")
            # No preopened directories, environment, sockets, or inherited handles.
            store.set_wasi(wasi)
            store.set_limits(memory_size=96 * 1024 * 1024, instances=1)
            store.set_fuel(800_000_000)
            store.set_epoch_deadline(30)
            with wasm.Linker(engine) as linker:
                linker.define_wasi()
                instance = linker.instantiate(store, module)
                try:
                    instance.exports(store)["_start"](store)
                except wasm.ExitTrap as exc:
                    if exc.code != 0:
                        if any((root / name).stat().st_size >= output_limit for name in ("output", "error")):
                            return "OUTPUT_LIMIT"
                        return "RUNTIME_ERROR"
                except wasm.Trap as exc:
                    if exc.trap_code in (wasm.TrapCode.OUT_OF_FUEL, wasm.TrapCode.INTERRUPT):
                        return "TIME_LIMIT"
                    return "RUNTIME_ERROR"
            output = (root / "output").read_bytes()
            if len(output) >= output_limit or (root / "error").stat().st_size >= output_limit:
                return "OUTPUT_LIMIT"
            if output.split() != case["expected"].encode().split():
                return "WRONG_ANSWER"
    return "ACCEPTED"


slots = threading.BoundedSemaphore(1)

class Handler(BaseHTTPRequestHandler):
    timeout = 5

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.reply(200 if self.path == "/ready" else 404, {"languages": ["python", *managed.IDS]})

    def do_POST(self):
        if self.path != "/judge":
            return self.reply(404, {})
        length = int(self.headers.get("Content-Length", 0))
        if not 0 < length <= 262144:
            return self.reply(413, {})
        if not slots.acquire(timeout=4):
            return self.reply(503, {})
        try:
            req = json.loads(self.rfile.read(length))
            if req["language"] not in ("python", *managed.IDS) or len(req["source"].encode()) > 32768 or not 1 <= len(req["cases"]) <= 12:
                return self.reply(400, {})
            verdict = (evaluate(req["source"], req["cases"]) if req["language"] == "python"
                       else managed.evaluate(req["language"], req["source"], req["cases"]))
        except (KeyError, ValueError, TypeError):
            return self.reply(400, {})
        except Exception as error:
            print("Judge infrastructure error:", type(error).__name__, flush=True)
            return self.reply(503, {})
        finally:
            slots.release()
        self.reply(200, {"verdict": verdict})


if __name__ == "__main__":
    threading.Thread(target=tick, daemon=True).start()
    assert evaluate("print(input())", [{"input": "ready\n", "expected": "ready"}]) == "ACCEPTED"
    probes = {
        "java": 'public class Main { public static void main(String[] args) { System.out.println("ready"); } }',
        "cpp": '#include <iostream>\nint main() { std::cout << "ready"; }',
    }
    for language in managed.IDS:
        for expected, verdict in (("ready", "ACCEPTED"), ("different", "WRONG_ANSWER")):
            if managed.evaluate(language, probes[language], [{"input": "", "expected": expected}]) != verdict:
                raise RuntimeError(f"{language} judge failed its {verdict} startup check")
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", 8090))), Handler).serve_forever()
