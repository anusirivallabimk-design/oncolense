from __future__ import annotations

import numpy as np
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

from app.services import shap_service, state
from app.services.model_training import get_pre_params, make_split


def pca_points(n_genes: int = 2000) -> dict:
    """Unsupervised PCA of the labelled cohort (descriptive only; labels are used for colouring, not fitting)."""
    pre = get_pre_params()
    cohort = state.get_cohort(pre)
    X = cohort.X
    top = X.var(axis=0).nlargest(min(n_genes, X.shape[1])).index
    Z = StandardScaler().fit_transform(X[top].to_numpy())
    p = PCA(n_components=2, random_state=0).fit(Z)
    pc = p.transform(Z)
    split = {}
    m = state.store().json("comparison.json")
    if m:
        _, Xte, _, _ = make_split(cohort, m["models"][0]["signature"]["test_size"])
        split = {i: "test" for i in Xte.index}
    return {"explained_variance": [float(v) for v in p.explained_variance_ratio_], "n_genes_used": int(len(top)),
            "points": [{"id": i, "pc1": float(a), "pc2": float(b), "subtype": cohort.y.loc[i], "split": split.get(i, "train" if m else None)}
                       for i, (a, b) in zip(X.index, pc)]}


def heatmap(key: str | None = None, n_genes: int = 30) -> dict:
    key = shap_service.resolve_model(key)
    g = shap_service.global_importance(key, top=n_genes)
    m = state.store().json(f"metrics/{key}.json")
    cohort = state.get_cohort(get_pre_params())
    _, Xte, _, yte = make_split(cohort, m["signature"]["test_size"])
    genes = [f["gene"] for f in g["features"]]
    order = sorted(Xte.index, key=lambda i: (cohort.classes.index(yte.loc[i]), i))
    M = Xte.loc[order, genes].to_numpy()
    Z = (M - M.mean(0)) / (M.std(0) + 1e-9)
    return {"model": g["model"], "genes": genes, "samples": [{"id": i, "subtype": yte.loc[i]} for i in order],
            "z": np.clip(Z.T, -3, 3).round(2).tolist(), "note": "Held-out test samples; per-gene z-scores clipped to [-3, 3]."}
