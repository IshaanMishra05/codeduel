"""Serial compiler service for the networkless native container. Never run on the API host."""
import base64
import errno
import json
import os
from pathlib import Path
import resource
import signal
import socketserver
import subprocess
import tempfile
import time

import seccomp

SOCKET = Path("/run/codeduel/native.sock")
WORK = Path("/work")
OUTPUT_LIMIT = 65536
COMPILER = 10002
PLAYER = 10003
JVM = ["java", "-Xms8m", "-Xmx128m", "-XX:ActiveProcessorCount=1", "-XX:+UseSerialGC",
       "-XX:-UsePerfData", "-XX:+DisableAttachMechanism", "-XX:MaxMetaspaceSize=96m",
       "-XX:ReservedCodeCacheSize=48m", "-XX:CompressedClassSpaceSize=32m",
       "-Dfile.encoding=UTF-8", "-Djava.io.tmpdir=/nonexistent"]
TOOLS = {
    "java": ("Main.java", [*JVM, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-proc:none",
                            "-encoding", "UTF-8", "-d", "build", "Main.java"],
             [*JVM, "-cp", "build", "Main"]),
    "cpp": ("main.cpp", ["g++", "-std=gnu++17", "-O2", "-pipe", "main.cpp", "-o", "build/main"],
            ["./build/main"]),
}


def restrict(compiling):
    """Applied after the uid change, in a child of the single-threaded supervisor."""
    cpu = 8 if compiling else 2
    limit = 8 * 1024**2 if compiling else OUTPUT_LIMIT
    resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu + 1))
    resource.setrlimit(resource.RLIMIT_FSIZE, (limit, limit))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_NOFILE, (96, 96))
    # Layer an additional filter over Docker's default profile. No sockets (including
    # the control socket), inspection of other processes or escaping the job group.
    policy = seccomp.SyscallFilter(defaction=seccomp.ALLOW)
    deny = seccomp.ERRNO(errno.EPERM)
    for call in ("socket", "socketpair", "connect", "ptrace", "process_vm_readv",
                 "process_vm_writev", "pidfd_getfd", "setpgid", "setsid", "unshare",
                 "setns", "io_uring_setup", "bpf", "mount", "keyctl", "kill"):
        policy.add_rule(deny, call)
    # glibc falls back to clone when clone3 is unavailable. The JVM needs threads.
    policy.add_rule(seccomp.ERRNO(errno.ENOSYS), "clone3")
    if not compiling:
        for call in ("fork", "vfork"):
            policy.add_rule(deny, call)
        clone_thread = 0x10000
        policy.add_rule(deny, "clone", seccomp.Arg(0, seccomp.MASKED_EQ, clone_thread, 0))
    policy.load()


def execute(command, cwd, data, compiling, timeout):
    user = COMPILER if compiling else PLAYER
    env = {"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "TMPDIR": str(cwd / "build")}
    # Anonymous files keep memory bounded even when a program ignores SIGXFSZ.
    with tempfile.TemporaryFile(dir=WORK) as out, tempfile.TemporaryFile(dir=WORK) as err:
        with subprocess.Popen(command, cwd=cwd, env=env, stdin=subprocess.PIPE, stdout=out,
                              stderr=err, start_new_session=True, user=user, group=user,
                              extra_groups=[], umask=0o022, preexec_fn=lambda: restrict(compiling)) as proc:
            try:
                proc.communicate(input=data, timeout=timeout)
            except subprocess.TimeoutExpired:
                return "COMPILE_ERROR" if compiling else "TIME_LIMIT", b""
            finally:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
        if compiling:
            return ("COMPILED" if proc.returncode == 0 else "COMPILE_ERROR"), b""
        if proc.returncode == -signal.SIGXFSZ or max(os.fstat(f.fileno()).st_size for f in (out, err)) >= OUTPUT_LIMIT:
            return "OUTPUT_LIMIT", b""
        if proc.returncode in (-signal.SIGXCPU, -signal.SIGKILL):
            return "TIME_LIMIT", b""
        if proc.returncode:
            return "RUNTIME_ERROR", b""
        out.seek(0)
        return "OK", out.read(OUTPUT_LIMIT)


class Job(socketserver.StreamRequestHandler):
    timeout = 4

    def reply(self, status, output=b""):
        self.wfile.write(json.dumps({"status": status, "stdout": base64.b64encode(output).decode()}).encode() + b"\n")

    def handle(self):
        try:
            self.run_job()
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            pass
        except Exception as error:
            print("Native job failed:", type(error).__name__, flush=True)
            self.reply("JUDGE_ERROR")

    def run_job(self):
        first = self.rfile.readline(204801)
        if not first:  # A readiness connection sends no job.
            return
        request = json.loads(first)
        filename, compiler, program = TOOLS[request["language"]]
        source = request["source"].encode()
        if not 0 < len(source) <= 32768:
            return self.reply("JUDGE_ERROR")
        deadline = time.monotonic() + 32
        with tempfile.TemporaryDirectory(dir=WORK) as directory:
            root = Path(directory)
            root.chmod(0o755)
            (root / filename).write_bytes(source)
            (root / "build").mkdir()
            os.chown(root / "build", COMPILER, COMPILER)
            status, _ = execute(compiler, root, b"", True, 12)
            self.reply(status)
            if status != "COMPILED":
                return
            for _ in range(12):
                line = self.rfile.readline(65537)
                if not line:
                    return
                data = json.loads(line)["input"].encode()
                if time.monotonic() + 4 > deadline:
                    return self.reply("JUDGE_ERROR")
                status, output = execute(program, root, data, False, 4)
                self.reply(status, output)
                if status != "OK":
                    return


if __name__ == "__main__":
    if not Path("/.dockerenv").exists() or os.getuid() != 0 or set(os.listdir("/sys/class/net")) != {"lo"}:
        raise SystemExit("Start the networkless native service with Docker Compose")
    SOCKET.unlink(missing_ok=True)
    with socketserver.UnixStreamServer(str(SOCKET), Job) as server:
        SOCKET.chmod(0o660)
        server.serve_forever()
