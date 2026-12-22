from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.schemas import Health
from app.services import state
from app.services.data_loader import discover_files

router = APIRouter(tags=["health"])


@router.get("/health", response_model=Health)
def health():
    s = get_settings()
    f = discover_files(s)
    return {"status": "ok", "version": s.app_version, "data_files_found": bool(f.expression and f.clinical),
            "trained_models": state.store().trained_models()}
