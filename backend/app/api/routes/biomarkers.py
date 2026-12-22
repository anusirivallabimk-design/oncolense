from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.services import biomarker_service as bs

router = APIRouter(prefix="/biomarkers", tags=["biomarkers"])
MODEL_PATTERN = "^(logistic_regression|svm|random_forest)$"


@router.get("")
def list_(model: str | None = Query(None, pattern=MODEL_PATTERN), top: int = Query(100, ge=1, le=200)):
    return bs.ranking(model, top)


@router.get("/info")
def info():
    return {"disclaimer": bs.DISCLAIMER, "ranking": "mean |SHAP| summed over classes on held-out test samples",
            "subtype": "subtype with the highest mean expression (training split)",
            "shap_subtype": "subtype whose probability the gene most increases for samples truly in that subtype",
            "statistics": "F/p/q are descriptive on the training split (selection-biased); test_p_value uses held-out samples only"}


@router.get("/export-csv")
def export(model: str | None = Query(None, pattern=MODEL_PATTERN), top: int = Query(100, ge=1, le=200)):
    return Response(bs.to_csv(bs.ranking(model, top)), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="oncolens_candidate_biomarkers.csv"'})
