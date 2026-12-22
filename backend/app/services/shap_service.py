"""SHAP explanations with the explainer that is correct for each model type.

- Random Forest      -> shap.TreeExplainer (exact, probability output)
- Logistic Regression-> shap.LinearExplainer (exact for linear models, log-odds output, standardised inputs)
- SVM (RBF)          -> shap.KernelExplainer (model-agnostic *approximation*; slow, so a subset of samples,
                        a k-means background and a capped number of coalition samples are used)
SHAP is computed on the model's *selected* features only (post filter + F-test), on held-out test samples.
"""
from __future__ import annotations

import threading

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import shap  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.core.errors import BadRequestError, NotReadyError  # noqa: E402
from app.services import state  # noqa: E402
from app.services.feature_selection import MODEL_KEYS, MODEL_LABELS  # noqa: E402
from app.services.model_training import get_pre_params, make_split  # noqa: E402

KERNEL_MAX_SAMPLES, KERNEL_NSAMPLES, KERNEL_BG, BG_SIZE, TOP_GENES = 40, 600, 15, 100, 200
UNITS = {"random_forest": "change in predicted class probability", "logistic_regression": "change in log-odds (standardised features)",
         "svm": "change in predicted class probability (KernelSHAP approximation)"}
CLASS_COLORS = {"LumA": "#8B5CF6", "LumB": "#22D3EE", "Basal": "#F59E0B", "HER2": "#EC4899", "Normal": "#22C55E"}
THEMES = {"dark": {"fg": "#CBD5E1", "grid": "#475569"}, "light": {"fg": "#1E293B", "grid": "#CBD5E1"}}
_explainers: dict[str, tuple] = {}
_lock = threading.RLock()


def _to3d(sv, n_classes: int) -> np.ndarray:
    if isinstance(sv, list):
        sv = np.stack(sv, axis=-1)
    sv = np.asarray(sv)
    if sv.ndim != 3 or sv.shape[-1] != n_classes:
        raise ValueError(f"Unexpected SHAP output shape {sv.shape}")
    return sv


def _build_explainer(key: str, pipe, bg_input: np.ndarray):
    clf = pipe[-1]
    if key == "random_forest":
        return shap.TreeExplainer(clf)
    if key == "logistic_regression":
        return shap.LinearExplainer(clf, bg_input)
    return shap.KernelExplainer(clf.predict_proba, shap.kmeans(bg_input, KERNEL_BG))


def _shap_values(key: str, explainer, X: np.ndarray, n_classes: int) -> np.ndarray:
    if key == "svm":
        return _to3d(explainer.shap_values(X, nsamples=KERNEL_NSAMPLES, silent=True), n_classes)
    return _to3d(explainer.shap_values(X), n_classes)


def _expected(explainer, n_classes: int) -> np.ndarray:
    return np.atleast_1d(np.asarray(explainer.expected_value, dtype=float)).reshape(-1)[:n_classes]


def _test_size(key: str) -> float:
    m = state.store().json(f"metrics/{key}.json")
    if not m:
        raise NotReadyError(f"Model '{key}' has not been trained yet.")
    return m["signature"]["test_size"]


def compute_shap(key: str, log=print) -> dict:
    if key not in MODEL_KEYS:
        raise BadRequestError(f"Unknown model '{key}'.")
    st, rs = state.store(), get_settings().random_state
    pipe = state.get_model(key)
    cohort = state.get_cohort(get_pre_params())
    Xtr, Xte, ytr, yte = make_split(cohort, _test_size(key))
    classes = list(pipe.classes_)

    rng = np.random.RandomState(rs)
    bg_idx = rng.choice(len(Xtr), size=min(BG_SIZE, len(Xtr)), replace=False)
    bg_input = pipe[:-1].transform(Xtr.iloc[bg_idx])
    if key == "svm" and len(Xte) > KERNEL_MAX_SAMPLES:
        sel = np.sort(rng.choice(len(Xte), KERNEL_MAX_SAMPLES, replace=False))
        Xte = Xte.iloc[sel]
    names = list(pipe[:-1].get_feature_names_out())
    x_input = pipe[:-1].transform(Xte)
    x_raw = pipe[:3].transform(Xte)           # selected genes on original log2 scale (for colouring / display)

    explainer = _build_explainer(key, pipe, bg_input)
    sv = _shap_values(key, explainer, x_input, len(classes))
    exp = _expected(explainer, len(classes))
    with _lock:
        _explainers[key] = (explainer, exp)

    np.savez_compressed(st.shap / f"{key}.npz", sv=sv.astype(np.float32), x_raw=x_raw.astype(np.float32),
                        bg=bg_input.astype(np.float32), ids=np.array(Xte.index.astype(str).tolist(), dtype=str), names=np.array(names, dtype=str),
                        classes=np.array(classes), expected=exp)
    mean_abs = np.abs(sv).mean(axis=0)                      # (features, classes)
    importance = mean_abs.sum(axis=1)                       # multi-class convention used by shap.summary_plot(bar)
    order = np.argsort(-importance)[:TOP_GENES]
    glob = {
        "model": MODEL_LABELS[key], "key": key, "n_samples_explained": int(len(Xte)), "n_features": len(names),
        "classes": classes, "units": UNITS[key], "approximate": key == "svm",
        "explainer": {"random_forest": "TreeExplainer", "logistic_regression": "LinearExplainer", "svm": "KernelExplainer"}[key],
        "importance_definition": "sum over classes of mean(|SHAP|) over held-out test samples",
        "features": [{"gene": names[i], "importance": float(importance[i]),
                      "per_class": {c: float(mean_abs[i, j]) for j, c in enumerate(classes)}} for i in order],
    }
    st.save_json(f"shap/{key}_global.json", glob)
    _make_plots(key, sv, x_raw, names, classes)
    log(f"SHAP for {MODEL_LABELS[key]} done ({glob['explainer']}, {len(Xte)} samples, {len(names)} features)")
    return glob


# ------------------------------------------------------------------ plots
def plot_path(key: str, kind: str, theme: str):
    return state.store().plots / f"shap_{key}_{kind}_{theme}.png"


def _make_plots(key, sv, x_raw, names, classes):
    imp = np.abs(sv).mean(axis=0)
    for theme, col in THEMES.items():
        with plt.rc_context({"text.color": col["fg"], "axes.labelcolor": col["fg"], "xtick.color": col["fg"],
                             "ytick.color": col["fg"], "axes.edgecolor": col["grid"]}):
            # stacked multi-class bar plot
            top = np.argsort(-imp.sum(1))[:20][::-1]
            fig, ax = plt.subplots(figsize=(7, 6.2))
            left = np.zeros(len(top))
            for j, c in enumerate(classes):
                ax.barh([names[i] for i in top], imp[top, j], left=left, color=CLASS_COLORS.get(c, "#94A3B8"), label=c)
                left += imp[top, j]
            ax.set_xlabel("mean(|SHAP value|) summed over classes"); ax.legend(frameon=False, loc="lower right")
            ax.set_title(f"{MODEL_LABELS[key]}: global feature importance", color=col["fg"])
            for sp in ("top", "right"):
                ax.spines[sp].set_visible(False)
            fig.tight_layout(); fig.savefig(plot_path(key, "bar", theme), dpi=130, transparent=True); plt.close(fig)
            # per-class beeswarm summary plot
            for j, c in enumerate(classes):
                plt.figure(figsize=(7, 6.2))
                shap.summary_plot(sv[:, :, j], x_raw, feature_names=names, max_display=15, show=False, plot_size=None)
                plt.title(f"SHAP summary: {c}", color=col["fg"])
                plt.tight_layout(); plt.savefig(plot_path(key, f"summary_{c}", theme), dpi=130, transparent=True); plt.close("all")


# ------------------------------------------------------------------ queries
def resolve_model(key: str | None) -> str:
    if key:
        return key
    best = state.store().json("best_model.json")
    if not best:
        raise NotReadyError("No trained model yet. Train models first.")
    return best["key"]


def global_importance(key: str | None = None, top: int = 20) -> dict:
    key = resolve_model(key)
    g = state.store().json(f"shap/{key}_global.json")
    if not g:
        raise NotReadyError(f"SHAP values for '{key}' have not been computed yet (run training with SHAP, or `scripts/run_step.py shap {key}`).")
    return {**g, "features": g["features"][:top]}


def _get_explainer(key: str, pipe):
    with _lock:
        if key in _explainers:
            return _explainers[key]
        f = state.store().shap / f"{key}.npz"
        if not f.is_file():
            raise NotReadyError(f"SHAP has not been computed for '{key}' yet.")
        z = np.load(f, allow_pickle=False)
        ex = _build_explainer(key, pipe, z["bg"])
        _explainers[key] = (ex, np.asarray(z["expected"]))
        return _explainers[key]


def explain_row(key: str, x_row, target_class: str | None = None, top_n: int = 15) -> dict:
    """x_row: one-row DataFrame with the model's input gene columns."""
    pipe = state.get_model(key)
    classes = list(pipe.classes_)
    explainer, exp = _get_explainer(key, pipe)
    x_in = pipe[:-1].transform(x_row)
    x_raw = pipe[:3].transform(x_row)[0]
    names = list(pipe[:-1].get_feature_names_out())
    proba = pipe.predict_proba(x_row)[0]
    pred = str(pipe.predict(x_row)[0])
    cls = target_class or pred
    if cls not in classes:
        raise BadRequestError(f"Unknown class '{cls}'. Valid: {classes}")
    j = classes.index(cls)
    sv = _shap_values(key, explainer, x_in, len(classes))[0, :, j]
    order = np.argsort(-np.abs(sv))[:top_n]
    contribs = [{"gene": names[i], "value": float(sv[i]), "feature_value": float(x_raw[i])} for i in order]
    return {
        "model": MODEL_LABELS[key], "key": key, "class": cls, "predicted": pred,
        "probabilities": {c: float(proba[k]) for k, c in enumerate(classes)},
        "base_value": float(exp[j]), "units": UNITS[key], "approximate": key == "svm",
        "contributions": contribs,
        "positive_total": float(sv[sv > 0].sum()), "negative_total": float(sv[sv < 0].sum()),
        "n_features": len(names),
    }
