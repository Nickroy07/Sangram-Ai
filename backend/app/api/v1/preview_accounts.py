"""Only Google sessions and the current user's profile are available in the beta."""

from fastapi import APIRouter, Depends, Request, Response

from app.api.deps import get_auth_service
from app.api.v1.auth import _set_auth_cookies, logout, refresh_tokens
from app.api.v1.users import get_profile
from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.interfaces.auth import IAuthService
from app.schemas.auth import GoogleLoginRequest


async def require_site(request: Request) -> None:
    site = get_settings().FRONTEND_URL
    if f"https://{request.headers.get('host')}" != site or (
        request.method != "GET" and request.headers.get("origin") != site
    ):
        raise ForbiddenError("Open Sangram AI on its official website to sign in.")


router = APIRouter(dependencies=[Depends(require_site)])


@router.post("/auth/google")
async def continue_with_google(
    payload: GoogleLoginRequest,
    response: Response,
    auth_service: IAuthService = Depends(get_auth_service),
) -> dict:
    # Do not persist a client IP or browser fingerprint for preview accounts.
    tokens = await auth_service.authenticate_google(payload.credential)
    _set_auth_cookies(response, tokens)
    return {"success": True}


router.post("/auth/refresh", response_model_exclude={"access_token", "refresh_token"})(refresh_tokens)
router.post("/auth/logout")(logout)
router.get("/users/me/profile")(get_profile)
