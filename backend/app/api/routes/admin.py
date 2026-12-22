from fastapi import APIRouter, Depends, Query

from app.api.deps import require_admin
from app.schemas.schemas import PermissionsUpdateRequest, ReportReviewRequest, UserPublic
from app.services import auth_service, report_service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/modules")
def modules(_: dict = Depends(require_admin)):
    return {"modules": auth_service.ALL_MODULES, "role_defaults": auth_service.DEFAULT_ROLE_MODULES}


@router.get("/users", response_model=list[UserPublic])
def users(_: dict = Depends(require_admin)):
    return auth_service.list_users()


@router.put("/users/{user_id}/permissions", response_model=UserPublic)
def update_permissions(user_id: int, body: PermissionsUpdateRequest, admin: dict = Depends(require_admin)):
    return auth_service.update_user_permissions(
        user_id=user_id,
        allowed_modules=body.allowed_modules,
        role=body.role,
        is_admin=body.is_admin,
        actor=admin,
    )


@router.get("/logs")
def logs(
    module: str = Query("all", max_length=60),
    q: str = Query("", max_length=120),
    limit: int = Query(150, ge=1, le=500),
    _: dict = Depends(require_admin),
):
    return {"items": auth_service.get_logs(module=module, q=q, limit=limit)}


@router.get("/reports")
def reports(_: dict = Depends(require_admin)):
    return {"items": report_service.list_reports()}


@router.put("/reports/{report_id}/review")
def review_report(report_id: str, body: ReportReviewRequest, admin: dict = Depends(require_admin)):
    # Confirm report file exists
    report_service.pdf_path(report_id)
    return auth_service.set_report_review(report_id, body.status, body.notes, reviewer=admin)
