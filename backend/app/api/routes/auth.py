from fastapi import APIRouter, Depends

from app.api.deps import get_current_user, get_optional_user
from app.schemas.schemas import (
    AuthResponse,
    ForgotPasswordRequest,
    LogEventRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserPublic,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=201)
def register(body: RegisterRequest):
    return auth_service.register(
        name=body.name,
        email=body.email,
        password=body.password,
        institution=body.institution or "",
        role=body.role or "Researcher",
    )


@router.post("/login", response_model=AuthResponse)
def login(body: LoginRequest):
    return auth_service.login(email=body.email, password=body.password, remember_me=body.remember_me)


@router.get("/me", response_model=UserPublic)
def me(user: dict = Depends(get_current_user)):
    return user


@router.put("/profile", response_model=UserPublic)
def update_profile(body: ProfileUpdateRequest, user: dict = Depends(get_current_user)):
    return auth_service.update_profile(user["id"], name=body.name, institution=body.institution, role=body.role)


@router.post("/logout")
def logout(user: dict | None = Depends(get_optional_user)):
    auth_service.log_activity("Signed out", "auth", "", user=user)
    return {"message": "Signed out successfully."}


@router.post("/log")
def log_event(body: LogEventRequest, user: dict | None = Depends(get_optional_user)):
    auth_service.log_activity(body.action, body.module, body.details, body.status, user=user)
    return {"ok": True}


@router.post("/forgot-password")
def forgot_password(body: ForgotPasswordRequest):
    return auth_service.request_password_reset(body.email)


@router.post("/reset-password")
def reset_password(body: ResetPasswordRequest):
    return auth_service.reset_password(body.token, body.new_password)
