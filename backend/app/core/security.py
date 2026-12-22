"""Password hashing (PBKDF2-HMAC-SHA256) and signed JWT access tokens."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time

from app.core.config import get_settings
from app.core.errors import AuthError

_ITERATIONS = 240_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _ITERATIONS)
    return f"pbkdf2_sha256${_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iters_s, salt_hex, hash_hex = stored.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            int(iters_s),
        )
        return hmac.compare_digest(dk.hex(), hash_hex)
    except (ValueError, TypeError):
        return False


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    pad = "=" * ((4 - len(segment) % 4) % 4)
    return base64.urlsafe_b64decode(segment + pad)


def create_access_token(user_id: int, email: str, remember: bool = False) -> tuple[str, int]:
    s = get_settings()
    ttl = s.remember_ttl_days * 86400 if remember else s.token_ttl_hours * 3600
    now = int(time.time())
    payload = {"sub": str(user_id), "email": email, "iat": now, "exp": now + ttl}
    try:
        import jwt  # type: ignore

        token = jwt.encode(payload, s.jwt_secret, algorithm="HS256")
        return token, ttl
    except ImportError:
        header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
        body = _b64url(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
        sig = hmac.new(s.jwt_secret.encode("utf-8"), f"{header}.{body}".encode("ascii"), hashlib.sha256).digest()
        return f"{header}.{body}.{_b64url(sig)}", ttl


def decode_access_token(token: str) -> dict:
    s = get_settings()
    try:
        import jwt  # type: ignore

        return jwt.decode(token, s.jwt_secret, algorithms=["HS256"])
    except ImportError:
        try:
            parts = token.split(".")
            if len(parts) != 3:
                raise AuthError("Invalid authentication token.")
            header_b, body_b, sig_b = parts
            expected = _b64url(
                hmac.new(s.jwt_secret.encode("utf-8"), f"{header_b}.{body_b}".encode("ascii"), hashlib.sha256).digest()
            )
            if not hmac.compare_digest(expected, sig_b):
                raise AuthError("Invalid authentication token.")
            payload = json.loads(_b64url_decode(body_b).decode("utf-8"))
            if int(payload.get("exp", 0)) < int(time.time()):
                raise AuthError("Your session has expired. Please sign in again.")
            return payload
        except AuthError:
            raise
        except Exception:
            raise AuthError("Invalid authentication token.")
    except Exception as exc:
        msg = "Your session has expired. Please sign in again." if "Expired" in type(exc).__name__ else "Invalid authentication token."
        raise AuthError(msg)


def generate_reset_token() -> str:
    return secrets.token_urlsafe(24)


def hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
