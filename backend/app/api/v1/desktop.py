"""Short-lived device grants, restricted to the approved website free preview."""
import hashlib
import hmac
import secrets
import time
import os
from uuid import UUID
from collections import deque
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select

from app.api.deps import get_current_principal, get_db_session, get_battle_service
from app.api.v1.preview_battles import PreviewBattle, start as preview_start
from app.schemas.auth import CurrentPrincipal
from app.services import groq_preview
from app.services.free_budget import cloud_capacity
from app.core.config import get_settings
from app.db.auth_models import UserSession
from app.proposals.entities import User
from app.services.common import aware, utcnow
from app.services.desktop_access import describe, entitlement

Digest = Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
Identifier = Annotated[str, Field(pattern="^[0-9a-f]{32}$")]


class Pair(BaseModel):
    model_config = ConfigDict(extra="forbid")
    challenge: Digest


class Approval(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: Identifier
    code: str = Field(pattern="^[A-F0-9]{8}$")
    allowFreeBattles: bool = Field(default=False, strict=True)


class Exchange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: Identifier
    verifier: Digest


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def desktop_router(*, allow_free=False):
    # Bounded single-worker preview. Restart invalidates all pairings and grants.
    pending, sessions = {}, {}
    requests = deque()

    def sweep():
        now = time.monotonic()
        for store in (pending, sessions):
            for key in [k for k, entry in store.items() if entry["expiry"] <= now]:
                del store[key]
        while requests and requests[0] <= now - 60:
            requests.popleft()
        if len(requests) >= 100:
            raise HTTPException(429, "Too many device requests")
        requests.append(now)

    async def guard(request: Request):
        settings = get_settings()
        if settings.ENVIRONMENT == "production" and f"https://{request.headers.get('host')}" != settings.FRONTEND_URL:
            raise HTTPException(403, "Official site required")
        # Render terminates HTTPS at the proxy before the single local worker.
        render_tls = (os.environ.get("RENDER") == "true" and
                      request.headers.get("x-forwarded-proto", "").split(",")[0].strip() == "https")
        if request.url.scheme != "https" and not render_tls and settings.ENVIRONMENT != "test":
            raise HTTPException(403, "HTTPS required")
        if request.headers.get("origin") not in (None, settings.FRONTEND_URL.rstrip("/")):
            raise HTTPException(403, "Untrusted origin")
        if request.method == "POST":
            if not request.headers.get("content-type", "").startswith("application/json"):
                raise HTTPException(403, "Use JSON")
            if len(await request.body()) > (12288 if request.url.path.endswith("/battles") else 2048):
                raise HTTPException(422, "Request too large")
        sweep()

    router = APIRouter(prefix="/desktop", dependencies=[Depends(guard)])

    @router.post("/pair")
    async def pair(body: Pair):
        if len(pending) >= 128:
            raise HTTPException(429, "Pairing busy")
        key, code = secrets.token_hex(16), secrets.token_hex(4).upper()
        pending[key] = dict(challenge=body.challenge, code=digest(code),
                            expiry=time.monotonic()+180, attempts=0, approved=None)
        return {"id": key, "code": code}

    @router.post("/approve")
    async def approve(body: Approval, request: Request, user=Depends(get_current_principal)):
        if (request.headers.get("origin") != get_settings().FRONTEND_URL.rstrip("/")
                or not user.is_verified or not user.session_id):
            raise HTTPException(403, "Verify your account first")
        item = pending.get(body.id)
        if not item or item["approved"] or not hmac.compare_digest(item["code"], digest(body.code)):
            if item and not item["approved"]:
                item["attempts"] += 1
                if item["attempts"] >= 4:
                    pending.pop(body.id)
            raise HTTPException(403, "Invalid or expired code")
        item["approved"] = (user.user_id, user.session_id)
        item["arena"] = allow_free and body.allowFreeBattles
        return {"approved": True}

    @router.post("/exchange")
    async def exchange(body: Exchange):
        item = pending.get(body.id)
        if not item or not hmac.compare_digest(item["challenge"], digest(body.verifier)):
            raise HTTPException(401, "Invalid or expired pairing")
        if not item["approved"]:
            raise HTTPException(409, "Awaiting approval")
        if len(sessions) >= 512:
            raise HTTPException(429, "Service busy")
        del pending[body.id]
        token = secrets.token_urlsafe(48)
        sessions[digest(token)] = dict(owner=item["approved"], expiry=time.monotonic()+1800, arena=item["arena"])
        return {"token": token, "expiresIn": 1800}

    async def identity(authorization: str = Header(""), db=Depends(get_db_session)):
        key = digest(authorization[7:]) if authorization.startswith("Bearer ") else ""
        item = sessions.get(key)
        if item:
            owner, sid = item["owner"]
            row = (await db.execute(select(User, UserSession).join(
                UserSession, User.id == UserSession.user_id).where(
                User.id == owner, UserSession.id == sid, UserSession.revoked_at.is_(None),
                User.is_active.is_(True), User.is_verified.is_(True)))).first()
            if row and aware(row[1].expires_at) > utcnow() and sessions.get(key) is item and item["expiry"] > time.monotonic():
                return key, row[0], item["arena"]
            sessions.pop(key, None)
        raise HTTPException(401, "Please reconnect your desktop")

    @router.get("/account")
    async def account(auth=Depends(identity), db=Depends(get_db_session)):
        owner = auth[1]
        grant = await entitlement(db, owner.id)
        return {"email": owner.email, "plan": describe(grant),
                "profile": digest("desktop-v1/"+str(owner.id)),
                "freeArena": auth[2] and groq_preview.permitted(get_settings())}

    async def arena_owner(auth=Depends(identity)):
        if not allow_free or not auth[2] or not groq_preview.permitted(get_settings()):
            raise HTTPException(403, "Free desktop battles are unavailable")
        return auth[1]

    @router.get("/capacity")
    async def capacity(owner=Depends(arena_owner), db=Depends(get_db_session)):
        return await cloud_capacity(db, owner.id, utcnow())

    @router.post("/battles", status_code=201)
    async def start(payload: PreviewBattle, owner=Depends(arena_owner), service=Depends(get_battle_service)):
        # Consent and all model, prompt, reservation and idempotency checks are shared with web.
        if not all(groq_preview.available(get_settings(), model) for model in (payload.modelA, payload.modelB)):
            raise HTTPException(403, "Select available free models")
        user = CurrentPrincipal(user_id=owner.id, email=owner.email, is_verified=owner.is_verified)
        created = await preview_start(payload, principal=user, service=service)
        return {"battleId": created.battleId}

    @router.get("/battles/{battle_id}")
    async def read(battle_id: UUID, owner=Depends(arena_owner), service=Depends(get_battle_service)):
        result = await service.get_battle(str(battle_id), owner.id)
        return {"id": result.id, "status": result.status,
                "messages": [{"modelId": m.modelId, "speaker": m.speaker, "round": m.round,
                              "text": m.text} for m in result.messages],
                "finalAnswer": result.finalAnswer if result.status == "completed" else ""}

    @router.post("/battles/{battle_id}/cancel")
    async def cancel(battle_id: UUID, owner=Depends(arena_owner), service=Depends(get_battle_service)):
        return {"success": await service.cancel_battle(str(battle_id), owner.id)}

    @router.post("/logout")
    async def logout(auth=Depends(identity)):
        sessions.pop(auth[0], None)
        return {"signedOut": True}

    @router.post("/generate")
    @router.post("/checkout")
    async def held(auth=Depends(identity), db=Depends(get_db_session)):
        grant = await entitlement(db, auth[1].id)
        if grant.status() not in {"trial", "active"}:
            raise HTTPException(403, "No active desktop entitlement")
        raise HTTPException(403, "Commercial release approval is pending")

    return router
