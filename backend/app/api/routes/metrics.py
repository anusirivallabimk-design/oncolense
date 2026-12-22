from fastapi import APIRouter

from app.core.errors import NotReadyError
from app.services import state

router = APIRouter(tags=["metrics"])


def _comparison() -> dict:
    c = state.store().json("comparison.json")
    if not c:
        raise NotReadyError("No trained models to compare yet. Train models first.")
    return c


@router.get("/models/compare")
@router.get("/models/comparison")
def compare():
    return _comparison()


@router.get("/models/best")
def best():
    c = _comparison()
    m = next(x for x in c["models"] if x["key"] == c["best_key"])
    return {"model": c["best_model"], "key": c["best_key"], "selection_basis": c["selection_basis"], "metrics": m}


@router.get("/models/metrics")
@router.get("/metrics")
def metrics():
    return _comparison()


@router.get("/results/summary")
def results_summary():
    st = state.store()
    pre, comp = st.json("preprocessing.json"), st.json("comparison.json")
    shap_done = [k for k in st.trained_models() if (st.root / "shap" / f"{k}_global.json").is_file()]
    reports = sorted(st.reports.glob("report_*.json"))
    stage = ("Dataset not preprocessed" if not pre else "Preprocessed; no models trained" if not comp
             else "Models trained" + ("; SHAP computed" if shap_done else "; SHAP pending"))
    return {"status": stage, "preprocessed": bool(pre), "trained_models": st.trained_models(), "shap_models": shap_done,
            "best_model": comp["best_model"] if comp else None, "n_reports": len(reports),
            "best_metrics": next((m for m in comp["models"] if m["key"] == comp["best_key"]), None) if comp else None,
            "class_counts": pre["class_counts"] if pre else None, "split": pre["split"] if pre else None}
