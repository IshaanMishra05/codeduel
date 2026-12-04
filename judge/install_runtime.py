"""Fetch the pinned WASI build of CPython. Verify before making it executable."""
import hashlib
import os
import urllib.request
from pathlib import Path

url = "https://github.com/vmware-labs/webassembly-language-runtimes/releases/download/python/3.12.0%2B20231211-040d5a6/python-3.12.0.wasm"
target = Path(os.environ.get("PYTHON_WASM", "python.wasm"))
data = urllib.request.urlopen(url, timeout=120).read()
if hashlib.sha256(data).hexdigest() != "e5dc5a398b07b54ea8fdb503bf68fb583d533f10ec3f930963e02b9505f7a763":
    raise ValueError("CPython WASI checksum mismatch")
target.write_bytes(data)
