from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import FileResponse

from app.api.deps import get_optional_user
from app.core.errors import BadRequestError, DataNotFoundError
from app.schemas.schemas import ExplainRequest, ShapAskRequest
from app.services import auth_service, lab_report_service
from app.services import prediction_service as ps
from app.services import shap_service as ss
from app.services import state

router = APIRouter(tags=["explainability"])
MODEL_PATTERN = "^(logistic_regression|svm|random_forest)$"


@router.get("/explain/global")
def global_(model: str | None = Query(None, pattern=MODEL_PATTERN), top: int = Query(20, ge=1, le=200)):
    return ss.global_importance(model, top)


@router.post("/explain")
@router.post("/explainability/shap")
def local(r: ExplainRequest, user: dict | None = Depends(get_optional_user)):
    key = ss.resolve_model(r.model)
    if r.expression is not None:
        row = ps._row_from_expression(state.get_model(key), r.expression)
    elif r.sample_id:
        raw = state.get_raw()
        if r.sample_id not in raw.expr.index:
            raise DataNotFoundError("Unknown sample ID.")
        row = raw.expr.loc[[r.sample_id], list(state.get_model(key).feature_names_in_)]
    else:
        raise BadRequestError("Provide sample_id or expression.")
    res = ss.explain_row(key, row, r.target_class, r.top_n)
    auth_service.log_activity(
        "Generated local SHAP explanation",
        "shap",
        f"sample={r.sample_id or 'custom'}, model={key}, predicted={res.get('predicted')}",
        user=user,
    )
    return res


@router.post("/explain/lab-report")
async def explain_lab_report(
    file: UploadFile | None = File(None),
    text: str = Form(""),
    model: str | None = Form(None),
    user: dict | None = Depends(get_optional_user),
):
    data = await file.read() if file is not None else None
    fname = file.filename if file is not None else None
    res = lab_report_service.analyze_lab_report(data, fname, text=text, model=model or None)
    auth_service.log_activity(
        "Analyzed lab report with SHAP",
        "shap",
        f"file={fname or 'text-only'}, matched_markers={len(res.get('findings', []))}",
        user=user,
    )
    return res


@router.post("/explain/ask")
def ask_shap(body: ShapAskRequest, user: dict | None = Depends(get_optional_user)):
    res = lab_report_service.ask_shap(
        question=body.question,
        sample_id=body.sample_id,
        model=body.model,
        lab_report_context=body.lab_report_context,
        local_shap_context=body.local_shap_context,
    )
    auth_service.log_activity(
        "Asked SHAP voice/text question",
        "shap",
        f"q={body.question[:100]}",
        user=user,
    )
    return res


@router.get("/explain/plot")
def plot(kind: str = Query("bar", pattern=r"^(bar|summary)$"), model: str | None = Query(None, pattern=MODEL_PATTERN),
         subtype: str | None = Query(None, pattern=r"^[A-Za-z0-9]{1,10}$"), theme: str = Query("dark", pattern="^(dark|light)$")):
    key = ss.resolve_model(model)
    name = "bar" if kind == "bar" else f"summary_{subtype}"
    if kind == "summary" and not subtype:
        raise BadRequestError("subtype is required for summary plots.")
    p = ss.plot_path(key, name, theme)
    if not p.is_file():
        raise DataNotFoundError("Plot not available; compute SHAP for this model first.")
    return FileResponse(p, media_type="image/png")
