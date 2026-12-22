from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ModelKey = Literal["logistic_regression", "svm", "random_forest"]


class Loose(BaseModel):
    model_config = ConfigDict(extra="allow")


# ------------------------------------------------------------------ requests
class PreprocessParams(BaseModel):
    variance_threshold: float = Field(0.1, ge=0, le=5, description="minimum variance (log2 scale) on training data")
    exclude_pam50: bool = Field(True, description="drop the 50 PAM50 classifier genes to avoid circular prediction")
    top_k_features: int = Field(500, ge=10, le=5000)
    include_normal_like: bool = True
    min_detect_fraction: float = Field(0.05, ge=0, le=0.5)
    test_size: float = Field(0.2, ge=0.1, le=0.5)


class TrainParams(BaseModel):
    lr_C: float = Field(1.0, gt=0, le=1000)
    svm_kernel: Literal["rbf", "linear", "poly"] = "rbf"
    rf_estimators: int = Field(200, ge=10, le=1000)


class TrainRequest(BaseModel):
    models: list[ModelKey] = Field(min_length=1)
    test_size: float = Field(0.2, ge=0.1, le=0.5)
    tune: bool = True
    cv_folds: int = Field(5, ge=2, le=10)
    compute_shap: bool = True
    params: TrainParams = TrainParams()


class _EmptyModelIsNone(BaseModel):
    """The UI sends model="" for 'Best model'; treat as unset."""

    @field_validator("model", mode="before", check_fields=False)
    @classmethod
    def _blank(cls, v):
        return None if v in ("", None) else v


class PredictRequest(_EmptyModelIsNone):
    sample_id: str | None = Field(None, max_length=64, pattern=r"^[A-Za-z0-9\-_.]+$")
    model: ModelKey | None = None
    expression: dict[str, float] | None = Field(None, description="gene symbol -> log2(RSEM+1); must include all genes selected by the model")


class ExplainRequest(_EmptyModelIsNone):
    sample_id: str | None = Field(None, max_length=64, pattern=r"^[A-Za-z0-9\-_.]+$")
    model: ModelKey | None = None
    target_class: str | None = Field(None, max_length=20)
    expression: dict[str, float] | None = None
    top_n: int = Field(15, ge=1, le=50)


# ------------------------------------------------------------------ responses
class Health(Loose):
    status: str
    version: str
    data_files_found: bool
    trained_models: list[str]


class JobStarted(BaseModel):
    id: str


class TrainStatus(BaseModel):
    id: str
    state: Literal["queued", "running", "done", "failed"]
    progress: int
    logs: list[str]
    error: str | None = None


class Prediction(Loose):
    sample_id: str
    model: str
    subtype: str
    confidence: float
    probabilities: dict[str, float]
    actual: str | None = None
    explanation: str
    top_genes: list[dict] = []


class TestSample(BaseModel):
    id: str
    actual: str | None = None


class Report(BaseModel):
    id: str
    created_at: str
    summary: str | None = None
    url: str | None = None
    review_status: str = "pending"
    review_notes: str = ""
    reviewer_name: str | None = None
    reviewed_at: str | None = None


# ------------------------------------------------------------------ auth & admin
class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=6, max_length=128)
    institution: str | None = Field(default="OncoLens Research Lab", max_length=120)
    role: str | None = Field(default="Researcher", max_length=60)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    institution: str | None = Field(default=None, max_length=120)
    role: str | None = Field(default=None, max_length=60)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=8, max_length=200)
    new_password: str = Field(min_length=6, max_length=128)


class UserPublic(BaseModel):
    id: int
    name: str
    email: str
    institution: str
    role: str
    is_admin: bool = False
    allowed_modules: list[str] = []
    created_at: str
    last_login: str | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserPublic


class PermissionsUpdateRequest(BaseModel):
    allowed_modules: list[str] | None = None
    role: str | None = None
    is_admin: bool | None = None


class ReportReviewRequest(BaseModel):
    status: Literal["pending", "approved", "needs_revision"]
    notes: str = Field(default="", max_length=1000)


class LogEventRequest(BaseModel):
    action: str = Field(min_length=1, max_length=120)
    module: str = Field(min_length=1, max_length=60)
    details: str = Field(default="", max_length=500)
    status: str = Field(default="ok", max_length=20)


class ShapAskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=600)
    sample_id: str | None = Field(default=None, max_length=64)
    model: ModelKey | None = None
    lab_report_context: str | None = Field(default=None, max_length=4000)
    local_shap_context: dict | None = None
