"""Artifact storage + in-memory caches for raw data and cohorts."""
from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path

import joblib

from app.core.config import Settings, get_settings
from app.core.errors import DatasetInvalidError, NotReadyError
from app.services.data_loader import DatasetFiles, discover_files, load_raw
from app.services.data_validation import validate_dataset
from app.services.preprocessing import Cohort, build_cohort
from app.utils.serialization import read_json, write_json


class ArtifactStore:
    def __init__(self, s: Settings):
        self.s = s
        self.root = s.artifacts_dir
        self.models = self._mk(self.root / "models")
        self.shap = self._mk(self.root / "shap")
        self.metrics = self._mk(self.root / "metrics")
        self.plots = self._mk(s.results_dir / "plots")
        self.reports = self._mk(s.results_dir / "reports")

    @staticmethod
    def _mk(p: Path) -> Path:
        p.mkdir(parents=True, exist_ok=True)
        return p

    def json(self, name: str, default=None):
        return read_json(self.root / name, default)

    def save_json(self, name: str, obj) -> None:
        write_json(self.root / name, obj)

    def model_path(self, key: str) -> Path:
        return self.models / f"{key}.joblib"

    def load_model(self, key: str):
        p = self.model_path(key)
        if not p.is_file():
            raise NotReadyError(f"Model '{key}' has not been trained yet. Run training first.")
        return joblib.load(p)

    def trained_models(self) -> list[str]:
        return [k for k in ("logistic_regression", "svm", "random_forest") if self.model_path(k).is_file()]


@dataclass
class RawData:
    expr: object
    clin: object
    info: dict
    validation: dict
    fingerprint: str


_lock = threading.RLock()
_raw: RawData | None = None
_cohorts: dict[tuple, Cohort] = {}
_models: dict[str, object] = {}


def store() -> ArtifactStore:
    return ArtifactStore(get_settings())


def clear_caches() -> None:
    global _raw
    with _lock:
        _raw = None
        _cohorts.clear()
        _models.clear()


def get_raw() -> RawData:
    global _raw
    s = get_settings()
    files = discover_files(s)
    fp = files.fingerprint()
    with _lock:
        if _raw is None or _raw.fingerprint != fp:
            _cohorts.clear()
            _models.clear()
            expr, clin, info = load_raw(files)
            _raw = RawData(expr, clin, info, validate_dataset(expr, clin, s.label_column), fp)
        return _raw


def get_cohort(params: dict) -> Cohort:
    raw = get_raw()
    if not raw.validation["ok"]:
        raise DatasetInvalidError("Dataset failed validation: " + " ".join(raw.validation["errors"]),
                                  details={"validation": raw.validation})
    key = (bool(params.get("include_normal_like", True)), bool(params.get("exclude_pam50", True)))
    with _lock:
        if key not in _cohorts:
            _cohorts[key] = build_cohort(raw.expr, raw.clin, label_col=get_settings().label_column,
                                         include_normal_like=key[0], exclude_pam50=key[1])
        return _cohorts[key]


def get_model(key: str):
    with _lock:
        if key not in _models:
            _models[key] = store().load_model(key)
        return _models[key]


def drop_model_cache() -> None:
    with _lock:
        _models.clear()
