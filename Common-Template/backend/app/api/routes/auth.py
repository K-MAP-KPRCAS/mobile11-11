from fastapi import APIRouter, Depends, Header, HTTPException, status
from typing import Optional
import httpx

from app.core.responses import api_response
from app.core.security import get_current_user
from app.core.config import settings
from app.models.schemas import CurrentUser, ForgotPasswordRequest, LoginRequest, RegisterRequest
from app.services.repository import get_repository

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register")
def register(payload: RegisterRequest):
    repo = get_repository()
    result = repo.register_user(
        email=payload.email,
        password=payload.password,
        full_name=payload.full_name,
        workshop_name=payload.workshop_name or "My Workshop",
        tz=payload.timezone,
        role=payload.role,
        workshop_id=payload.workshop_id,
    )
    return api_response(data=result, message="Account created", status_code=status.HTTP_201_CREATED)


@router.post("/login")
def login(payload: LoginRequest):
    repo = get_repository()
    result = repo.login_user(email=payload.email, password=payload.password)
    return api_response(data=result, message="Login successful")


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    if not (settings.supabase_url and settings.supabase_anon_key):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is not configured",
        )
    try:
        response = httpx.post(
            f"{settings.supabase_url}/auth/v1/recover",
            headers={
                "apikey": settings.supabase_anon_key,
                "Authorization": f"Bearer {settings.supabase_anon_key}",
                "Content-Type": "application/json",
            },
            json={"email": payload.email},
            timeout=10.0,
        )
        if response.status_code not in (200, 202, 204):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unable to request a password reset",
            )
    except httpx.HTTPError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reach Supabase Auth",
        )
    return api_response(
        data={"email": payload.email},
        message="If the account exists, password reset instructions will be sent",
    )


@router.post("/logout")
def logout(authorization: Optional[str] = Header(default=None), user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        repo.logout_token(token)
    return api_response(data={"logged_out": True}, message="Logged out")


@router.get("/me")
def get_me(user: CurrentUser = Depends(get_current_user)):
    repo = get_repository()
    workshop = repo.get_workshop(user.workshop_id)
    return api_response(data={"user": user.model_dump(mode="json"), "workshop": workshop})
