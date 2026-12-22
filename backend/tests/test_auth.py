"""Tests for authentication service, JWT security helpers, and route handlers."""
from __future__ import annotations

import os
from pathlib import Path

import pytest


@pytest.fixture()
def auth_env(tmp_path: Path):
    os.environ["ONCOLENS_DATA_DIR"] = str(tmp_path / "data")
    os.environ["ONCOLENS_ARTIFACTS_DIR"] = str(tmp_path / "artifacts")
    os.environ["ONCOLENS_RESULTS_DIR"] = str(tmp_path / "results")
    from app.core.config import get_settings

    get_settings.cache_clear()
    return tmp_path


def test_demo_login_and_token_roundtrip(auth_env):
    from app.core.security import decode_access_token
    from app.services import auth_service

    data = auth_service.login("researcher@oncolens.ai", "OncoLens@2026")
    assert data["access_token"]
    assert data["user"]["email"] == "researcher@oncolens.ai"
    assert data["user"]["name"] == "Dr. Maya Patel"

    payload = decode_access_token(data["access_token"])
    user = auth_service.get_user_by_id(int(payload["sub"]))
    assert user["email"] == "researcher@oncolens.ai"


def test_register_duplicate_and_profile_update(auth_env):
    from app.core.errors import ConflictError
    from app.services import auth_service

    r = auth_service.register(
        name="Asha Nair",
        email="asha@lab.org",
        password="StrongPassword123",
        institution="Genomics Lab",
        role="Bioinformatician",
    )
    uid = r["user"]["id"]

    with pytest.raises(ConflictError):
        auth_service.register(name="Asha Nair", email="asha@lab.org", password="StrongPassword123")

    upd = auth_service.update_profile(uid, institution="BioAI Institute")
    assert upd["institution"] == "BioAI Institute"


def test_invalid_login_and_bad_token(auth_env):
    from app.core.errors import AuthError
    from app.core.security import decode_access_token
    from app.services import auth_service

    with pytest.raises(AuthError):
        auth_service.login("researcher@oncolens.ai", "wrong-password")

    with pytest.raises(AuthError):
        decode_access_token("not.a.valid.token")


def test_forgot_and_reset_password(auth_env):
    from app.core.errors import AuthError
    from app.services import auth_service

    auth_service.register(name="Ravi Kumar", email="ravi@lab.org", password="OldPassword1")
    fg = auth_service.request_password_reset("ravi@lab.org")
    tok = fg["reset_token"]
    assert tok

    rs = auth_service.reset_password(tok, "NewPassword2")
    assert "updated" in rs["message"].lower()

    with pytest.raises(AuthError):
        auth_service.login("ravi@lab.org", "OldPassword1")
    assert auth_service.login("ravi@lab.org", "NewPassword2")["user"]["email"] == "ravi@lab.org"
