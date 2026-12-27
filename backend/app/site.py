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


class WebAssets(StaticFiles):
    """Allow history navigation without turning a missing API or asset into a 200."""

    async def get_response(self, path, scope):
        parts = Path(path).parts
        if any(part.startswith(".") for part in parts) or (
            parts and parts[0] in {get_settings().API_V1_PREFIX.strip("/"), "health", "docs", "redoc"}
        ):
            raise HTTPException(404)
        try:
            response = await super().get_response(path, scope)
        except HTTPException as exc:
            if exc.status_code != 404 or Path(path).suffix or (parts and parts[0] in {"assets", "media"}):
                raise
            path = "index.html"
            response = await super().get_response(path, scope)
        # StaticFiles omits Content-Type on 304. A cached HTML response must
        # retain its document policy, otherwise the API fallback blocks the app.
        html_revalidation = response.status_code == 304 and (
            path in ("", ".", "/") or path.lower().endswith(".html")
        )
        if html_revalidation or response.headers.get("content-type", "").startswith("text/html"):
            policy = WEB_CSP
            if path == "neural-landing.html":
                policy = policy.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
            response.headers["Content-Security-Policy"] = policy
            response.headers["Cache-Control"] = "no-cache"
        return response


def create_site(directory: str = "/app/web") -> FastAPI:
    if not (Path(directory) / "index.html").is_file():
        raise RuntimeError("Build the frontend before starting the combined site.")
    app = create_app()
    app.mount("/", WebAssets(directory=directory, html=True), name="web")
    return app
