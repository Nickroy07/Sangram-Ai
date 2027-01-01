"""Tests for Error Formatting and Stack Trace Redaction.

Verifies:
1. Pydantic validation errors map to {code: "VALIDATION_ERROR", ...}.
2. Unhandled server exceptions return generic 500 without leaking stack traces or messages.
"""

import logging
from unittest.mock import AsyncMock
import pytest
from httpx import ASGITransport, AsyncClient

from app.api.deps import get_battle_service, get_current_principal
from app.core import logging as app_logging
from app.main import create_app
from app.schemas.auth import CurrentPrincipal


@pytest.mark.asyncio
async def test_validation_error_formatting():
    """Payloads failing validation return standard ErrorResponse with 422."""
    app = create_app()
    # Provide valid principal and mock battle service so route reaches payload validation
    app.dependency_overrides[get_current_principal] = lambda: CurrentPrincipal(
        user_id="usr_test", email="test@sangram.ai"
    )
    mock_service = AsyncMock()
    app.dependency_overrides[get_battle_service] = lambda: mock_service

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Sending invalid empty body to battle creation endpoint
        response = await client.post("/api/battles", json={})
        assert response.status_code == 422
        data = response.json()
        assert data["code"] == "VALIDATION_ERROR"
        assert data["retryable"] is False
        assert data["requestId"] is not None
        assert isinstance(data["details"], list)
        assert len(data["details"]) > 0


@pytest.mark.asyncio
async def test_unhandled_exception_stack_trace_redacted(caplog):
    """Unhandled server errors must NEVER expose internal exception text or tracebacks to clients."""
    app = create_app()

    # Register an intentionally crashing route to test 500 handler
    @app.get("/test/crash/{item_id}")
    async def crash_endpoint(item_id: str):
        raise RuntimeError("fictional-private-prompt")

    # raise_app_exceptions=False ensures HTTPX receives the 500 response rather than re-raising in test
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/test/crash/synthetic-private-id")
        assert response.status_code == 500
        data = response.json()
        assert data["code"] == "INTERNAL_SERVER_ERROR"
        assert data["retryable"] is True
        assert data["requestId"] is not None
        # Verify secret text and internal error details are NOT leaked to client
        assert "fictional-private-prompt" not in response.text
        assert "RuntimeError" not in response.text
        assert "Traceback" not in response.text

    records = [r for r in caplog.records if r.name in {"sangram_ai.access", "sangram_ai.app"}]
    assert {r.name for r in records} == {"sangram_ai.access", "sangram_ai.app"}
    for record in records:
        assert record.request_id == data["requestId"]
        assert "fictional-private-prompt" not in record.getMessage()
        assert "synthetic-private-id" not in record.getMessage()
        assert "synthetic-private-id" not in getattr(record, "path", "")
        assert record.exc_info is None
        assert "RuntimeError" in record.getMessage()


@pytest.mark.parametrize("use_json", [True, False])
def test_server_exception_logs_exclude_cached_tracebacks(use_json):
    try:
        raise ValueError("fictional-private-prompt")
    except ValueError as exc:
        record = logging.LogRecord("uvicorn.error", logging.ERROR, __file__, 1,
                                   "ASGI request failed", (), (type(exc), exc, exc.__traceback__))
    # Another handler may already have cached a full traceback on the shared record.
    logging.Formatter().format(record)
    assert "fictional-private-prompt" in record.exc_text
    formatter = app_logging.JSONLogFormatter() if use_json else app_logging.SafeTextFormatter()
    output = formatter.format(record)
    assert "ValueError" in output
    assert "fictional-private-prompt" not in output
    assert "Traceback" not in output
    assert "fictional-private-prompt" in record.exc_text  # other handlers retain their own state
