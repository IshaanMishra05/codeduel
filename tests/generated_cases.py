"""Compare the Java generator's answers to independently implemented Python solvers."""
import base64
import io
import os
import subprocess
from contextlib import redirect_stdout
from reference_solutions import solutions

classes = os.environ.get("CODEDUEL_TEST_CLASSES", "target/classes")
rows = subprocess.check_output(
    ["java", "-cp", classes, "tests/GeneratedCaseDump.java", *solutions], text=True
).splitlines()
assert len(rows) == len(solutions) * 20 * 6
for row in rows:
    title, encoded, expected = row.split("\t")
    source = io.StringIO(base64.b64decode(encoded).decode())
    output = io.StringIO()
    with redirect_stdout(output):
        exec(solutions[title], {"input": lambda: source.readline().rstrip("\n")})
    assert output.getvalue().strip() == expected, title
print(f"Verified {len(rows)} generated ranked cases across {len(solutions)} problems.")
