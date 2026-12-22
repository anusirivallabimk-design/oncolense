from __future__ import annotations

import numpy as np
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, confusion_matrix, f1_score,
                             precision_recall_fscore_support, roc_auc_score)


def evaluate(pipe, X_test, y_test, classes: list[str]) -> dict:
    y_pred = pipe.predict(X_test)
    proba = pipe.predict_proba(X_test)
    order = list(pipe.classes_)
    assert order == classes or set(order) == set(classes)
    pm, rm, f1m, _ = precision_recall_fscore_support(y_test, y_pred, labels=classes, average="macro", zero_division=0)
    pw, rw, f1w, _ = precision_recall_fscore_support(y_test, y_pred, labels=classes, average="weighted", zero_division=0)
    p, r, f, s = precision_recall_fscore_support(y_test, y_pred, labels=classes, zero_division=0)
    # ROC-AUC (one-vs-rest). Reorder probability columns to `classes`.
    y_arr = np.asarray(y_test)
    auc_macro, auc_cls = None, {c: None for c in classes}
    if all((y_arr == c).any() and (y_arr != c).any() for c in classes):
        # sklearn requires `labels` in the same (sorted) order as the probability columns (= pipe.classes_)
        auc_macro = float(roc_auc_score(y_arr, proba, multi_class="ovr", average="macro", labels=order))
        for c in classes:
            auc_cls[c] = float(roc_auc_score((y_arr == c).astype(int), proba[:, order.index(c)]))
    return {
        "n_test": int(len(y_arr)),
        "accuracy": float(accuracy_score(y_test, y_pred)),
        "balanced_accuracy": float(balanced_accuracy_score(y_test, y_pred)),
        "precision": float(pm), "recall": float(rm), "f1": float(f1m),            # macro averages
        "precision_weighted": float(pw), "recall_weighted": float(rw), "f1_weighted": float(f1w),
        "roc_auc_ovr_macro": auc_macro,
        "per_class": {c: {"precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]),
                          "support": int(s[i]), "roc_auc": auc_cls[c]} for i, c in enumerate(classes)},
        "confusion_matrix": confusion_matrix(y_test, y_pred, labels=classes).tolist(),
        "labels": classes,
    }
