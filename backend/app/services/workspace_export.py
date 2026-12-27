"""Export only explicitly selected workspace fields for the authenticated owner."""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.proposals.entities import Battle, BattleMessage, Profile, SavedAnswer, User


async def workspace_export(db: AsyncSession, owner: str) -> dict:
    async def rows(statement):
        return [dict(row) for row in (await db.execute(statement)).mappings()]

    profile = await rows(select(User.email, Profile.name, Profile.occupation,
                                Profile.theme, Profile.motion, Profile.default_models)
                         .outerjoin(Profile, Profile.user_id == User.id)
                         .where(User.id == owner))
    battles = await rows(select(Battle.id, Battle.question, Battle.context, Battle.model_a,
                                Battle.model_b, Battle.status, Battle.final_answer, Battle.created_at)
                         .where(Battle.user_id == owner).order_by(Battle.created_at, Battle.id))
    messages = await rows(select(BattleMessage.battle_id, BattleMessage.round,
                                 BattleMessage.speaker, BattleMessage.model_name, BattleMessage.text)
                          .join(Battle, BattleMessage.battle_id == Battle.id)
                          .where(Battle.user_id == owner)
                          .order_by(BattleMessage.battle_id, BattleMessage.round,
                                    BattleMessage.speaker, BattleMessage.id))
    saved = await rows(select(SavedAnswer.battle_id, SavedAnswer.question,
                              SavedAnswer.final_answer, SavedAnswer.fighters, SavedAnswer.notes, SavedAnswer.created_at)
                       .where(SavedAnswer.user_id == owner)
                       .order_by(SavedAnswer.created_at, SavedAnswer.id))
    return dict(version=1, profile=profile[0] if profile else {}, battles=battles,
                messages=messages, saved=saved)
