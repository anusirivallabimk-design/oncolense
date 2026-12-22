"""Shared fixtures. Real TCGA-BRCA files in data/raw are used when present; otherwise those tests are skipped.
Hand-made mini tables appear ONLY in tests of error handling (they are never used for any model or result)."""
import os
import time
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
HAVE_DATA = any(BACKEND.joinpath("data/raw").glob("*HiSeqV2*")) and any(BACKEND.joinpath("data/raw").glob("*linicalMatrix*"))
needs_data = pytest.mark.skipif(not HAVE_DATA, reason="TCGA-BRCA files not found in backend/data/raw")


@pytest.fixture(scope="session")
def env(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("oncolens")
    os.environ["ONCOLENS_DATA_DIR"] = str(BACKEND / "data")
    os.environ["ONCOLENS_ARTIFACTS_DIR"] = str(tmp / "artifacts")
    os.environ["ONCOLENS_RESULTS_DIR"] = str(tmp / "results")
    from app.core.config import get_settings
    get_settings.cache_clear()
    from app.services import shap_service, state
    state.clear_caches()
    shap_service.KERNEL_MAX_SAMPLES, shap_service.KERNEL_NSAMPLES, shap_service.KERNEL_BG = 8, 80, 5   # keep KernelSHAP fast in tests
    return tmp


@pytest.fixture(scope="session")
def client(env):
    from fastapi.testclient import TestClient
    from app.main import create_app
    return TestClient(create_app())


@pytest.fixture(scope="session")
def trained(client):
    """Preprocess + train all three models (fixed params, small k) + SHAP, via the public API."""
    if not HAVE_DATA:
        pytest.skip("no data")
    r = client.post("/api/dataset/preprocess", json={"top_k_features": 100, "variance_threshold": 0.1})
    assert r.status_code == 200, r.text
    r = client.post("/api/models/train", json={"models": ["logistic_regression", "svm", "random_forest"], "tune": False,
                                               "cv_folds": 3, "params": {"rf_estimators": 40}})
    assert r.status_code == 200, r.text
    jid = r.json()["id"]
    t0 = time.time()
    while time.time() - t0 < 600:
        s = client.get(f"/api/models/train/status/{jid}").json()
        if s["state"] in ("done", "failed"):
            break
        time.sleep(2)
    assert s["state"] == "done", s
    return client
