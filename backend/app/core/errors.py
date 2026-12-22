"""Domain errors mapped to HTTP responses (messages never contain filesystem paths)."""


class OncoLensError(Exception):
    status_code = 400

    def __init__(self, message: str, *, details: dict | None = None):
        super().__init__(message)
        self.message = message
        self.details = details or {}


class DataNotFoundError(OncoLensError):
    status_code = 404


class DatasetInvalidError(OncoLensError):
    status_code = 422


class NotReadyError(OncoLensError):
    """A prerequisite step (preprocessing / training / SHAP) has not been run yet."""
    status_code = 409


class JobBusyError(OncoLensError):
    status_code = 409


class BadRequestError(OncoLensError):
    status_code = 400


class AuthError(OncoLensError):
    status_code = 401


class ForbiddenError(OncoLensError):
    status_code = 403


class ConflictError(OncoLensError):
    status_code = 409
