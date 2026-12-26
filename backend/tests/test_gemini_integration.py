"""Tests for Google Gemini API integration and Model Gateway Service."""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from app.core.config import Settings
from app.core.errors import AppErrorCode, AppException, ForbiddenError
from app.services.model_gateway import ModelGatewayService


@pytest.fixture(autouse=True)
def direct_provider_mode(monkeypatch):
    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "FREE_ONLY", False)


def test_gemini_settings_defaults():
    settings = Settings(
        SECRET_KEY="test-key-minimum-32-chars-long-for-testing!!",
        ENVIRONMENT="development",
    )
    assert hasattr(settings, "GOOGLE_API_KEY")
    assert hasattr(settings, "GEMINI_MODEL")
    assert settings.GEMINI_MODEL == "gemini-3.5-flash"


def test_gemini_model_configuration_override():
    settings = Settings(
        SECRET_KEY="test-key-minimum-32-chars-long-for-testing!!",
        ENVIRONMENT="development",
        GEMINI_MODEL="gemini-3.8-flash",
    )
    assert settings.GEMINI_MODEL == "gemini-3.8-flash"


def test_direct_gemini_held_with_key():
    gateway = ModelGatewayService()
    gateway.settings.GOOGLE_API_KEY = "test-api-key"
    gateway.settings.GEMINI_MODEL = "gemini-3.5-flash"

    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemini")


def test_direct_gemini_held_without_key():
    gateway = ModelGatewayService()
    gateway.settings.GOOGLE_API_KEY = ""

    with pytest.raises(ForbiddenError):
        gateway.provider_for("gemini")


@pytest.mark.asyncio
async def test_gemini_metadata_is_unavailable():
    gateway = ModelGatewayService()
    gateway.settings.GOOGLE_API_KEY = "test-google-key"
    gateway.settings.GEMINI_MODEL = "gemini-3.5-flash"

    models = await gateway.get_active_models()
    gemini_profile = next((m for m in models if m.id == "gemini"), None)
    assert gemini_profile is not None
    assert gemini_profile.is_available is False


@pytest.mark.asyncio
async def test_gemini_sdk_completion_success(monkeypatch):
    gateway = ModelGatewayService()
    gateway.settings.GOOGLE_API_KEY = "test-key"
    gateway.settings.GEMINI_MODEL = "gemini-3.5-flash"

    mock_response = MagicMock()
    mock_response.text = "This is a genuine response from Gemini."

    mock_client = MagicMock()
    mock_client.aio.models.generate_content = AsyncMock(return_value=mock_response)

    # Exercise the isolated SDK adapter, never direct model selection.
    monkeypatch.setattr(gateway.settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", True)
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    with patch("google.genai.Client", return_value=mock_client):
        result = await gateway._complete_gemini(gateway.settings.GEMINI_MODEL, "fixture-only", "System role", "What is AI arena?")
        assert result == "This is a genuine response from Gemini."


@pytest.mark.asyncio
async def test_gemini_empty_response_handling(monkeypatch):
    gateway = ModelGatewayService()
    gateway.settings.GOOGLE_API_KEY = "test-key"

    mock_response = MagicMock()
    mock_response.text = ""

    mock_client = MagicMock()
    mock_client.aio.models.generate_content = AsyncMock(return_value=mock_response)

    # Exercise the isolated SDK adapter, never direct model selection.
    monkeypatch.setattr(gateway.settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(gateway.settings, "FREE_ONLY", True)
    monkeypatch.setattr(gateway.settings, "INTERNAL_FREE_TRIAL_ENABLED", True)
    with patch("google.genai.Client", return_value=mock_client):
        with pytest.raises(AppException) as exc_info:
            await gateway._complete_gemini(gateway.settings.GEMINI_MODEL, "fixture-only", "System role", "Prompt")
        assert exc_info.value.code == AppErrorCode.EMPTY_RESPONSE


@pytest.mark.asyncio
async def test_direct_models_unavailable_even_with_keys():
    gateway = ModelGatewayService()
    gateway.settings.OPENAI_API_KEY = "test-openai-key"
    gateway.settings.GOOGLE_API_KEY = "test-google-key"

    models = await gateway.get_active_models()
    model_dict = {m.id: m for m in models}

    assert model_dict["chatgpt"].is_available is False
    assert model_dict["gemini"].is_available is False
