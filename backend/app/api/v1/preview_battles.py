"""Google preview exposes just the consented battle flow and private history."""
from typing import Literal

from fastapi import APIRouter, Depends, Response
from pydantic import Field

from app.api.deps import get_battle_service, get_current_principal, get_db_session
from app.api.v1 import battles
from app.api.v1.models import ARCHETYPES_CATALOG
from app.api.v1.preview_accounts import require_site
from app.core.errors import ValidationError
from app.schemas.battle import BattleCreateRequest, BattleCreateResponse
from app.services.free_budget import battle_capacity

router = APIRouter(prefix="/battles", dependencies=[Depends(require_site)])


class PreviewBattle(BattleCreateRequest):
    consent: Literal["groq-v1"]
    clientBattleId: str = Field(pattern=r"^[a-f0-9-]{36}$")


@router.post("", status_code=201)
async def start(payload: PreviewBattle, principal=Depends(get_current_principal),
                service=Depends(get_battle_service)) -> BattleCreateResponse:
    lenses = {item.id for item in ARCHETYPES_CATALOG}
    if payload.archetypeA not in lenses or payload.archetypeB not in lenses:
        raise ValidationError("Choose a listed perspective for each model.")
    if len(payload.question.strip()) < 10 or len((payload.question + (payload.context or "")).encode()) > 1600:
        raise ValidationError("Use a question of at least 10 characters and up to 1,600 bytes including context.")
    return await service.create_battle(principal.user_id, payload)


@router.get("/capacity")
async def capacity(response: Response, principal=Depends(get_current_principal),
                   db=Depends(get_db_session)) -> dict:
    response.headers["Cache-Control"] = "private, no-store"
    return await battle_capacity(db, principal.user_id)


router.get("")(battles.list_battles)
router.get("/{battle_id}")(battles.get_battle)
router.get("/{battle_id}/events")(battles.stream_battle_events)
router.post("/{battle_id}/cancel")(battles.cancel_battle)
