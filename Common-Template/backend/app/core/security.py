from fastapi import Depends, Header
from typing import Optional
import httpx

from app.core.config import settings
from app.core.responses import AppError
from app.models.schemas import CurrentUser
from app.services.repository import get_repository


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AppError(401, "Missing or invalid Authorization header")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise AppError(401, "Empty bearer token")
    return token


def _verify_supabase_jwt(token: str) -> Optional[dict]:
    if not (settings.supabase_url and settings.supabase_anon_key):
        return None
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(
                f"{settings.supabase_url}/auth/v1/user",
                headers={
                    "apikey": settings.supabase_anon_key,
                    "Authorization": f"Bearer {token}",
                },
            )
            if resp.status_code == 200:
                return resp.json()
    except httpx.HTTPError:
        return None
    return None


def get_current_user(authorization: Optional[str] = Header(default=None)) -> CurrentUser:
    token = _extract_bearer_token(authorization)
    repo = get_repository()

    # Check active session in repository (local dev / test mode)
    profile = repo.get_user_by_token(token)
    if profile:
        return CurrentUser(
            id=profile["id"],
            email=profile["email"],
            full_name=profile["full_name"],
            workshop_id=profile["workshop_id"],
            role=profile["role"],
        )

    # Check Supabase Auth token when configured
    supa_user = _verify_supabase_jwt(token)
    if supa_user:
        uid = supa_user.get("id", "")
        meta = supa_user.get("user_metadata") or {}
        return CurrentUser(
            id=uid,
            email=supa_user.get("email", ""),
            full_name=meta.get("full_name", supa_user.get("email", "User")),
            workshop_id=meta.get("workshop_id", uid),
            role=meta.get("role", "owner"),
        )

    raise AppError(401, "Invalid or expired session token")


def require_owner(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    if user.role != "owner":
        raise AppError(403, "Owner role is required for this action")
    return user
