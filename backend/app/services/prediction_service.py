from __future__ import annotations

import numpy as np
import pandas as pd

from app.core.errors import BadRequestError, DataNotFoundError, NotReadyError
from app.services import shap_service, state
from app.services.feature_selection import MODEL_LABELS, selected_feature_names
from app.services.model_training import get_pre_params, make_split

MAX_CUSTOM_GENES = 30000


def _split_ids(key: str):
    m = state.store().json(f"metrics/{key}.json")
    if not m:
        raise NotReadyError(f"Model '{key}' has not been trained yet.")
    cohort = state.get_cohort(get_pre_params())
    Xtr, Xte, ytr, yte = make_split(cohort, m["signature"]["test_size"])
    return cohort, set(Xtr.index), yte


def test_samples(key: str | None = None) -> list[dict]:
    key = shap_service.resolve_model(key)
    _, _, yte = _split_ids(key)
    return [{"id": i, "actual": a} for i, a in yte.sort_index().items()]


def unlabeled_samples(limit: int = 250) -> list[dict]:
    """Primary tumor samples in the expression matrix that have NO PAM50 subtype label."""
    raw = state.get_raw()
    cohort = state.get_cohort(get_pre_params())
    labelled = set(cohort.y.index)
    ids = [str(i) for i in raw.expr.index if str(i) not in labelled]
    # Prefer primary tumour samples (sample barcode ending in -01) when available
    primary = [i for i in ids if i.endswith("-01")]
    chosen = primary if primary else ids
    return [{"id": i, "actual": None} for i in sorted(chosen)[: max(1, min(limit, 500))]]


def _row_from_expression(pipe, expression: dict) -> pd.DataFrame:
    if len(expression) > MAX_CUSTOM_GENES:
        raise BadRequestError("Too many genes supplied.")
    try:
        vals = {str(k): float(v) for k, v in expression.items()}
    except (TypeError, ValueError):
        raise BadRequestError("All expression values must be numbers (log2 RSEM scale).")
    if not all(np.isfinite(list(vals.values()))):
        raise BadRequestError("Expression values must be finite numbers.")
    needed = selected_feature_names(pipe)
    missing = [g for g in needed if g not in vals]
    if missing:
        raise BadRequestError(f"{len(missing)} of the {len(needed)} genes required by this model are missing, e.g. {missing[:5]}. "
                              "Provide the full selected-gene set on the same log2(RSEM+1) scale.")
    cols = list(pipe.feature_names_in_)
    return pd.DataFrame([[vals.get(c, np.nan) for c in cols]], columns=cols, dtype=np.float32, index=["custom_sample"])


def _explanation_text(pred: str, conf: float, ex: dict | None, model: str, in_train: bool | None) -> str:
    txt = f"{model} assigns this sample to {pred} with a predicted probability of {conf:.0%}."
    if ex:
        pos = [c for c in ex["contributions"] if c["value"] > 0][:3]
        neg = [c for c in ex["contributions"] if c["value"] < 0][:3]
        if pos:
            txt += " Genes pushing toward this subtype: " + ", ".join(f"{c['gene']} ({c['value']:+.3f})" for c in pos) + "."
        if neg:
            txt += " Genes pushing against it: " + ", ".join(f"{c['gene']} ({c['value']:+.3f})" for c in neg) + "."
        txt += f" Contribution units: {ex['units']}."
    if in_train:
        txt += " NOTE: this sample was part of the training data, so the result is not an independent test."
    return txt + " Research output only; not a diagnosis."


def predict(key: str | None, sample_id: str | None, expression: dict | None) -> dict:
    key = shap_service.resolve_model(key)
    pipe = state.get_model(key)
    classes = list(pipe.classes_)
    warnings: list[str] = []
    actual = in_train = None
    if expression is not None:
        row = _row_from_expression(pipe, expression)
        sid = "custom_sample"
    else:
        if not sample_id:
            raise BadRequestError("Provide sample_id or expression.")
        raw = state.get_raw()
        if sample_id not in raw.expr.index:
            raise DataNotFoundError("Unknown sample ID.")
        sid = sample_id
        row = raw.expr.loc[[sid], list(pipe.feature_names_in_)]
        cohort, train_ids, _ = _split_ids(key)
        if sid in cohort.y.index:
            actual = str(cohort.y.loc[sid])
            in_train = sid in train_ids
        else:
            warnings.append("This sample is not in the labelled analysis cohort (no PAM50 label or not a primary tumour).")
    proba = pipe.predict_proba(row)[0]
    pred = str(pipe.predict(row)[0])
    probs = {c: float(proba[i]) for i, c in enumerate(classes)}
    if pred != max(probs, key=probs.get):
        warnings.append("SVM label and the highest calibrated probability differ for this sample (Platt scaling); label is from the SVM decision function.")
    ex = None
    try:
        ex = shap_service.explain_row(key, row, top_n=10)
    except NotReadyError:
        warnings.append("SHAP not computed yet; gene-level explanation unavailable.")
    return {
        "sample_id": sid, "model": MODEL_LABELS[key], "model_key": key, "subtype": pred, "confidence": probs[pred],
        "probabilities": probs, "actual": actual, "in_training_set": in_train,
        "top_genes": [{"gene": c["gene"], "contribution": c["value"]} for c in (ex["contributions"][:8] if ex else [])],
        "explanation": _explanation_text(pred, probs[pred], ex, MODEL_LABELS[key], in_train),
        "warnings": warnings,
    }
