"""CLI for running pipeline steps one at a time (useful on slow machines).

  python scripts/run_step.py preprocess
  python scripts/run_step.py train svm
  python scripts/run_step.py finalize
  python scripts/run_step.py shap random_forest
  python scripts/run_step.py report
"""
import argparse, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services import model_training as mt  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("step", choices=["preprocess", "train", "finalize", "shap", "report"])
ap.add_argument("model", nargs="?")
ap.add_argument("--test-size", type=float, default=0.2)
ap.add_argument("--no-tune", action="store_true")
a = ap.parse_args()
cfg = mt.TrainConfig(models=[a.model] if a.model else [], test_size=a.test_size, tune=not a.no_tune)
if a.step == "preprocess":
    r = mt.run_preprocessing(mt.get_pre_params(), a.test_size); print(json.dumps(r["stages"], indent=1)[:3000])
elif a.step == "train":
    mt.train_one(a.model, cfg)
elif a.step == "finalize":
    c = mt.finalize(cfg.signature(mt.get_pre_params())); print("best:", c["best_model"])
elif a.step == "shap":
    from app.services import shap_service; shap_service.compute_shap(a.model)
else:
    from app.services import report_service; print(report_service.generate_report()["id"])
