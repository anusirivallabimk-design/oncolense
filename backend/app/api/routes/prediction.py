from fastapi import APIRouter, Depends, Query

from app.api.deps import get_optional_user
from app.schemas.schemas import PredictRequest, Prediction, TestSample
from app.services import auth_service
from app.services import prediction_service as ps

router = APIRouter(tags=["prediction"])


@router.post("/predict", response_model=Prediction)
@router.post("/prediction", response_model=Prediction)
def predict(r: PredictRequest, user: dict | None = Depends(get_optional_user)):
    res = ps.predict(r.model, r.sample_id, r.expression)
    auth_service.log_activity(
        "Ran subtype prediction",
        "predict",
        f"sample={res.get('sample_id')}, model={res.get('model')}, subtype={res.get('subtype')}, conf={res.get('confidence', 0):.2f}",
        user=user,
    )
    return res


@router.get("/predict/test-samples", response_model=list[TestSample])
def test_samples(model: str | None = Query(None, pattern="^(logistic_regression|svm|random_forest)$")):
    return ps.test_samples(model)


@router.get("/predict/unlabeled-samples", response_model=list[TestSample])
def unlabeled_samples(limit: int = Query(250, ge=1, le=500)):
    return ps.unlabeled_samples(limit)
