"""Leakage-safe preprocessing + feature selection, expressed as scikit-learn Pipelines.

Every data-dependent step (imputation, expression filtering, ANOVA F-test top-k, scaling) is a pipeline
step, so during cross-validation and the final fit it only ever sees training data.
"""
from __future__ import annotations

import numpy as np
from sklearn.base import BaseEstimator
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.feature_selection._base import SelectorMixin
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.utils.validation import check_is_fitted, validate_data

MODEL_KEYS = ("logistic_regression", "svm", "random_forest")
MODEL_LABELS = {"logistic_regression": "Logistic Regression", "svm": "SVM", "random_forest": "Random Forest"}


class ExpressionFilter(SelectorMixin, BaseEstimator):
    """Unsupervised filter: drop near-constant genes and genes detected (value>0) in too few samples.

    Both statistics are learned on the training data only. Labels are not used.
    """

    def __init__(self, min_variance: float = 0.1, min_detect_frac: float = 0.05):
        self.min_variance = min_variance
        self.min_detect_frac = min_detect_frac

    def fit(self, X, y=None):
        X = validate_data(self, X, dtype=np.float32)
        self.variances_ = X.var(axis=0)
        self.detect_frac_ = (X > 0).mean(axis=0)
        self.support_mask_ = (self.variances_ > self.min_variance) & (self.detect_frac_ >= self.min_detect_frac)
        if not self.support_mask_.any():
            raise ValueError("ExpressionFilter removed every gene; lower the thresholds.")
        return self

    def _get_support_mask(self):
        check_is_fitted(self, "support_mask_")
        return self.support_mask_

    def __sklearn_tags__(self):
        tags = super().__sklearn_tags__()
        tags.input_tags.allow_nan = False
        return tags


def build_classifier(key: str, params: dict, random_state: int):
    if key == "logistic_regression":
        return LogisticRegression(C=params.get("C", 1.0), max_iter=3000, class_weight="balanced", random_state=random_state)
    if key == "svm":
        return SVC(kernel=params.get("kernel", "rbf"), C=params.get("C", 1.0), gamma=params.get("gamma", "scale"),
                   probability=True, class_weight="balanced", random_state=random_state)
    if key == "random_forest":
        return RandomForestClassifier(n_estimators=params.get("n_estimators", 200), max_depth=params.get("max_depth"),
                                      min_samples_leaf=params.get("min_samples_leaf", 1), max_features="sqrt",
                                      class_weight="balanced_subsample", n_jobs=1, random_state=random_state)
    raise ValueError(f"Unknown model '{key}'")


def build_pipeline(key: str, *, min_variance: float, min_detect_frac: float, top_k: int,
                   clf_params: dict, random_state: int) -> Pipeline:
    steps = [
        ("impute", SimpleImputer(strategy="median", keep_empty_features=True)),
        ("filter", ExpressionFilter(min_variance=min_variance, min_detect_frac=min_detect_frac)),
        ("select", SelectKBest(score_func=f_classif, k=top_k)),
    ]
    if key in ("logistic_regression", "svm"):      # distance/margin based models need standardised inputs
        steps.append(("scale", StandardScaler()))
    steps.append(("clf", build_classifier(key, clf_params, random_state)))
    return Pipeline(steps)


def selected_feature_names(pipe: Pipeline) -> list[str]:
    return list(pipe[:-1].get_feature_names_out())
