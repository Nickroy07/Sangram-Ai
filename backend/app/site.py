"""Optional single-origin entry point for the combined container."""

from pathlib import Path

from fastapi import FastAPI
from starlette.exceptions import HTTPException
from starlette.staticfiles import StaticFiles

from app.core.config import get_settings
from app.main import create_app

WEB_CSP = (
    "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'; "
    "script-src 'self' https://accounts.google.com/gsi/client; "
    "frame-src https://accounts.google.com; connect-src 'self' https://accounts.google.com; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; "
    "font-src 'self' data: https://fonts.gstatic.com; "
    "img-src 'self' data: blob: https://*.googleusercontent.com https://d2ol7oe51mr4n9.cloudfront.net; "
    "media-src 'self' https://d8j0ntlcm91z4.cloudfront.net"
)


# Only the pinned on-device model worker can fetch weights and run local WASM.
DEVICE_CSP = (
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'none'; "
    "connect-src 'self' https://huggingface.co https://*.cdn.hf.co https://cas-bridge.xethub.hf.co"
)


class WebAssets(StaticFiles):
    """Allow history navigation without turning a missing API or asset into a 200."""

    async def get_response(self, path, scope):
        parts = Path(path).parts
        if any(part.startswith(".") for part in parts) or (
            parts and parts[0] in {get_settings().API_V1_PREFIX.strip("/"), "health", "docs", "redoc"}
        ):
            raise HTTPException(404)
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code != 404 or Path(path).suffix or (parts and parts[0] in {"assets", "media"}):
                raise
            return await super().get_response("index.html", scope)

    def file_response(self, full_path, stat_result, scope, status_code=200):
        response = super().file_response(full_path, stat_result, scope, status_code)
        if Path(full_path).match("device-worker-*.js"):
            response.headers["Content-Security-Policy"] = DEVICE_CSP
            response.headers["Referrer-Policy"] = "no-referrer"
        if Path(full_path).match("ort-wasm-*.wasm") or Path(full_path).match("ort-wasm-*.mjs"):
            # Vite fingerprints the large local runtime. Reuse it across debates.
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        # A 304 omits Content-Type but updates the cached document's security headers.
        if Path(full_path).suffix.lower() == ".html":
            policy = WEB_CSP
            if Path(full_path).name == "neural-landing.html":
                policy = policy.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
            response.headers["Content-Security-Policy"] = policy
            response.headers["Cache-Control"] = "no-cache"
            response.headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


def create_site(directory: str = "/app/web") -> FastAPI:
    if not (Path(directory) / "index.html").is_file():
        raise RuntimeError("Build the frontend before starting the combined site.")
    app = create_app()
    app.mount("/", WebAssets(directory=directory, html=True), name="web")
    return app
