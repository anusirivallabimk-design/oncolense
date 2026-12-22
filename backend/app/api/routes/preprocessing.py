from fastapi import APIRouter, Depends

from app.api.deps import get_optional_user
from app.schemas.schemas import PreprocessParams
from app.services import auth_service
from app.services import model_training as mt
from app.services import state

router = APIRouter(tags=["preprocessing"])


@router.post("/dataset/preprocess")
@router.post("/preprocessing/run")
def run(p: PreprocessParams, user: dict | None = Depends(get_optional_user)):
    params = p.model_dump()
    test_size = params.pop("test_size")
    res = mt.run_preprocessing(params, test_size)
    auth_service.log_activity(
        "Ran genomic preprocessing",
        "preprocessing",
        f"top_k={params.get('top_k_features')}, var={params.get('variance_threshold')}",
        user=user,
    )
    return res


@router.get("/preprocessing/summary")
def summary():
    return state.store().json("preprocessing.json") or {}
