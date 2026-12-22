from fastapi import APIRouter, Depends

from app.api.deps import get_optional_user
from app.core.errors import DataNotFoundError
from app.schemas.schemas import JobStarted, TrainRequest, TrainStatus
from app.services import auth_service
from app.services import model_training as mt

router = APIRouter(prefix="/models", tags=["training"])


@router.post("/train", response_model=JobStarted)
def train(req: TrainRequest, user: dict | None = Depends(get_optional_user)):
    p = req.params
    cfg = mt.TrainConfig(models=list(dict.fromkeys(req.models)), test_size=req.test_size, tune=req.tune, cv_folds=req.cv_folds,
                         params={"lr_C": p.lr_C, "svm_kernel": p.svm_kernel, "rf_estimators": p.rf_estimators})
    job = mt.start_training(cfg, with_shap=req.compute_shap)
    auth_service.log_activity(
        "Started model training",
        "training",
        f"models={','.join(cfg.models)}, job={job.id}",
        user=user,
    )
    return {"id": job.id}


@router.get("/train/status/{job_id}", response_model=TrainStatus)
def status(job_id: str):
    j = mt.get_job(job_id)
    if not j:
        raise DataNotFoundError("Unknown training job.")
    return {"id": j.id, "state": j.state, "progress": j.progress, "logs": j.logs[-200:], "error": j.error}
