from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse

from app.api.deps import get_optional_user
from app.schemas.schemas import Report
from app.services import report_service as rs
from app.services import visualization_service as vs

router = APIRouter(tags=["reports"])


@router.get("/reports", response_model=list[Report])
def list_all():
    return rs.list_reports()


@router.post("/reports/generate", response_model=Report)
def generate(user: dict | None = Depends(get_optional_user)):
    return rs.generate_report(user=user)


@router.get("/reports/latest", response_model=Report)
def latest():
    return rs.latest()


@router.get("/reports/download/{report_id}")
def download(report_id: str):
    return FileResponse(rs.pdf_path(report_id), media_type="application/pdf", filename=f"{report_id}.pdf")


@router.get("/visualizations/pca")
def pca():
    return vs.pca_points()


@router.get("/visualizations/heatmap")
def heatmap(model: str | None = Query(None, pattern="^(logistic_regression|svm|random_forest)$"), genes: int = Query(30, ge=5, le=60)):
    return vs.heatmap(model, genes)
