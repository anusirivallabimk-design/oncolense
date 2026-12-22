import joblib
import numpy as np
import pytest

from tests.conftest import needs_data

pytestmark = needs_data
KEYS = ["logistic_regression", "svm", "random_forest"]


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok" and r.json()["data_files_found"]


def test_models_unavailable_before_training_returns_409(env, client):
    # runs before the `trained` fixture is requested by later tests in this session
    from app.services import state
    if state.store().trained_models():
        pytest.skip("already trained in this session")
    assert client.get("/api/models/compare").status_code == 409
    assert client.post("/api/predict", json={"sample_id": "TCGA-A1-A0SK-01"}).status_code == 409


def test_dataset_overview_has_real_counts(client):
    d = client.get("/api/dataset/summary").json()
    assert d["total_samples"] == 1218 and d["total_genes"] == 20530 and d["analysis_samples"] == 844
    assert d["subtype_distribution"]["LumA"] == 421 and d["missing_values"] == 0


def test_dataset_preview_and_samples(client):
    p = client.get("/api/dataset/preview?n_samples=3&n_genes=4").json()
    assert len(p["values"]) == 3 and len(p["values"][0]) == 4
    s = client.get("/api/dataset/samples?subtype=Basal&limit=5").json()
    assert s["total"] == 141 and all(i["subtype"] == "Basal" for i in s["items"])
    assert client.get("/api/dataset/genes?q=ESR1").json()["genes"][0].startswith("ESR1")


def test_validate_endpoint(client):
    assert client.post("/api/dataset/validate").json()["ok"] is True


def test_upload_rejects_bad_type_and_content(client):
    assert client.post("/api/dataset/upload", files={"file": ("x.exe", b"abc")}).status_code == 400
    r = client.post("/api/dataset/upload", files={"file": ("x.tsv", b"a\tb\tc\n1\t2\t3\n")})
    assert r.status_code == 422 and "recognise" in r.json()["detail"]


def test_preprocessing_response(trained):
    r = trained.get("/api/preprocessing/summary").json()
    assert r["before"] == {"samples": 1218, "genes": 20530} and r["after"]["samples"] == 844 and r["after"]["genes"] == 100
    assert len(r["pam50_excluded"]) == 50 and r["split"]["train"] + r["split"]["test"] == 844
    assert any("train only" in s["name"] for s in r["stages"])


def test_comparison_contains_real_metrics_for_all_models(trained):
    c = trained.get("/api/models/compare").json()
    assert {m["key"] for m in c["models"]} == set(KEYS)
    for m in c["models"]:
        for k in ("accuracy", "precision", "recall", "f1", "balanced_accuracy", "f1_weighted", "cv_f1_macro", "roc_auc_ovr_macro"):
            assert 0 <= m[k] <= 1, (m["key"], k)
        cm = np.array(m["confusion_matrix"])
        assert cm.shape == (5, 5) and cm.sum() == m["n_test"] == 169
        assert set(m["per_class"]) == {"LumA", "LumB", "Basal", "HER2", "Normal"}
        assert m["accuracy"] > 0.6                                   # far above the 0.50 majority-class baseline? (LumA = 50%)
    # best model must be the argmax of CV macro-F1, not of test accuracy
    best = max(c["models"], key=lambda m: (round(m["cv_f1_macro"], 6), m["cv_balanced_accuracy"]))
    assert c["best_key"] == best["key"] == trained.get("/api/models/best").json()["key"]


def test_saved_model_reloads_and_matches_api_prediction(trained, env):
    from app.core.config import get_settings
    p = get_settings().artifacts_dir / "models" / "logistic_regression.joblib"
    pipe = joblib.load(p)
    from app.services import state
    sid = trained.get("/api/predict/test-samples?model=logistic_regression").json()[0]["id"]
    row = state.get_raw().expr.loc[[sid], list(pipe.feature_names_in_)]
    api = trained.post("/api/predict", json={"sample_id": sid, "model": "logistic_regression"}).json()
    assert api["subtype"] == pipe.predict(row)[0]
    assert abs(sum(api["probabilities"].values()) - 1) < 1e-6 and api["in_training_set"] is False


@pytest.mark.parametrize("key", KEYS)
def test_prediction_every_model(trained, key):
    s = trained.get(f"/api/predict/test-samples?model={key}").json()
    assert len(s) == 169
    r = trained.post("/api/predict", json={"sample_id": s[0]["id"], "model": key})
    assert r.status_code == 200
    j = r.json()
    assert j["model_key"] == key and j["subtype"] in j["probabilities"] and j["explanation"] and len(j["top_genes"]) > 0


def test_custom_expression_prediction(trained):
    from app.services import state
    key = "random_forest"
    pipe = state.get_model(key)
    from app.services.feature_selection import selected_feature_names
    sid = trained.get(f"/api/predict/test-samples?model={key}").json()[5]["id"]
    vals = state.get_raw().expr.loc[sid]
    expr = {g: float(vals[g]) for g in selected_feature_names(pipe)}
    a = trained.post("/api/predict", json={"expression": expr, "model": key}).json()
    b = trained.post("/api/predict", json={"sample_id": sid, "model": key}).json()
    assert a["subtype"] == b["subtype"] and a["sample_id"] == "custom_sample"


@pytest.mark.parametrize("key,explainer", [("random_forest", "TreeExplainer"), ("logistic_regression", "LinearExplainer"), ("svm", "KernelExplainer")])
def test_shap_global_uses_correct_explainer(trained, key, explainer):
    g = trained.get(f"/api/explain/global?model={key}&top=10").json()
    assert g["explainer"] == explainer and g["approximate"] == (key == "svm")
    imps = [f["importance"] for f in g["features"]]
    assert imps == sorted(imps, reverse=True) and imps[0] > 0 and len(g["features"]) == 10


def test_shap_additivity_logistic_regression(trained):
    """SHAP values + base value must reproduce the model's log-odds margin (local accuracy)."""
    from app.services import state
    key = "logistic_regression"
    pipe = state.get_model(key)
    sid = trained.get(f"/api/predict/test-samples?model={key}").json()[2]["id"]
    ex = trained.post("/api/explain", json={"sample_id": sid, "model": key, "top_n": 50}).json()   # all 100 features not returned; use full check below
    row = state.get_raw().expr.loc[[sid], list(pipe.feature_names_in_)]
    from app.services import shap_service as ss
    explainer, exp = ss._get_explainer(key, pipe)
    x = pipe[:-1].transform(row)
    sv = ss._shap_values(key, explainer, x, 5)[0]                        # (features, classes)
    margin = pipe[-1].decision_function(x)[0]
    assert np.allclose(sv.sum(0) + exp, margin, atol=1e-4)
    assert ex["positive_total"] >= 0 >= ex["negative_total"] and ex["units"].startswith("change in log-odds")


def test_shap_local_structure_and_unknown_class(trained):
    sid = trained.get("/api/predict/test-samples").json()[0]["id"]
    j = trained.post("/api/explain", json={"sample_id": sid, "top_n": 8}).json()
    assert len(j["contributions"]) == 8 and {"gene", "value", "feature_value"} <= set(j["contributions"][0])
    assert trained.post("/api/explain", json={"sample_id": sid, "target_class": "Nope"}).status_code == 400


def test_shap_plots_served(trained):
    for url in ("/api/explain/plot?kind=bar", "/api/explain/plot?kind=summary&subtype=Basal&theme=light"):
        r = trained.get(url)
        assert r.status_code == 200 and r.content[:4] == b"\x89PNG"
    assert trained.get("/api/explain/plot?kind=summary").status_code == 400


def test_biomarker_ranking(trained):
    b = trained.get("/api/biomarkers?top=30").json()
    assert len(b) == 30 and [r["rank"] for r in b] == list(range(1, 31))
    assert [r["importance"] for r in b] == sorted([r["importance"] for r in b], reverse=True)
    r = b[0]
    for k in ("gene", "subtype", "shap_subtype", "importance", "f_statistic", "p_value", "q_value", "links", "direction"):
        assert k in r
    assert 0 <= r["q_value"] <= 1 and r["subtype"] in {"LumA", "LumB", "Basal", "HER2", "Normal"}
    from app.services.preprocessing import PAM50_GENES
    assert not {x["gene"] for x in b} & set(PAM50_GENES)             # excluded genes can never be "discovered"
    csv = trained.get("/api/biomarkers/export-csv?top=5")
    assert csv.status_code == 200 and csv.text.count("\n") >= 6
    assert "clinically" in trained.get("/api/biomarkers/info").json()["disclaimer"].lower()


def test_visualisations(trained):
    p = trained.get("/api/visualizations/pca").json()
    assert len(p["points"]) == 844 and len(p["explained_variance"]) == 2
    h = trained.get("/api/visualizations/heatmap?genes=10").json()
    assert len(h["genes"]) == 10 and len(h["z"]) == 10 and len(h["z"][0]) == len(h["samples"]) == 169


def test_results_summary_and_report(trained):
    s = trained.get("/api/results/summary").json()
    assert s["preprocessed"] and set(s["trained_models"]) == set(KEYS) and s["best_model"]
    r = trained.post("/api/reports/generate").json()
    assert r["url"].endswith(r["id"]) and "macro-F1" in r["summary"]
    pdf = trained.get(r["url"])
    assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF" and len(pdf.content) > 20000
    assert trained.get("/api/reports/latest").json()["id"] == r["id"]
    assert trained.get("/api/reports/download/not-a-report").status_code == 404


def test_training_validation_and_busy(trained):
    assert trained.post("/api/models/train", json={"models": []}).status_code == 422
    assert trained.post("/api/models/train", json={"models": ["xgboost"]}).status_code == 422
    assert trained.get("/api/models/train/status/doesnotexist").status_code == 404
    assert "/" not in str(trained.get("/api/dataset/summary").json()["files"])        # no filesystem paths leaked


def test_blank_model_means_best_model(trained):
    """Regression: the UI's 'Best model' option sends model="" and must not be rejected."""
    sid = trained.get("/api/predict/test-samples").json()[0]["id"]
    best = trained.get("/api/models/best").json()["key"]
    assert trained.post("/api/predict", json={"sample_id": sid, "model": ""}).json()["model_key"] == best
    assert trained.post("/api/explain", json={"sample_id": sid, "model": ""}).status_code == 200
