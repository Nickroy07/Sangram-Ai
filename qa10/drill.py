"""Rehearse rollback against an isolated image. Public probes use GET only."""
from http.client import HTTPException
from urllib.error import URLError
from urllib.request import urlopen
import json
import subprocess
import time


SITE = "https://sangram-ai-quantum3000.onrender.com"
LOCAL = "http://127.0.0.1:8191"


def probe(base, path, timeout=10):
    start = time.monotonic()
    with urlopen(base + path, timeout=timeout) as r:
        assert r.status == 200 and r.url == base + path
        assert not r.headers.get("Set-Cookie")
        data = r.read()
        if path == "/":
            assert b"/assets/" in data and r.headers.get("Content-Security-Policy")
        elif path == "/api/auth/config":
            config = json.loads(data)
            assert config["email_delivery"] == "paused"
            assert not config["google_enabled"] and not config["sms_enabled"]
        else:
            assert json.loads(data)["status"] == "ok"
    return round(1000*(time.monotonic()-start))


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True).strip()


def boot(image):
    start = time.monotonic()
    cid = docker("run","-d","--rm","-p","127.0.0.1:8191:10000","-e",
                 "RENDER_EXTERNAL_URL=https://qa10.onrender.com",image)
    try:
        for _ in range(90):
            try:
                probe(LOCAL, "/health/ready", 2)
                break
            except (URLError, HTTPException, ConnectionError, TimeoutError):
                time.sleep(.4)
        else:
            raise RuntimeError("Local image failed readiness")
        cold = round(1000*(time.monotonic()-start))
        warm = [probe(LOCAL, "/health/ready") for _ in range(3)]
        probe(LOCAL, "/health/live")
        probe(LOCAL, "/")
        probe(LOCAL, "/api/auth/config")
        print("PASS local image", image, "boot_ms", cold, "warm_ms", warm)
    finally:
        docker("stop",cid)


if __name__ == "__main__":
    boot("qa10:stable")
    bad = docker("create","-e","RENDER_EXTERNAL_URL=http://invalid.example","qa10:stable")
    try:
        docker("start",bad)
        assert docker("wait",bad) != "0"
        assert "Expected a Render HTTPS origin" in subprocess.run(
            ["docker","logs",bad],capture_output=True,text=True).stderr
    finally:
        docker("rm",bad)
    boot("qa10:stable")
    print("PASS invalid configuration refused and known-good image restored")
    first = probe(SITE, "/health/ready", 120)
    warm = [probe(SITE, "/health/ready") for _ in range(3)]
    for path in ["/", "/api/auth/config", "/health/live"]:
        probe(SITE,path,30)
    print("PASS public HTTPS first_ms",first,"repeat_ms",warm,"no cookies and login paused")
