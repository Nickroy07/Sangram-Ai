"""Outbound email for auth flows (Developer 2).

`console` backend logs messages (development only; blocked in production by config).
`smtp` backend sends through any SMTP relay (Mailtrap, SES SMTP, SendGrid SMTP, ...).
"""

import logging
import asyncio
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Protocol

import httpx

from app.core.config import get_settings
from app.core.errors import ServiceUnavailableError

logger = logging.getLogger("sangram_ai.email")


class IEmailSender(Protocol):
    async def send(self, to: str, subject: str, body: str) -> None: ...


class PausedEmailSender:
    async def send(self, to: str, subject: str, body: str) -> None:
        raise ServiceUnavailableError("Email delivery is paused.")


class ConsoleEmailSender:
    async def send(self, to: str, subject: str, body: str) -> None:
        logger.warning("DEV EMAIL to=%s subject=%s\n%s", to, subject, body)


class FileEmailSender:
    """Development mailbox, deliberately outside the web server and database."""

    async def send(self, to: str, subject: str, body: str) -> None:
        def write():
            folder = get_settings().LOCAL_MAIL_DIR
            folder.mkdir(mode=0o700, parents=True, exist_ok=True)
            stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
            path = folder / f"{stamp}-{uuid.uuid4().hex[:8]}.txt"
            path.touch(mode=0o600, exist_ok=False)
            path.write_text(f"To: {to}\nSubject: {subject}\n\n{body}\n", encoding="utf-8")

        await asyncio.to_thread(write)


class SmtpEmailSender:
    async def send(self, to: str, subject: str, body: str) -> None:
        import aiosmtplib

        s = get_settings()
        msg = EmailMessage()
        msg["From"] = s.EMAIL_FROM
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(body)
        try:
            refused, _ = await aiosmtplib.send(
                msg, hostname=s.SMTP_HOST, port=s.SMTP_PORT,
                username=s.SMTP_USERNAME or None, password=s.SMTP_PASSWORD or None,
                start_tls=s.SMTP_STARTTLS, use_tls=s.SMTP_USE_TLS, timeout=10,
            )
            if not refused:
                return
        except (aiosmtplib.SMTPException, OSError, ValueError):
            pass
        raise ServiceUnavailableError("Email delivery failed. Please retry shortly.") from None


class ResendEmailSender:
    """HTTPS delivery for hosts without outbound SMTP."""

    async def send(self, to: str, subject: str, body: str) -> None:
        settings = get_settings()
        key = settings.RESEND_API_KEY.get_secret_value().strip()
        try:
            async with httpx.AsyncClient(timeout=10, follow_redirects=False, trust_env=False) as client:
                response = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {key}"},
                    json={"from": settings.EMAIL_FROM, "to": [to], "subject": subject, "text": body},
                )
                response.raise_for_status()
                result = response.json()
                if isinstance(result, dict) and isinstance(result.get("id"), str) and result["id"].strip():
                    return
        except (httpx.HTTPError, ValueError):
            pass
        raise ServiceUnavailableError("Email delivery failed. Please retry shortly.") from None


def build_email_sender() -> IEmailSender:
    return {"paused": PausedEmailSender, "resend": ResendEmailSender, "smtp": SmtpEmailSender, "file": FileEmailSender,
            "console": ConsoleEmailSender}[get_settings().EMAIL_BACKEND]()
