from fastapi import APIRouter, Depends, Header, status
from typing import Optional

from app.core.responses import api_response
from app.core.security import get_current_user
from app.models.schemas import CurrentUser, LoginRequest, RegisterRequest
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
