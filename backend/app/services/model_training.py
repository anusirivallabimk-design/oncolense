"""Preprocessing run, stratified split, cross-validated (optionally tuned) training, model selection."""
from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone

import joblib
import numpy as np
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_validate, train_test_split

from app.core.config import get_settings
from app.core.errors import BadRequestError, JobBusyError, NotReadyError
from app.services import state
from app.services.feature_selection import (MODEL_KEYS, MODEL_LABELS, ExpressionFilter, build_pipeline,
                                            selected_feature_names)
from app.services.model_evaluation import evaluate

DEFAULT_PRE = {"variance_threshold": 0.1, "exclude_pam50": True, "top_k_features": 500,
               "include_normal_like": True, "min_detect_fraction": 0.05}
DEFAULT_PARAMS = {"lr_C": 1.0, "svm_kernel": "rbf", "rf_estimators": 200}
SCORING = {"f1_macro": "f1_macro", "balanced_accuracy": "balanced_accuracy", "accuracy": "accuracy"}


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# --------------------------------------------------------------------------- split / preprocessing
def make_split(cohort, test_size: float):
    rs = get_settings().random_state
    ids = np.array(cohort.X.index)
    tr, te = train_test_split(ids, test_size=test_size, stratify=cohort.y.values, random_state=rs)
    return cohort.X.loc[tr], cohort.X.loc[te], cohort.y.loc[tr], cohort.y.loc[te]


def get_pre_params() -> dict:
    saved = state.store().json("preprocessing.json")
    return {**DEFAULT_PRE, **(saved["params"] if saved else {})}


def run_preprocessing(params: dict, test_size: float = 0.2) -> dict:
    """Build the cohort and dry-run the training-fold-only filter/selection to report retained features.

    Selection statistics are computed on the training split only; the test split is never touched.
    """
    p = {**DEFAULT_PRE, **params}
    cohort = state.get_cohort(p)
    Xtr, Xte, ytr, yte = make_split(cohort, test_size)

    t0 = time.time()
    filt = ExpressionFilter(p["variance_threshold"], p["min_detect_fraction"]).fit(Xtr.to_numpy())
    names = np.array(Xtr.columns)[filt.get_support()]
    n_filtered = int(len(names))
    k = int(min(p["top_k_features"], n_filtered))
    sel = SelectKBest(f_classif, k=k).fit(Xtr[names].to_numpy(), ytr.values)
    top = list(names[sel.get_support()])
    p["top_k_features"] = k

    stages = list(cohort.stages) + [
        {"name": "Train/test split (stratified)", "samples": int(len(Xtr)), "genes": int(Xtr.shape[1]),
         "detail": f"{len(Xtr)} train / {len(Xte)} held-out test (test_size={test_size}); test set is never used for selection or tuning"},
        {"name": "Expression filter (train only)", "samples": int(len(Xtr)), "genes": n_filtered,
         "detail": f"kept genes with variance > {p['variance_threshold']} and detected (>0) in >= {p['min_detect_fraction']:.0%} of training samples"},
        {"name": "ANOVA F-test top-k (train only)", "samples": int(len(Xtr)), "genes": k,
         "detail": "SelectKBest(f_classif); re-fitted inside every cross-validation fold during training"},
    ]
    summary = {
        "params": p, "created_at": now(), "test_size": test_size, "dataset_fingerprint": state.get_raw().fingerprint,
        "before": {"samples": int(state.get_raw().expr.shape[0]), "genes": int(state.get_raw().expr.shape[1])},
        "after": {"samples": int(cohort.X.shape[0]), "genes": k},
        "stages": stages, "class_counts": cohort.report["class_counts"], "classes": cohort.classes,
        "missing_values_remaining": cohort.report["missing_values_remaining"],
        "pam50_excluded": cohort.report["pam50_removed"],
        "split": {"train": int(len(Xtr)), "test": int(len(Xte)),
                  "train_class_counts": ytr.value_counts().to_dict(), "test_class_counts": yte.value_counts().to_dict()},
        "dry_run_selected_genes_top": top[:50], "seconds": round(time.time() - t0, 1),
        "message": "Cohort built and filters fitted on the training split. Final per-model pipelines refit during training.",
    }
    st = state.store()
    st.save_json("preprocessing.json", summary)
    manifest = cohort.meta.assign(subtype=cohort.y, split=["test" if i in set(Xte.index) else "train" for i in cohort.X.index])
    manifest.to_csv(st.root / "cohort_manifest.csv")
    return summary


# --------------------------------------------------------------------------- training
@dataclass
class TrainConfig:
    models: list[str]
    test_size: float = 0.2
    tune: bool = True
    cv_folds: int = 5
    params: dict = field(default_factory=lambda: dict(DEFAULT_PARAMS))

    def signature(self, pre: dict) -> dict:
        return {"test_size": self.test_size, "tune": self.tune, "cv_folds": self.cv_folds, "pre": pre,
                "random_state": get_settings().random_state}


def _grid(key: str, cfg: TrainConfig) -> tuple[dict, dict]:
    p = cfg.params
    if key == "logistic_regression":
        return {"C": p["lr_C"]}, {"clf__C": sorted({0.01, 0.1, 1.0, float(p["lr_C"])})}
    if key == "svm":
        return {"kernel": p["svm_kernel"], "C": 1.0}, {"clf__C": [1.0, 10.0], "clf__gamma": ["scale", 0.0005]}
    return {"n_estimators": p["rf_estimators"]}, {"clf__max_depth": [None, 12], "clf__min_samples_leaf": [1, 3]}


def _clf_fixed(key: str, cfg: TrainConfig) -> dict:
    p = cfg.params
    return {"logistic_regression": {}, "svm": {"kernel": p["svm_kernel"]},
            "random_forest": {"n_estimators": int(p["rf_estimators"])}}[key]


def train_one(key: str, cfg: TrainConfig, log=print) -> dict:
    if key not in MODEL_KEYS:
        raise BadRequestError(f"Unknown model '{key}'.")
    st, rs = state.store(), get_settings().random_state
    pre = get_pre_params()
    cohort = state.get_cohort(pre)
    Xtr, Xte, ytr, yte = make_split(cohort, cfg.test_size)
    classes = cohort.classes
    min_class = int(ytr.value_counts().min())
    folds = max(2, min(cfg.cv_folds, min_class))
    if folds != cfg.cv_folds:
        log(f"cv_folds reduced to {folds} (smallest training class has {min_class} samples)")

    base, grid = _grid(key, cfg)
    fixed = {**base, **_clf_fixed(key, cfg)}
    # k cannot exceed what the filter leaves; reuse the preprocessing dry-run value
    top_k = int(pre["top_k_features"])
    pipe = build_pipeline(key, min_variance=pre["variance_threshold"], min_detect_frac=pre["min_detect_fraction"],
                          top_k=top_k, clf_params=fixed, random_state=rs)
    cv = StratifiedKFold(n_splits=folds, shuffle=True, random_state=rs)
    t0 = time.time()
    if cfg.tune:
        n_cand = int(np.prod([len(v) for v in grid.values()]))
        log(f"{MODEL_LABELS[key]}: grid search over {n_cand} configurations x {folds} folds (scored by macro-F1)")
        gs = GridSearchCV(pipe, grid, scoring=SCORING, refit="f1_macro", cv=cv, n_jobs=1)
        gs.fit(Xtr, ytr)
        best, i = gs.best_estimator_, gs.best_index_
        cvres = {m: (float(gs.cv_results_[f"mean_test_{m}"][i]), float(gs.cv_results_[f"std_test_{m}"][i])) for m in SCORING}
        best_params = {k.replace("clf__", ""): v for k, v in gs.best_params_.items()}
    else:
        log(f"{MODEL_LABELS[key]}: {folds}-fold cross-validation with fixed parameters")
        r = cross_validate(pipe, Xtr, ytr, scoring=SCORING, cv=cv, n_jobs=1)
        cvres = {m: (float(r[f"test_{m}"].mean()), float(r[f"test_{m}"].std())) for m in SCORING}
        best = pipe.fit(Xtr, ytr)
        best_params = fixed
    log(f"{MODEL_LABELS[key]}: CV macro-F1 {cvres['f1_macro'][0]:.3f} (+/- {cvres['f1_macro'][1]:.3f}); evaluating on held-out test set")

    metrics = evaluate(best, Xte, yte, classes)
    feats = selected_feature_names(best)
    seconds = round(time.time() - t0, 1)
    joblib.dump(best, st.model_path(key), compress=3)
    out = {
        "key": key, "model": MODEL_LABELS[key], "trained_at": now(), "train_seconds": seconds,
        "tuned": cfg.tune, "best_params": best_params, "cv_folds": folds,
        "cv_f1_macro": cvres["f1_macro"][0], "cv_f1_macro_std": cvres["f1_macro"][1],
        "cv_balanced_accuracy": cvres["balanced_accuracy"][0], "cv_balanced_accuracy_std": cvres["balanced_accuracy"][1],
        "cv_accuracy": cvres["accuracy"][0],
        "n_features_selected": len(feats), "n_train": int(len(Xtr)), "n_test": int(len(Xte)),
        "signature": cfg.signature(pre), "classes": classes, **metrics,
    }
    st.save_json(f"metrics/{key}.json", out)
    st.save_json(f"features_{key}.json", {"model": key, "n_selected": len(feats), "genes": feats})
    state.drop_model_cache()
    log(f"{MODEL_LABELS[key]}: test macro-F1 {metrics['f1']:.3f}, balanced acc {metrics['balanced_accuracy']:.3f}, {seconds}s")
    return out


def finalize(cfg_signature: dict | None = None) -> dict:
    """Compare trained models and choose the best by CV macro-F1 (tie-break: CV balanced accuracy)."""
    st = state.store()
    entries = []
    for k in MODEL_KEYS:
        m = st.json(f"metrics/{k}.json")
        if m and (cfg_signature is None or m["signature"] == cfg_signature):
            entries.append(m)
    if not entries:
        raise NotReadyError("No trained models found for the current configuration.")
    best = max(entries, key=lambda m: (round(m["cv_f1_macro"], 6), m["cv_balanced_accuracy"]))
    comp = {"created_at": now(), "best_model": best["model"], "best_key": best["key"], "labels": best["classes"],
            "selection_basis": "Highest mean cross-validated macro-F1 on the training split (tie-break: CV balanced accuracy). "
                               "Test-set metrics are reported for unbiased evaluation and were not used for selection.",
            "models": entries, "n_test": best["n_test"], "n_train": best["n_train"]}
    st.save_json("comparison.json", comp)
    st.save_json("best_model.json", {"key": best["key"], "model": best["model"], "selected_at": now()})
    return comp


# --------------------------------------------------------------------------- background job
@dataclass
class Job:
    id: str
    state: str = "queued"
    progress: int = 0
    logs: list[str] = field(default_factory=list)
    error: str | None = None


_jobs: dict[str, Job] = {}
_jobs_lock = threading.Lock()


def get_job(job_id: str) -> Job | None:
    return _jobs.get(job_id)


def _run(job: Job, cfg: TrainConfig, with_shap: bool) -> None:
    def log(msg: str) -> None:
        job.logs.append(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")

    try:
        job.state = "running"
        pre = get_pre_params()
        saved = state.store().json("preprocessing.json")
        if not saved or saved.get("test_size") != cfg.test_size:
            log("Running preprocessing on training split…")
            run_preprocessing(pre, cfg.test_size)
        n = len(cfg.models)
        for i, k in enumerate(cfg.models):
            train_one(k, cfg, log)
            job.progress = int(100 * (i + 1) / (n + (1 if with_shap else 0)) * 0.95)
        comp = finalize(cfg.signature(get_pre_params()))
        log(f"Best model by CV macro-F1: {comp['best_model']}")
        if with_shap:
            from app.services import shap_service
            for k in cfg.models:
                log(f"Computing SHAP values for {MODEL_LABELS[k]}…")
                shap_service.compute_shap(k, log=log)
        job.progress, job.state = 100, "done"
    except Exception as e:  # surfaced to the UI, no paths
        job.state, job.error = "failed", f"{type(e).__name__}: {e}"
        job.logs.append(f"ERROR: {job.error}")


def start_training(cfg: TrainConfig, with_shap: bool = True) -> Job:
    with _jobs_lock:
        if any(j.state in ("queued", "running") for j in _jobs.values()):
            raise JobBusyError("A training job is already running.")
        job = Job(id=uuid.uuid4().hex[:12])
        _jobs[job.id] = job
    threading.Thread(target=_run, args=(job, cfg, with_shap), daemon=True).start()
    return job
