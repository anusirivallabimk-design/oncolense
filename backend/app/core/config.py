"""Central configuration. All values come from environment variables (see .env.example)."""
from __future__ import annotations

import os
import secrets
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _load_dotenv() -> None:
    """Minimal .env reader (no extra dependency). Real environment variables win."""
    env = BACKEND_DIR / ".env"
    if not env.is_file():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def _dir(env: str, default: str) -> Path:
    p = Path(os.getenv(env, default)).expanduser()
    p = p if p.is_absolute() else BACKEND_DIR / p
    p.mkdir(parents=True, exist_ok=True)
    return p


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    artifacts_dir: Path
    results_dir: Path
    cors_origins: tuple[str, ...]
    max_upload_mb: int
    random_state: int
    expression_file: str | None
    clinical_file: str | None
    jwt_secret: str
    token_ttl_hours: int = 24
    remember_ttl_days: int = 30
    label_column: str = "PAM50Call_RNAseq"
    app_version: str = "1.0.0"

    @property
    def raw_dir(self) -> Path:
        p = self.data_dir / "raw"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def auth_db_path(self) -> Path:
        return self.data_dir / "oncolens_users.db"


def _jwt_secret(data_dir: Path) -> str:
    env_secret = os.getenv("ONCOLENS_JWT_SECRET")
    if env_secret:
        return env_secret
    secret_file = data_dir / ".jwt_secret"
    if secret_file.is_file():
        val = secret_file.read_text(encoding="utf-8").strip()
        if len(val) >= 32:
            return val
    val = secrets.token_hex(32)
    try:
        secret_file.write_text(val, encoding="utf-8")
    except OSError:
        pass
    return val


@lru_cache
def get_settings() -> Settings:
    _load_dotenv()
    data_dir = _dir("ONCOLENS_DATA_DIR", "data")
    origins = os.getenv("ONCOLENS_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return Settings(
        data_dir=data_dir,
        artifacts_dir=_dir("ONCOLENS_ARTIFACTS_DIR", "artifacts"),
        results_dir=_dir("ONCOLENS_RESULTS_DIR", "results"),
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()),
        max_upload_mb=int(os.getenv("ONCOLENS_MAX_UPLOAD_MB", "400")),
        random_state=int(os.getenv("ONCOLENS_RANDOM_STATE", "42")),
        expression_file=os.getenv("ONCOLENS_EXPRESSION_FILE") or None,
        clinical_file=os.getenv("ONCOLENS_CLINICAL_FILE") or None,
        jwt_secret=_jwt_secret(data_dir),
        token_ttl_hours=int(os.getenv("ONCOLENS_TOKEN_TTL_HOURS", "24")),
        remember_ttl_days=int(os.getenv("ONCOLENS_REMEMBER_TTL_DAYS", "30")),
    )
