"""Centralized Configuration and Production Validation for Sangram AI.

Loads settings from environment variables or .env file with pydantic-settings.
Enforces strict production security validation.
"""

import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from functools import lru_cache
from typing import List, Literal, Union
from pydantic import SecretStr, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings with strong validation and environment overrides."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
        hide_input_in_errors=True,
    )

    # Runtime Environment
    ENVIRONMENT: Literal["development", "test", "production"] = "development"
    DEBUG: bool = False

    # Identity & Routing
    PROJECT_NAME: str = "Sangram AI Backend"
    VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api"

    # Server Bindings
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Security: Secret Key used for session signing and tokens
    SECRET_KEY: str = Field(
        default="dev-insecure-secret-key-change-in-production-min32chars!",
        description="Minimum 32-character secret key for cryptographic signatures.",
    )

    # Authentication & Sessions (Developer 2)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    EMAIL_VERIFICATION_EXPIRE_MINUTES: int = 15
    EMAIL_VERIFICATION_MAX_ATTEMPTS: int = 5
    EMAIL_RESEND_COOLDOWN_SECONDS: int = 60
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    ACCESS_COOKIE_NAME: str = "sangram_session"
    REFRESH_COOKIE_NAME: str = "sangram_refresh"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    COOKIE_DOMAIN: Union[str, None] = None
    FRONTEND_URL: str = "http://localhost:5173"
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""

    # Email delivery (console = log to stdout in development only)
    PUBLIC_PREVIEW: bool = False
    PREVIEW_GOOGLE_ACCOUNTS: bool = False
    # None follows the website's approved Google + Groq Free preview.
    DESKTOP_PAIRING_ENABLED: bool | None = None
    DESKTOP_PLAN_NAME: str = "Sangram AI Desktop — Founder's Edition"
    DESKTOP_PRICE_MINOR: int | None = Field(None, gt=0)
    DESKTOP_CURRENCY: str | None = Field(None, pattern=r"^[A-Z]{3}$")
    DESKTOP_RENEWAL: Literal["month", "year"] | None = None
    DESKTOP_PERIOD_QUOTA: int | None = Field(None, gt=0)
    EMAIL_BACKEND: Literal["console", "file", "smtp", "resend", "paused"] = "console"
    RESEND_API_KEY: SecretStr = SecretStr("")
    LOCAL_MAIL_DIR: Path = Path.home() / ".sangram" / "mail"
    EMAIL_FROM: str = "Sangram AI <no-reply@sangram.ai>"
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_STARTTLS: bool = True
    SMTP_USE_TLS: bool = False

    # Mobile OTP / SMS delivery (disabled by default until a provider is approved)
    SMS_BACKEND: Literal["disabled", "https", "twilio"] = "disabled"
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_API_KEY_SID: str = ""
    TWILIO_API_KEY_SECRET: SecretStr = SecretStr("")
    TWILIO_MESSAGING_SERVICE_SID: str = ""
    SMS_GATEWAY_URL: str = ""
    SMS_GATEWAY_TOKEN: SecretStr = SecretStr("")
    SMS_OTP_EXPIRE_MINUTES: int = Field(5, ge=1, le=10)
    SMS_OTP_MAX_ATTEMPTS: int = Field(5, ge=1, le=10)
    SMS_RESEND_COOLDOWN_SECONDS: int = Field(60, ge=1, le=600)
    SMS_PHONE_RATE_LIMIT_MAX: int = Field(5, ge=1, le=100)
    SMS_PHONE_RATE_LIMIT_WINDOW_MINUTES: int = Field(60, ge=1, le=1440)
    SMS_IP_RATE_LIMIT_MAX: int = Field(10, ge=1, le=500)
    SMS_IP_RATE_LIMIT_WINDOW_MINUTES: int = Field(60, ge=1, le=1440)

    # CORS Allowed Origins
    ALLOWED_ORIGINS: List[str] = Field(
        default=["http://localhost:3000", "http://127.0.0.1:3000"],
        description="List of origins permitted to make cross-origin requests.",
    )

    # Persistent storage: PostgreSQL or dedicated MongoDB Atlas beta.
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://postgres:postgres@localhost:5432/sangram_ai",
        repr=False, description="PostgreSQL asyncpg URL or MongoDB Atlas SRV URL.",
    )
    # Provider credentials stay on the server and are never exposed to the browser.
    OPENAI_API_KEY: str = ""
    FREE_ONLY: bool = True
    # Production requires independent approval and fresh, zero-price metadata.
    PUBLIC_FREE_BATTLES_ENABLED: bool = False
    # Explicit opt-in for intercepted test fixtures only.
    INTERNAL_FREE_TRIAL_ENABLED: bool = False
    OPENROUTER_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash"
    GROQ_API_KEY: str = ""
    GROQ_PREVIEW_MODE: Literal["off", "check", "live"] = "off"
    GROQ_PREVIEW_KEY: SecretStr = SecretStr("")
    MISTRAL_API_KEY: str = ""
    XAI_API_KEY: str = ""
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_TIMEOUT_SECONDS: float = 3.0
    DB_HEALTH_TIMEOUT_SECONDS: float = 2.0

    # Logging
    LOG_LEVEL: str = "INFO"
    LOG_JSON: bool = True

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        """Supports comma-separated strings or JSON arrays in environment variables."""
        if isinstance(v, str):
            if v.strip().startswith("["):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            return [i.strip() for i in v.split(",") if i.strip()]
        return v

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        """Ensures that dangerous development defaults are strictly rejected in production."""
        if self.DATABASE_URL == "pending-atlas-allowlist" and not self.PUBLIC_PREVIEW:
            raise ValueError("Only the read-only preview can run without storage.")
        if self.PREVIEW_GOOGLE_ACCOUNTS:
            if not self.PUBLIC_PREVIEW or not self.GOOGLE_CLIENT_ID.strip():
                raise ValueError("Preview Google accounts require a dedicated Google client and preview mode.")
            if not self.DATABASE_URL.startswith("mongodb+srv://"):
                raise ValueError("Preview Google accounts require an Atlas connection.")
            if self.ENVIRONMENT == "production" and (
                self.FRONTEND_URL != "https://sangramai.tech" or self.ALLOWED_ORIGINS != [self.FRONTEND_URL]
                or self.COOKIE_DOMAIN or self.COOKIE_SAMESITE == "none"
            ):
                raise ValueError("Preview accounts require the single approved domain and host-only cookies.")
        if self.GROQ_PREVIEW_MODE != "off":
            if not (self.ENVIRONMENT == "production" and self.PREVIEW_GOOGLE_ACCOUNTS
                    and self.FREE_ONLY and not self.PUBLIC_FREE_BATTLES_ENABLED
                    and not self.INTERNAL_FREE_TRIAL_ENABLED and not self.OPENROUTER_API_KEY
                    and self.GROQ_PREVIEW_KEY.get_secret_value().startswith("gsk_")):
                raise ValueError("Groq preview requires the dedicated free project and Google preview.")
        if self.PUBLIC_PREVIEW:
            if (self.EMAIL_BACKEND != "paused" or self.SMS_BACKEND != "disabled"
                    or self.PUBLIC_FREE_BATTLES_ENABLED or self.INTERNAL_FREE_TRIAL_ENABLED):
                raise ValueError("Preview requires paused email, disabled SMS and no OpenRouter or trials.")
        elif self.EMAIL_BACKEND == "paused":
            raise ValueError("Paused email is only available during public preview.")
        if self.ENVIRONMENT == "production":
            # The January beta may never start with direct/paid routing enabled.
            if not self.FREE_ONLY:
                raise ValueError("FREE_ONLY must be true in production for the free beta.")

            # 1. Debug mode must not be enabled in production
            if self.DEBUG:
                raise ValueError("DEBUG mode must be set to False in production environments.")

            # 2. Secret key must be high-entropy and not the development placeholder
            if len(self.SECRET_KEY) < 32:
                raise ValueError("SECRET_KEY must be at least 32 characters long in production.")
            if "insecure" in self.SECRET_KEY.lower() or "dev-" in self.SECRET_KEY.lower():
                raise ValueError(
                    "SECRET_KEY cannot be a development placeholder or contain 'insecure'/'dev-' in production."
                )

            # 3. CORS origins must not be wildcard in production
            if "*" in self.ALLOWED_ORIGINS:
                raise ValueError("Wildcard '*' in ALLOWED_ORIGINS is prohibited in production.")
            if not self.ALLOWED_ORIGINS:
                raise ValueError("At least one explicit origin must be configured in ALLOWED_ORIGINS in production.")

            # 4. Database URL cannot be the unconfigured localhost default
            if "postgres:postgres@localhost" in self.DATABASE_URL:
                raise ValueError(
                    "DATABASE_URL cannot use the default 'postgres:postgres@localhost' credentials in production."
                )

            # 5. Auth cookies must be Secure and email must not go to the console
            if not self.COOKIE_SECURE:
                raise ValueError("COOKIE_SECURE must be true in production.")
            if self.COOKIE_SAMESITE == "none" and not self.COOKIE_SECURE:
                raise ValueError("SameSite=None requires COOKIE_SECURE=true.")
            if not self.PUBLIC_PREVIEW and self.EMAIL_BACKEND not in {"smtp", "resend"}:
                raise ValueError("EMAIL_BACKEND must be smtp or resend in production.")
            if self.GOOGLE_CLIENT_ID and not re.fullmatch(
                r"[A-Za-z0-9_-]+\.apps\.googleusercontent\.com", self.GOOGLE_CLIENT_ID
            ):
                raise ValueError("Use a Google web client ID for GOOGLE_CLIENT_ID.")
            if self.PUBLIC_FREE_BATTLES_ENABLED and (
                not self.OPENROUTER_API_KEY.strip() or self.INTERNAL_FREE_TRIAL_ENABLED
            ):
                raise ValueError("Public free battles require a provider key and test mode disabled.")
            if self.DATABASE_URL.startswith("mongodb+srv://"):
                url = urlsplit(self.DATABASE_URL)
                if not (
                    url.hostname and url.hostname.endswith(".mongodb.net")
                    and url.username and url.password and url.path in ("", "/", "/sangramai")
                    and not url.fragment and not url.query and ":" not in url.netloc.rsplit("@", 1)[-1]
                ):
                    raise ValueError("Use the Atlas SRV URL with credentials and no query parameters.")
            elif self.DATABASE_URL != "pending-atlas-allowlist" and not self.DATABASE_URL.startswith("postgresql+asyncpg://"):
                raise ValueError("DATABASE_URL requires PostgreSQL with asyncpg or a MongoDB Atlas SRV URL.")
            if not self.EMAIL_FROM.strip() or (self.EMAIL_BACKEND == "smtp" and not self.SMTP_HOST.strip()):
                raise ValueError("Set SMTP_HOST and EMAIL_FROM before production.")
            if self.EMAIL_BACKEND == "smtp" and not self.SMTP_STARTTLS and not self.SMTP_USE_TLS:
                raise ValueError("Production SMTP requires STARTTLS or implicit TLS.")
            if self.FRONTEND_URL not in self.ALLOWED_ORIGINS:
                raise ValueError("Include FRONTEND_URL in ALLOWED_ORIGINS.")
            for origin in self.ALLOWED_ORIGINS:
                parsed = urlsplit(origin)
                if (parsed.scheme != "https" or not parsed.hostname or parsed.username is not None
                        or parsed.path or parsed.query or parsed.fragment or "*" in origin):
                    raise ValueError("ALLOWED_ORIGINS must contain exact HTTPS origins without paths.")

        if self.EMAIL_BACKEND == "resend":
            key = self.RESEND_API_KEY.get_secret_value().strip()
            if not key or not key.isascii() or not key.isprintable():
                raise ValueError("Set RESEND_API_KEY for Resend delivery.")
        if self.EMAIL_BACKEND == "smtp":
            if self.SMTP_USE_TLS and self.SMTP_STARTTLS:
                raise ValueError("Set only one of SMTP_USE_TLS and SMTP_STARTTLS.")
            if bool(self.SMTP_USERNAME) != bool(self.SMTP_PASSWORD):
                raise ValueError("Configure SMTP_USERNAME and SMTP_PASSWORD together.")
        return self


@lru_cache()
def get_settings() -> Settings:
    """Cached settings singleton provider."""
    return Settings()
