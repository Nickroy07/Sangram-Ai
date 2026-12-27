"""Authentication service (Developer 2) implementing IAuthService.

Security rules enforced here:
- every lookup that returns user data is keyed by the authenticated user id;
- secrets (refresh token, email code, reset token) are stored only as keyed digests;
- login/forgot-password responses do not reveal whether an email exists;
- password change/reset revokes sessions; logout revokes the session server-side.
"""

import asyncio
import hmac
import logging
from datetime import datetime, timedelta, timezone
from typing import Callable, List, Optional

import jwt
from email_validator import EmailNotValidError, validate_email
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import security
from app.core.config import get_settings
from app.core.errors import (
    AuthenticationError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    RateLimitError,
    ServiceUnavailableError,
    ValidationError,
)
from app.db.auth_models import (
    EmailChange,
    EmailVerification,
    OtpChallenge,
    OtpThrottleEvent,
    PasswordReset,
    UserSession,
)
from app.proposals.entities import Profile, User
from app.schemas.auth import (
    CurrentPrincipal,
    LoginRequest,
    RegisterRequest,
    SessionInfo,
    TokenResponse,
    UserProfileResponse,
)
from app.services.common import aware, build_profile, get_tier, normalize_email, utcnow
from app.services.email import IEmailSender
from app.services.sms import DisabledSmsSender, ISmsSender, mask_phone, normalize_e164

try:
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token as google_id_token
except ImportError:  # Minimal installs must still support email/password.
    google_id_token = None


def google_available() -> bool:
    return google_id_token is not None and bool(get_settings().GOOGLE_CLIENT_ID.strip())


logger = logging.getLogger("sangram_ai.auth")

_BAD_LOGIN = "Incorrect email or password."


def validate_password_policy(password: str, email: str, name: str = "") -> None:
    """Length is enforced by the schemas; this adds the content rules."""
    lowered = password.lower()
    problems = []
    if lowered == email.lower() or (name and lowered == name.strip().lower()):
        problems.append("Password must not match your email or name.")
    if password.isdigit():
        problems.append("Password must not be only digits.")
    if len(set(password)) < 4:
        problems.append("Password is too repetitive.")
    if problems:
        raise ValidationError("Password does not meet the policy.", details=problems)


class AuthService:
    def __init__(
        self,
        db: AsyncSession,
        email_sender: IEmailSender,
        sms_sender: Optional[ISmsSender] = None,
        enqueue: Optional[Callable] = None,
    ) -> None:
        self.db = db
        self.email = email_sender
        self.enqueue = enqueue
        self.sms: ISmsSender = sms_sender if sms_sender is not None else DisabledSmsSender()
        self.settings = get_settings()

    # ------------------------------------------------------------------ google verifier
    async def _verify_google_id_token(self, credential: str) -> dict:
        """Cryptographically verifies a Google ID token using google-auth."""
        client_id = (self.settings.GOOGLE_CLIENT_ID or "").strip()
        if not client_id or google_id_token is None:
            raise ServiceUnavailableError("Google sign-in is not configured on this server.")
        token = (credential or "").strip()
        if not token:
            raise AuthenticationError("Google authentication failed. Invalid or expired token.")

        def _verify() -> dict:
            request = google_requests.Request()

            def bounded_request(*args, **kwargs):
                kwargs["timeout"] = 5
                return request(*args, **kwargs)

            return google_id_token.verify_oauth2_token(token, bounded_request, audience=client_id)

        try:
            claims = await asyncio.to_thread(_verify)
        except ValueError:
            logger.warning("Google ID token verification rejected.")
            raise AuthenticationError("Google authentication failed. Invalid or expired token.")
        except Exception:
            logger.error("Google ID token verification failed due to verifier error.")
            raise AuthenticationError("Could not verify Google sign-in right now. Please try again.")

        if not isinstance(claims, dict):
            raise AuthenticationError("Google authentication failed. Invalid or expired token.")

        iss = claims.get("iss")
        if iss not in ("accounts.google.com", "https://accounts.google.com"):
            raise AuthenticationError("Invalid Google credential issuer.")

        if claims.get("aud") != client_id:
            raise AuthenticationError("Google credential was not issued for this application.")

        exp = claims.get("exp")
        now_ts = int(datetime.now(timezone.utc).timestamp())
        if type(exp) is not int or exp <= now_ts:
            raise AuthenticationError("Google authentication failed. Invalid or expired token.")

        sub = claims.get("sub")
        if not isinstance(sub, str) or not sub.strip() or len(sub) > 255 or sub != sub.strip():
            raise AuthenticationError("Google credential is missing a valid subject identifier.")

        raw_email = claims.get("email")
        if not isinstance(raw_email, str) or not raw_email.strip() or claims.get("email_verified") is not True:
            raise AuthenticationError("Google account does not contain a verified email address.")

        try:
            validate_email(raw_email, check_deliverability=False)
        except EmailNotValidError:
            raise AuthenticationError("Invalid Google email address.") from None

        return {
            "iat": claims.get("iat"),
            "sub": sub,
            "email": normalize_email(raw_email),
            "name": claims["name"] if isinstance(claims.get("name"), str) else None,
            "picture": claims["picture"][:512] if isinstance(claims.get("picture"), str) else None,
        }

    # ------------------------------------------------------------------ otp helpers
    def _ensure_sms_enabled(self) -> None:
        if not self.sms.enabled:
            raise ServiceUnavailableError(
                "Mobile sign-in is currently unavailable because SMS delivery is not configured."
            )

    def _phone_hash(self, phone_e164: str) -> str:
        return security.digest(phone_e164, "otp-phone")

    def _ip_hash(self, ip_address: Optional[str]) -> Optional[str]:
        if not ip_address:
            return None
        return security.digest(ip_address.strip(), "otp-ip")

    def _otp_code_hash(self, purpose: str, phone_e164: str, code: str, user_id: Optional[str] = None) -> str:
        scope = f"{purpose}:{user_id or ''}:{phone_e164}:{code}"
        return security.digest(scope, "sms-otp")

    async def _enforce_otp_throttle(
        self, purpose: str, phone_hash: str, ip_hash: Optional[str]
    ) -> None:
        s = self.settings
        now = utcnow()

        # Serialize admission and invalidation across workers, releasing before network I/O.
        if self.db.get_bind().dialect.name == "postgresql":
            await self.db.execute(text("SELECT pg_advisory_xact_lock(90871227)"))
        retention = max(s.SMS_RESEND_COOLDOWN_SECONDS, 60 * s.SMS_PHONE_RATE_LIMIT_WINDOW_MINUTES,
                        60 * s.SMS_IP_RATE_LIMIT_WINDOW_MINUTES)
        # The first write also obtains the SQLite writer lock before the counts.
        await self.db.execute(delete(OtpThrottleEvent).where(
            OtpThrottleEvent.created_at < now - timedelta(seconds=retention)
        ))
        await self.db.execute(delete(OtpChallenge).where(OtpChallenge.expires_at <= now))
        cooldown_cutoff = now - timedelta(seconds=s.SMS_RESEND_COOLDOWN_SECONDS)
        recent_phone = (
            await self.db.execute(
                select(OtpThrottleEvent.created_at)
                .where(
                    OtpThrottleEvent.purpose == purpose,
                    OtpThrottleEvent.phone_hash == phone_hash,
                    OtpThrottleEvent.created_at > cooldown_cutoff,
                )
                .order_by(OtpThrottleEvent.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if recent_phone is not None:
            raise RateLimitError("Please wait before requesting another verification code.")

        phone_window = now - timedelta(minutes=s.SMS_PHONE_RATE_LIMIT_WINDOW_MINUTES)
        phone_count = (
            await self.db.execute(
                select(func.count(OtpThrottleEvent.id)).where(
                    OtpThrottleEvent.phone_hash == phone_hash,
                    OtpThrottleEvent.created_at > phone_window,
                )
            )
        ).scalar_one()
        if phone_count >= s.SMS_PHONE_RATE_LIMIT_MAX:
            raise RateLimitError("Too many verification code requests for this number. Try again later.")

        if ip_hash:
            ip_window = now - timedelta(minutes=s.SMS_IP_RATE_LIMIT_WINDOW_MINUTES)
            ip_count = (
                await self.db.execute(
                    select(func.count(OtpThrottleEvent.id)).where(
                        OtpThrottleEvent.ip_hash == ip_hash,
                        OtpThrottleEvent.created_at > ip_window,
                    )
                )
            ).scalar_one()
            if ip_count >= s.SMS_IP_RATE_LIMIT_MAX:
                raise RateLimitError("Too many verification code requests from this network. Try again later.")

        self.db.add(OtpThrottleEvent(purpose=purpose, phone_hash=phone_hash, ip_hash=ip_hash))
        await self.db.flush()

    async def _create_and_send_otp(
        self,
        purpose: str,
        phone_e164: str,
        phone_hash: str,
        user_id: Optional[str],
    ) -> None:
        s = self.settings
        invalidate_stmt = (
            update(OtpChallenge)
            .where(
                OtpChallenge.purpose == purpose,
                OtpChallenge.phone_hash == phone_hash,
                OtpChallenge.used_at.is_(None),
            )
            .values(used_at=utcnow())
        )
        await self.db.execute(invalidate_stmt)
        if user_id and purpose == "phone_link":
            await self.db.execute(
                update(OtpChallenge)
                .where(
                    OtpChallenge.purpose == purpose,
                    OtpChallenge.user_id == user_id,
                    OtpChallenge.used_at.is_(None),
                )
                .values(used_at=utcnow())
            )

        code = security.new_numeric_code(6)
        self.db.add(
            OtpChallenge(
                purpose=purpose,
                user_id=user_id,
                phone_hash=phone_hash,
                code_hash=self._otp_code_hash(purpose, phone_e164, code, user_id),
                expires_at=utcnow() + timedelta(minutes=s.SMS_OTP_EXPIRE_MINUTES),
            )
        )
        await self.db.commit()
        if purpose == "phone_login" and self.enqueue:
            # Do not expose the gateway round trip or failures to anonymous callers.
            self.enqueue(self._deliver_login_code, phone_e164, code, s.SMS_OTP_EXPIRE_MINUTES)
        else:
            await self.sms.send_otp(phone_e164, code, s.SMS_OTP_EXPIRE_MINUTES)

    async def _deliver_login_code(self, phone: str, code: str, minutes: int) -> None:
        try:
            await self.sms.send_otp(phone, code, minutes)
        except ServiceUnavailableError:
            logger.warning("SMS login delivery failed.")

    async def _consume_otp(
        self,
        purpose: str,
        phone_e164: str,
        code: str,
        user_id: Optional[str] = None,
    ) -> OtpChallenge:
        phone_hash = self._phone_hash(phone_e164)
        stmt = (
            select(OtpChallenge)
            .where(
                OtpChallenge.purpose == purpose,
                OtpChallenge.phone_hash == phone_hash,
                OtpChallenge.used_at.is_(None),
            )
            .order_by(OtpChallenge.created_at.desc())
            .limit(1)
        )
        if user_id is not None:
            stmt = stmt.where(OtpChallenge.user_id == user_id)

        record = (await self.db.execute(stmt)).scalar_one_or_none()
        invalid = "This code is invalid or has expired. Request a new one."
        if record is None or aware(record.expires_at) <= utcnow():
            raise ValidationError(invalid)

        expected = self._otp_code_hash(purpose, phone_e164, code, record.user_id)
        correct = hmac.compare_digest(expected, record.code_hash)
        # Compare-and-set on the database row prevents lost attempts and concurrent replay.
        now = utcnow()
        changed = await self.db.execute(
            update(OtpChallenge)
            .where(
                OtpChallenge.id == record.id,
                OtpChallenge.used_at.is_(None),
                OtpChallenge.expires_at > now,
                OtpChallenge.attempts < self.settings.SMS_OTP_MAX_ATTEMPTS,
            )
            .values(**({"used_at": now} if correct else {"attempts": OtpChallenge.attempts + 1}))
            .execution_options(synchronize_session=False)
        )
        if changed.rowcount != 1 or not correct:
            await self.db.commit()
            raise ValidationError(invalid)
        return record

    # ------------------------------------------------------------------ helpers
    async def _issue_session(
        self, user: User, user_agent: Optional[str], ip_address: Optional[str]
    ) -> TokenResponse:
        s = self.settings
        refresh = security.new_opaque_token()
        session = UserSession(
            user_id=user.id,
            refresh_token_hash=security.digest(refresh, "refresh"),
            user_agent=(user_agent or "")[:512] or None,
            ip_address=(ip_address or "")[:64] or None,
            expires_at=utcnow() + timedelta(days=s.REFRESH_TOKEN_EXPIRE_DAYS),
        )
        self.db.add(session)
        await self.db.flush()  # populates session.id
        access = security.create_access_token(user.id, session.id)
        await self.db.commit()
        return TokenResponse(
            access_token=access,
            token_type="bearer",
            expires_in=s.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            refresh_token=refresh,
        )

    async def _revoke_sessions(self, user_id: str, except_session_id: Optional[str] = None) -> None:
        stmt = (
            update(UserSession)
            .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
            .values(revoked_at=utcnow())
        )
        if except_session_id:
            stmt = stmt.where(UserSession.id != except_session_id)
        await self.db.execute(stmt)

    async def _send_verification_code(self, user: User) -> None:
        s = self.settings
        # Invalidate older unused codes so only the newest works.
        await self.db.execute(
            update(EmailVerification)
            .where(EmailVerification.user_id == user.id, EmailVerification.used_at.is_(None))
            .values(used_at=utcnow())
        )
        code = security.new_numeric_code(6)
        self.db.add(
            EmailVerification(
                user_id=user.id,
                code_hash=security.digest(f"{user.id}:{code}", "email-code"),
                expires_at=utcnow() + timedelta(minutes=s.EMAIL_VERIFICATION_EXPIRE_MINUTES),
            )
        )
        await self.db.commit()
        await self.email.send(
            user.email,
            "Your Sangram AI verification code",
            f"Your verification code is {code}. It expires in {s.EMAIL_VERIFICATION_EXPIRE_MINUTES} minutes.\n"
            "If you did not create an account, ignore this email.",
        )

    # --------------------------------------------------------------- IAuthService
    async def register(self, payload: RegisterRequest) -> UserProfileResponse:
        email = normalize_email(str(payload.email))
        name = payload.name.strip()
        validate_password_policy(payload.password, email, name)
        if (await self.db.execute(select(User.id).where(User.email == email))).first():
            raise ConflictError("An account with this email already exists.")
        user = User(email=email, password_hash=security.hash_password(payload.password))
        profile = Profile(user_id="", name=name)
        self.db.add(user)
        try:
            await self.db.flush()
            profile.user_id = user.id
            self.db.add(profile)
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            raise ConflictError("An account with this email already exists.")
        try:
            await self._send_verification_code(user)
        except ServiceUnavailableError:
            raise ServiceUnavailableError(
                "Account created, but email delivery failed. Sign in and request a new code."
            ) from None
        return build_profile(user, profile, "free")

    async def authenticate(
        self,
        credentials: LoginRequest,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> TokenResponse:
        email = normalize_email(str(credentials.email))
        user = (await self.db.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if user is None:
            security.burn_password_check(credentials.password)
            raise AuthenticationError(_BAD_LOGIN)
        if not security.verify_password(credentials.password, user.password_hash):
            raise AuthenticationError(_BAD_LOGIN)
        if not user.is_active:
            raise AuthenticationError("This account is disabled.")
        if security.needs_rehash(user.password_hash):
            user.password_hash = security.hash_password(credentials.password)
        return await self._issue_session(user, user_agent, ip_address)

    async def authenticate_google(
        self,
        credential: str,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> TokenResponse:
        """Verifies a Google ID token cryptographically and resolves or creates the account.

        Returning users match by Google subject ID (`google_sub`). Existing email accounts
        without a linked `google_sub` are NEVER auto-linked or auto-verified; the caller must
        sign in with their password and explicitly link Google after proving ownership.
        """
        claims = await self._verify_google_id_token(credential)
        sub = claims["sub"]
        email = claims["email"]

        user = (await self.db.execute(select(User).where(User.google_sub == sub))).scalar_one_or_none()
        if user is not None:
            if not user.is_active:
                raise AuthenticationError("This account is disabled.")
            return await self._issue_session(user, user_agent, ip_address)

        existing_email_user = (
            await self.db.execute(select(User).where(User.email == email))
        ).scalar_one_or_none()
        if existing_email_user is not None:
            raise ConflictError(
                "An account with this email already exists. Sign in with your email and password, "
                "then link Google from Security Settings.",
                details={"reason": "ACCOUNT_LINK_REQUIRED"},
            )

        user = User(
            email=email,
            password_hash=security.hash_password(security.new_opaque_token()),
            role="user",
            is_active=True,
            is_verified=True,
            google_sub=sub,
        )
        self.db.add(user)
        try:
            await self.db.flush()
            name = (claims.get("name") or email.split("@")[0])[:100]
            profile = Profile(
                user_id=user.id,
                name=name,
                avatar_url=claims.get("picture"),
            )
            self.db.add(profile)
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            raise ConflictError("An account with this Google identity or email already exists.")

        return await self._issue_session(user, user_agent, ip_address)

    async def link_google(self, user_id: str, credential: str, password: str) -> bool:
        """Links a verified Google subject ID to an authenticated account after password proof."""
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if not user.is_active:
            raise AuthenticationError("This account is disabled.")
        if not security.verify_password(password, user.password_hash):
            # 422, not 401: keep the active session alive.
            raise ValidationError("Current password is incorrect.", details=[{"loc": ["password"]}])

        claims = await self._verify_google_id_token(credential)
        sub = claims["sub"]

        if not user.is_verified or claims["email"] != user.email:
            raise ForbiddenError("Verify your email and choose the matching Google account.")
        if user.google_sub and user.google_sub != sub:
            raise ConflictError("A Google account is already linked.")

        other = (await self.db.execute(select(User.id).where(User.google_sub == sub))).scalar_one_or_none()
        if other is not None and other != user.id:
            raise ConflictError("This Google account is already linked to another Sangram account.")

        user.google_sub = sub
        try:
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            raise ConflictError("This Google account is already linked to another Sangram account.")
        return True

    async def send_mobile_link_code(
        self,
        user_id: str,
        country_code: str,
        number: str,
        password: Optional[str] = None,
        google_credential: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> str:
        """Confirms identity, checks phone uniqueness, and sends a phone_link OTP."""
        self._ensure_sms_enabled()
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if not user.is_active:
            raise AuthenticationError("This account is disabled.")
        if not user.is_verified:
            raise ForbiddenError("Verify your email address before linking a mobile number.")

        # Require fresh proof of account ownership before linking a phone number.
        if password:
            if not security.verify_password(password, user.password_hash):
                raise ValidationError("Current password is incorrect.", details=[{"loc": ["password"]}])
        elif google_credential:
            if not user.google_sub:
                raise ValidationError("Use your current password to confirm your identity.")
            claims = await self._verify_google_id_token(google_credential)
            issued = claims["iat"]
            if type(issued) is not int or not 0 <= utcnow().timestamp() - issued <= 300:
                raise ValidationError("Sign in with Google again to confirm your identity.")
            if claims["sub"] != user.google_sub:
                raise ValidationError("Google account does not match this Sangram account.")
        else:
            raise ValidationError(
                "Confirm your identity with your current password or Google sign-in before linking a mobile number."
            )

        phone_e164 = normalize_e164(country_code, number)
        existing = (await self.db.execute(select(User.id).where(User.phone_e164 == phone_e164))).scalar_one_or_none()
        if existing is not None:
            if existing == user.id:
                raise ValidationError("This mobile number is already linked to your account.")
            raise ConflictError("This mobile number is already linked to another account.")

        phone_hash = self._phone_hash(phone_e164)
        await self._enforce_otp_throttle("phone_link", phone_hash, self._ip_hash(ip_address))
        await self._create_and_send_otp("phone_link", phone_e164, phone_hash, user_id=user.id)
        return mask_phone(phone_e164)

    async def verify_mobile_link_code(
        self,
        user_id: str,
        country_code: str,
        number: str,
        code: str,
    ) -> str:
        """Consumes a phone_link OTP and stores the unique verified E.164 mobile number."""
        self._ensure_sms_enabled()
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if not user.is_active:
            raise AuthenticationError("This account is disabled.")
        if not user.is_verified:
            raise ForbiddenError("Verify your email address before linking a mobile number.")

        phone_e164 = normalize_e164(country_code, number)
        await self._consume_otp("phone_link", phone_e164, code, user_id=user.id)

        existing = (await self.db.execute(select(User.id).where(User.phone_e164 == phone_e164))).scalar_one_or_none()
        if existing is not None and existing != user.id:
            await self.db.rollback()
            raise ConflictError("This mobile number is already linked to another account.")

        user.phone_e164 = phone_e164
        user.phone_verified_at = utcnow()
        # Intentionally never modifies user.is_verified (email verification is separate).
        try:
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            raise ConflictError("This mobile number is already linked to another account.")
        return mask_phone(phone_e164)

    async def send_mobile_login_code(
        self,
        country_code: str,
        number: str,
        ip_address: Optional[str] = None,
    ) -> bool:
        """Sends a phone_login OTP if matched to an active verified phone; response is always generic."""
        self._ensure_sms_enabled()
        phone_e164 = normalize_e164(country_code, number)
        phone_hash = self._phone_hash(phone_e164)
        await self._enforce_otp_throttle("phone_login", phone_hash, self._ip_hash(ip_address))

        user = (
            await self.db.execute(
                select(User).where(
                    User.phone_e164 == phone_e164,
                    User.phone_verified_at.is_not(None),
                )
            )
        ).scalar_one_or_none()
        if user is not None and user.is_active and user.is_verified:
            await self._create_and_send_otp("phone_login", phone_e164, phone_hash, user_id=user.id)
        else:
            # Apply the same quota to unknown numbers.
            await self.db.commit()
        return True

    async def verify_mobile_login_code(
        self,
        country_code: str,
        number: str,
        code: str,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> TokenResponse:
        """Verifies a phone_login OTP and issues a session without creating or merging accounts."""
        self._ensure_sms_enabled()
        phone_e164 = normalize_e164(country_code, number)
        record = await self._consume_otp("phone_login", phone_e164, code, user_id=None)

        user = (
            await self.db.execute(
                select(User).where(
                    User.id == record.user_id,
                    User.is_verified.is_(True),
                    User.phone_e164 == phone_e164,
                    User.phone_verified_at.is_not(None),
                )
            )
        ).scalar_one_or_none()
        if user is None:
            await self.db.commit()
            raise AuthenticationError("Invalid or expired verification code.")
        if not user.is_active:
            await self.db.commit()
            raise AuthenticationError("This account is disabled.")

        return await self._issue_session(user, user_agent, ip_address)

    async def verify_token(self, token: str) -> CurrentPrincipal:
        try:
            claims = security.decode_access_token(token)
        except jwt.PyJWTError:
            raise AuthenticationError("Your session is invalid or has expired. Please log in again.")
        row = (
            await self.db.execute(
                select(UserSession, User)
                .join(User, User.id == UserSession.user_id)
                .where(UserSession.id == claims["sid"], UserSession.user_id == claims["sub"])
            )
        ).first()
        if row is None:
            raise AuthenticationError("Your session is invalid or has expired. Please log in again.")
        session, user = row
        if session.revoked_at is not None or aware(session.expires_at) <= utcnow() or not user.is_active:
            raise AuthenticationError("Your session is invalid or has expired. Please log in again.")
        return CurrentPrincipal(
            user_id=user.id,
            email=user.email,
            role=user.role,
            tier=await get_tier(self.db, user.id),
            permissions=[],
            session_id=session.id,
            is_verified=user.is_verified,
        )

    async def refresh_tokens(self, refresh_token: str) -> TokenResponse:
        digest = security.digest(refresh_token, "refresh")
        session = (
            await self.db.execute(select(UserSession).where(UserSession.refresh_token_hash == digest))
        ).scalar_one_or_none()
        if session is None or session.revoked_at is not None or aware(session.expires_at) <= utcnow():
            raise AuthenticationError("Refresh token is invalid or expired. Please log in again.")
        user = (await self.db.execute(select(User).where(User.id == session.user_id))).scalar_one_or_none()
        if user is None or not user.is_active:
            raise AuthenticationError("Refresh token is invalid or expired. Please log in again.")
        # Rotate: the old refresh token stops working as soon as this commits.
        new_refresh = security.new_opaque_token()
        session.refresh_token_hash = security.digest(new_refresh, "refresh")
        session.last_used_at = utcnow()
        session.expires_at = utcnow() + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS)
        access = security.create_access_token(user.id, session.id)
        await self.db.commit()
        return TokenResponse(
            access_token=access,
            token_type="bearer",
            expires_in=self.settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            refresh_token=new_refresh,
        )

    async def logout(self, session_id: str) -> None:
        await self.db.execute(
            update(UserSession)
            .where(UserSession.id == session_id, UserSession.revoked_at.is_(None))
            .values(revoked_at=utcnow())
        )
        await self.db.commit()

    async def verify_email(self, user_id: str, code: str) -> bool:
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if user.is_verified:
            return True
        record = (
            await self.db.execute(
                select(EmailVerification)
                .where(EmailVerification.user_id == user_id, EmailVerification.used_at.is_(None))
                .order_by(EmailVerification.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if record is None or aware(record.expires_at) <= utcnow():
            raise ValidationError("This code has expired. Request a new one.")
        if record.attempts >= self.settings.EMAIL_VERIFICATION_MAX_ATTEMPTS:
            raise ValidationError("Too many incorrect attempts. Request a new code.")
        expected = security.digest(f"{user_id}:{code.strip()}", "email-code")
        if not hmac.compare_digest(expected, record.code_hash):
            record.attempts += 1
            await self.db.commit()  # persist the attempt before raising
            raise ValidationError("Incorrect verification code. Check the latest email and try again.")
        record.used_at = utcnow()
        user.is_verified = True
        await self.db.commit()
        return True

    async def resend_verification(self, user_id: str) -> bool:
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if user.is_verified:
            return True
        latest = (
            await self.db.execute(
                select(EmailVerification.created_at)
                .where(EmailVerification.user_id == user_id)
                .order_by(EmailVerification.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        cooldown = timedelta(seconds=self.settings.EMAIL_RESEND_COOLDOWN_SECONDS)
        if latest is not None and utcnow() - aware(latest) < cooldown:
            raise RateLimitError("Please wait a minute before requesting another code.")
        await self._send_verification_code(user)
        return True

    async def change_password(
        self, user_id: str, current_password: str, new_password: str, keep_session_id: Optional[str] = None
    ) -> bool:
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if not security.verify_password(current_password, user.password_hash):
            # 422, not 401: a 401 would make the frontend treat the session as expired.
            raise ValidationError("Current password is incorrect.", details=[{"loc": ["currentPassword"]}])
        validate_password_policy(new_password, user.email)
        user.password_hash = security.hash_password(new_password)
        await self._revoke_sessions(user_id, except_session_id=keep_session_id)
        await self.db.commit()
        return True

    async def request_email_change(self, user_id: str, new_email: str, password: str) -> bool:
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None:
            raise NotFoundError("User not found.")
        if not security.verify_password(password, user.password_hash):
            raise ValidationError("Password is incorrect.", details=[{"loc": ["password"]}])
        new_email = normalize_email(new_email)
        if new_email == user.email:
            raise ValidationError("This is already your email address.")
        if (await self.db.execute(select(User.id).where(User.email == new_email))).first():
            raise ConflictError("An account with this email already exists.")
        latest = (
            await self.db.execute(
                select(EmailChange.created_at)
                .where(EmailChange.user_id == user_id)
                .order_by(EmailChange.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        cooldown = timedelta(seconds=self.settings.EMAIL_RESEND_COOLDOWN_SECONDS)
        if latest is not None and utcnow() - aware(latest) < cooldown:
            raise RateLimitError("Please wait a minute before requesting another code.")
        await self.db.execute(
            update(EmailChange)
            .where(EmailChange.user_id == user_id, EmailChange.used_at.is_(None))
            .values(used_at=utcnow())
        )
        code = security.new_numeric_code(6)
        self.db.add(
            EmailChange(
                user_id=user_id,
                new_email=new_email,
                code_hash=security.digest(f"{user_id}:{new_email}:{code}", "email-change"),
                expires_at=utcnow() + timedelta(minutes=self.settings.EMAIL_VERIFICATION_EXPIRE_MINUTES),
            )
        )
        await self.db.commit()
        await self.email.send(
            new_email,
            "Confirm your new Sangram AI email",
            f"Your confirmation code is {code}. It expires in "
            f"{self.settings.EMAIL_VERIFICATION_EXPIRE_MINUTES} minutes.\n"
            "If you did not request this, ignore this email.",
        )
        return True

    async def confirm_email_change(self, user_id: str, code: str, keep_session_id: Optional[str] = None) -> str:
        record = (
            await self.db.execute(
                select(EmailChange)
                .where(EmailChange.user_id == user_id, EmailChange.used_at.is_(None))
                .order_by(EmailChange.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if record is None or aware(record.expires_at) <= utcnow():
            raise ValidationError("This code has expired. Start the email change again.")
        if record.attempts >= self.settings.EMAIL_VERIFICATION_MAX_ATTEMPTS:
            raise ValidationError("Too many incorrect attempts. Start the email change again.")
        expected = security.digest(f"{user_id}:{record.new_email}:{code.strip()}", "email-change")
        if not hmac.compare_digest(expected, record.code_hash):
            record.attempts += 1
            await self.db.commit()  # persist the attempt before raising
            raise ValidationError("Incorrect confirmation code.")
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one()
        if (await self.db.execute(select(User.id).where(User.email == record.new_email))).first():
            raise ConflictError("An account with this email already exists.")
        old_email = user.email
        user.email = record.new_email
        user.is_verified = True  # the code proved ownership of the new address
        record.used_at = utcnow()
        await self._revoke_sessions(user_id, except_session_id=keep_session_id)
        try:
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            raise ConflictError("An account with this email already exists.")
        await self.email.send(
            old_email,
            "Your Sangram AI email was changed",
            f"The email on your account was changed to {user.email}. "
            "If this wasn't you, reset your password immediately.",
        )
        return user.email

    async def list_sessions(self, user_id: str, current_session_id: Optional[str] = None) -> List[SessionInfo]:
        rows = (
            await self.db.execute(
                select(UserSession)
                .where(
                    UserSession.user_id == user_id,
                    UserSession.revoked_at.is_(None),
                    UserSession.expires_at > utcnow(),
                )
                .order_by(UserSession.last_used_at.desc())
            )
        ).scalars()
        return [
            SessionInfo(
                id=r.id,
                user_agent=r.user_agent,
                ip_address=r.ip_address,
                created_at=aware(r.created_at),
                last_used_at=aware(r.last_used_at),
                is_current=(r.id == current_session_id),
            )
            for r in rows
        ]

    async def revoke_session(self, user_id: str, session_id: str) -> bool:
        result = await self.db.execute(
            update(UserSession)
            .where(
                UserSession.id == session_id,
                UserSession.user_id == user_id,  # ownership check: others' sessions look nonexistent
                UserSession.revoked_at.is_(None),
            )
            .values(revoked_at=utcnow())
        )
        await self.db.commit()
        if result.rowcount == 0:
            raise NotFoundError("Session not found.")
        return True

    async def forgot_password(self, email: str) -> bool:
        user = (
            await self.db.execute(select(User).where(User.email == normalize_email(email)))
        ).scalar_one_or_none()
        if user is not None and user.is_active:
            await self.db.execute(
                update(PasswordReset)
                .where(PasswordReset.user_id == user.id, PasswordReset.used_at.is_(None))
                .values(used_at=utcnow())
            )
            token = security.new_opaque_token()
            self.db.add(
                PasswordReset(
                    user_id=user.id,
                    token_hash=security.digest(token, "password-reset"),
                    expires_at=utcnow() + timedelta(minutes=self.settings.PASSWORD_RESET_EXPIRE_MINUTES),
                )
            )
            await self.db.commit()
            link = f"{self.settings.FRONTEND_URL.rstrip('/')}/auth/reset-password?token={token}"
            try:
                await self.email.send(
                    user.email,
                    "Reset your Sangram AI password",
                    f"Use this link to choose a new password (valid {self.settings.PASSWORD_RESET_EXPIRE_MINUTES} minutes):\n"
                    f"{link}\nIf you did not request this, ignore this email.",
                )
            except ServiceUnavailableError:
                logger.warning("Password reset email delivery failed.")
        return True  # identical response whether or not the account exists

    async def reset_password(self, token: str, new_password: str) -> bool:
        record = (
            await self.db.execute(
                select(PasswordReset).where(PasswordReset.token_hash == security.digest(token, "password-reset"))
            )
        ).scalar_one_or_none()
        if record is None or record.used_at is not None or aware(record.expires_at) <= utcnow():
            raise ValidationError("This reset link is invalid or has expired.")
        user = (await self.db.execute(select(User).where(User.id == record.user_id))).scalar_one()
        validate_password_policy(new_password, user.email)
        user.password_hash = security.hash_password(new_password)
        record.used_at = utcnow()
        await self._revoke_sessions(user.id)
        await self.db.commit()
        return True
