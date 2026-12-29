"""No provider keys, billable requests, real messages or external databases."""

import json
from pathlib import Path

import httpx
import pytest
import yaml
from pydantic import SecretStr

from app.core.config import Settings, get_settings
from app.core.errors import AppException, ForbiddenError, ServiceUnavailableError, ValidationError
from app.services import free_catalog_check as check
from app.services.email import build_email_sender
from app.services.model_gateway import FREE_MODELS, ModelGatewayService
from app.services.sms import GatewaySmsSender, TwilioSmsSender
from app.site import create_site


def test_launch_blueprint(monkeypatch):
    path = Path(__file__).resolve().parents[2] / "render.yaml"
    service, = yaml.safe_load(path.read_text())["services"]
    assert service["plan"] == "free" and service["autoDeployTrigger"] == "off"
    values = {e["key"]: e["value"] for e in service["envVars"] if "value" in e}
    for key, value in values.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setenv("SECRET_KEY", "x" * 48)
    monkeypatch.setenv("DATABASE_URL", "mongodb+srv://fixture:test@cluster.example.mongodb.net/")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "fixture.apps.googleusercontent.com")
    monkeypatch.setenv("RESEND_API_KEY", "fixture")
    monkeypatch.setenv("OPENROUTER_API_KEY", "")
    settings = Settings(_env_file=None)
    assert settings.FREE_ONLY and not settings.PUBLIC_FREE_BATTLES_ENABLED
    assert settings.SMS_BACKEND == "disabled" and settings.EMAIL_BACKEND == "paused"
    assert settings.PUBLIC_PREVIEW
    assert not settings.PREVIEW_GOOGLE_ACCOUNTS
    assert Settings(_env_file=None, PREVIEW_GOOGLE_ACCOUNTS=True).PREVIEW_GOOGLE_ACCOUNTS
    for invalid in ({"DATABASE_URL": "pending-atlas-allowlist"}, {"GOOGLE_CLIENT_ID": ""},
                    {"COOKIE_DOMAIN": ".sangramai.tech"}, {"ALLOWED_ORIGINS": ["https://other.example"]}):
        with pytest.raises(ValueError):
            Settings(_env_file=None, PREVIEW_GOOGLE_ACCOUNTS=True, **invalid)
    assert Settings(_env_file=None, DATABASE_URL="pending-atlas-allowlist").PUBLIC_PREVIEW
    monkeypatch.setenv("PUBLIC_PREVIEW", "false")
    monkeypatch.setenv("EMAIL_BACKEND", "resend")
    for bad in ({"DATABASE_URL": "pending-atlas-allowlist"}, {"GOOGLE_CLIENT_ID": "invalid"}, {"RESEND_API_KEY": ""},
                {"PUBLIC_FREE_BATTLES_ENABLED": True}):
        with pytest.raises(ValueError):
            Settings(_env_file=None, **bad)


async def test_combined_site(tmp_path):
    (tmp_path / "index.html").write_text("app shell")
    (tmp_path / "bundle.js").write_text("bundle")
    (tmp_path / ".env").write_text("private")
    app = create_site(str(tmp_path))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://example.org") as client:
        for path in ("/", "/app/arena", "/login"):
            res = await client.get(path)
            assert res.text == "app shell"
            assert "accounts.google.com/gsi/client" in res.headers["content-security-policy"]
        assert (await client.get("/bundle.js")).text == "bundle"
        for path in ("/.env", "/api/unknown", "/health/unknown", "/missing.js", "/assets/missing"):
            assert (await client.get(path)).status_code == 404
        res = await client.get("/api/auth/config")
        assert "google_enabled" in res.json() and "default-src 'none'" in res.headers["content-security-policy"]
        assert (await client.get("/health/live")).status_code == 200


async def test_resend_contract_and_redaction(monkeypatch, caplog):
    settings = get_settings()
    monkeypatch.setattr(settings, "EMAIL_BACKEND", "resend")
    monkeypatch.setattr(settings, "RESEND_API_KEY", SecretStr("private-fixture"))

    async def intercept(self, request):
        assert str(request.url) == "https://api.resend.com/emails"
        assert request.headers["Authorization"] == "Bearer private-fixture"
        assert json.loads(request.content) == {
            "from": settings.EMAIL_FROM, "to": ["qa@example.org"], "subject": "Verify", "text": "otp-321"
        }
        return httpx.Response(status, json=body)

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", intercept)
    sender = build_email_sender()
    status, body = 200, {"id": "accepted"}
    await sender.send("qa@example.org", "Verify", "otp-321")
    for status, body in [(200, {}), (302, {}), (403, {"message": "private-fixture"})]:
        with pytest.raises(ServiceUnavailableError) as exc:
            await sender.send("qa@example.org", "Verify", "otp-321")
        for secret in ("qa@example.org", "private-fixture", "otp-321"):
            assert secret not in caplog.text + str(exc.value)


async def test_sms_rejects_non_india_before_network(monkeypatch):
    async def fail(*args, **kwargs):
        pytest.fail("SMS transport must not be reached")
    monkeypatch.setattr(httpx.AsyncClient, "post", fail)
    for sender in (GatewaySmsSender(httpx.URL("https://example.org"), "test"),
                   TwilioSmsSender("fixture", "key", "fixture", "service")):
        for number in ("+14155550101", "+911234567890", "+91999999999"):
            with pytest.raises(ValidationError):
                await sender.send_otp(number, "123456", 5)


async def test_production_requires_fresh_pair_and_stops_on_bad_receipt(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "INTERNAL_FREE_TRIAL_ENABLED", False)
    monkeypatch.setattr(settings, "FREE_ONLY", True)
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", "fixture")
    monkeypatch.setattr(check, "_verified_until", 0)
    monkeypatch.setattr(check, "_suspended", False)
    gateway = ModelGatewayService()
    sends = []
    price = "0"

    async def intercept(self, request):
        if request.method == "POST":
            payload = json.loads(request.content)
            assert payload["model"] in FREE_MODELS.values()
            assert payload["provider"] == {"allow_fallbacks": False,
                                           "max_price": {"prompt": 0, "completion": 0, "request": 0}}
            sends.append(payload["model"])
            return httpx.Response(200, json={"usage": {"cost": 1}})
        assert "Authorization" not in request.headers
        pricing = {"prompt": "0", "completion": "0"}
        if str(request.url) == check.BASE_URL:
            return httpx.Response(200, json={"data": [
                {"id": model, "pricing": pricing, "architecture": {
                    "input_modalities": ["text"], "output_modalities": ["text"]}
                 } for model in FREE_MODELS.values()]})
        model = str(request.url).removeprefix(check.BASE_URL + "/").removesuffix("/endpoints")
        if model == FREE_MODELS["gemma"]:
            pricing["prompt"] = price
        return httpx.Response(200, json={"data": {"id": model, "endpoints": [
            {"status": 0, "uptime_last_5m": 100, "pricing": pricing}]}})

    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", intercept)
    monkeypatch.setattr(settings, "PUBLIC_FREE_BATTLES_ENABLED", True)
    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemma")
    assert await check.refresh_pair()
    assert all(row.is_available for row in await gateway.get_active_models())
    monkeypatch.setattr(settings, "PUBLIC_FREE_BATTLES_ENABLED", False)
    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemma")
    monkeypatch.setattr(settings, "PUBLIC_FREE_BATTLES_ENABLED", True)
    for price in ("0.001", None):
        assert not await check.refresh_pair()
        with pytest.raises(ForbiddenError):
            gateway.provider_for("nemotron_lightning")
    price = "0"
    assert await check.refresh_pair()
    monkeypatch.setattr(check, "_verified_until", check.time.monotonic() - 1)
    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemma")
    assert await check.refresh_pair()
    with pytest.raises(AppException):
        await gateway.complete("gemma", "system", "message")
    assert sends == [FREE_MODELS["gemma"]]
    assert not await check.refresh_pair()
    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemma")


async def test_preview_only_serves_read_only_public_routes(monkeypatch, tmp_path):
    settings = get_settings()
    monkeypatch.setattr(settings, "PUBLIC_PREVIEW", True)
    monkeypatch.setattr(settings, "EMAIL_BACKEND", "paused")
    monkeypatch.setattr(settings, "DATABASE_URL", "pending-atlas-allowlist")
    (tmp_path / "index.html").write_text("preview")
    app = create_site(str(tmp_path))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://example.org") as client:
        ready = await client.get("/health/ready")
        assert ready.status_code == 200 and ready.json()["database"] == "disabled"
        config = (await client.get("/api/auth/config")).json()
        assert config["email_delivery"] == "paused" and not config["google_enabled"] and not config["sms_enabled"]
        for path in ("/api/models", "/api/billing/plans", "/health/live"):
            assert (await client.get(path)).status_code == 200
        for path in ("auth/login", "auth/register", "auth/google", "battles", "support/contact", "billing/checkout"):
            assert (await client.post("/api/" + path, json={})).status_code in (404, 405)
        assert (await client.get("/api/users/me/profile")).status_code == 404
