"""Exercise the real WASI runtime, with no external Judge0 account."""
import threading
import unittest

import server


class WorkerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        threading.Thread(target=server.tick, daemon=True).start()

    def test_verdicts(self):
        checks = [
            ("print(int(input()) * 2)", "ACCEPTED"),
            ("print(0)", "WRONG_ANSWER"),
            ("raise ValueError('input')", "RUNTIME_ERROR"),
            ("while True: pass", "TIME_LIMIT"),
            ("print('x' * 70000)", "OUTPUT_LIMIT"),
        ]
        for source, verdict in checks:
            with self.subTest(verdict=verdict):
                self.assertEqual(server.evaluate(source, [{"input": "7\n", "expected": "14"}]), verdict)


if __name__ == "__main__":
    unittest.main()
