from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.errors import AuthError, ForbiddenError, NotReadyError
from app.core.security import decode_access_token
from app.services import auth_service, state

_bearer = HTTPBearer(auto_error=False)


def best_key_or_409(model: str | None) -> str:
    if model:
        return model
    b = state.store().json("best_model.json")
    if not b:
        raise NotReadyError("No trained models yet. Use Model Training Lab first.")
    return b["key"]


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict:
    if creds is None or not creds.credentials:
        raise AuthError("Authentication required. Please sign in.")
    payload = decode_access_token(creds.credentials)
    try:
        uid = int(payload["sub"])
    except (KeyError, ValueError, TypeError):
        raise AuthError("Invalid authentication token.")
    return auth_service.get_user_by_id(uid)


def get_optional_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict | None:
    if creds is None or not creds.credentials:
        return None
    try:
        payload = decode_access_token(creds.credentials)
        return auth_service.get_user_by_id(int(payload["sub"]))
    except Exception:
        return None


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if not user.get("is_admin"):
        raise ForbiddenError("Administrator access required.")
    return user
