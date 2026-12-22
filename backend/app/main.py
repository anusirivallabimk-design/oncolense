from __future__ import annotations

import logging

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import admin, auth, biomarkers, dataset, explainability, health, metrics, prediction, preprocessing, reports, training
from app.core.config import get_settings
from app.core.errors import OncoLensError

log = logging.getLogger("oncolens")


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="OncoLens API", version=s.app_version,
                  description="Research-only breast cancer PAM50 subtype classification with SHAP explanations. Not a medical device.")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
    *list(s.cors_origins),
    "https://3c0qzpj9-5173.inc1.devtunnels.ms",
],
allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )
    api = APIRouter(prefix="/api")
    for r in (health, auth, admin, dataset, preprocessing, training, metrics, prediction, explainability, biomarkers, reports):
        api.include_router(r.router)
    app.include_router(api)

    @app.get("/", include_in_schema=False)
    def root():
        return {"name": "OncoLens API", "status": "ok", "version": s.app_version, "docs": "/docs", "health": "/api/health"}

    @app.exception_handler(OncoLensError)
    async def _domain(_: Request, e: OncoLensError):
        return JSONResponse(status_code=e.status_code, content={"detail": e.message, **({"info": e.details} if e.details else {})})

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, e: RequestValidationError):
        msgs = "; ".join(f"{'.'.join(str(x) for x in err['loc'][1:])}: {err['msg']}" for err in e.errors())
        return JSONResponse(status_code=422, content={"detail": f"Invalid request: {msgs}"})

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, e: Exception):
        log.exception("Unhandled error")            # full trace only in server logs
        return JSONResponse(status_code=500, content={"detail": "Internal server error."})

    return app

    app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        *list(s.cors_origins),
        "https://3c0qzpj9-5173.inc1.devtunnels.ms",
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app = create_app()
