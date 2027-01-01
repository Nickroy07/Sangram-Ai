"""Run the suite against a disposable loopback replica. Never uses a hosted database."""
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

import pymongo

root = Path(__file__).resolve().parents[2]
server = Path(os.environ["MONGOD_TEST_EXE"]).resolve(strict=True)
if server.name.lower() not in {"mongod.exe", "mongod"} or not server.is_file():
    raise SystemExit("Select the official local mongod test executable")
if (root / "backend" / ".env").exists():
    raise SystemExit("Use a clean test checkout without backend/.env")

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]

with tempfile.TemporaryDirectory(prefix="sangram-desktop-test-") as directory:
    process = subprocess.Popen([
        str(server), "--dbpath", directory, "--port", str(port), "--bind_ip", "127.0.0.1",
        "--replSet", "desktop_check", "--wiredTigerCacheSizeGB", "0.25",
        "--logpath", str(Path(directory) / "mongo.log"),
    ], creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    client = pymongo.MongoClient("127.0.0.1", port, directConnection=True, serverSelectionTimeoutMS=20000)
    try:
        # Only operate on a process this invocation owns.
        if client.admin.command("serverStatus")["pid"] != process.pid:
            raise RuntimeError("Unexpected local process")
        client.admin.command("replSetInitiate", {
            "_id": "desktop_check", "members": [{"_id": 0, "host": f"127.0.0.1:{port}"}]})
        for _ in range(60):
            if client.admin.command("hello").get("isWritablePrimary"):
                break
            time.sleep(0.5)
        else:
            raise RuntimeError("Local replica unavailable")
        env = {k: v for k, v in os.environ.items() if k.upper() in {
            "WINDIR", "SYSTEMROOT", "COMSPEC", "PATH", "PATHEXT", "TEMP", "TMP", "APPDATA",
            "PROGRAMDATA", "LOCALAPPDATA", "USERPROFILE", "PYTHONPATH", "PROCESSOR_ARCHITECTURE"}}
        env["SANGRAM_TEST_MONGO_PORT"] = str(port)
        outcome = subprocess.run([sys.executable, "-m", "pytest", "-q", "-rs", "--tb=short",
                                  "-p", "no:cacheprovider"], cwd=root / "backend", env=env)
        sys.exit(outcome.returncode)
    finally:
        if process.poll() is None:
            try:
                if client.admin.command("serverStatus")["pid"] == process.pid:
                    client.admin.command({"shutdown": 1, "force": True, "timeoutSecs": 1})
            except pymongo.errors.PyMongoError:
                pass
            try:
                process.wait(timeout=12)
            except subprocess.TimeoutExpired:
                process.terminate()
                process.wait()
        client.close()
