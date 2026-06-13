from fastapi import HTTPException
from app.dto.error import ErrorDTO


class AppException(HTTPException):
    """Application-level exception that wraps ErrorDTO."""

    def __init__(self, status_code: int, error: ErrorDTO):
        super().__init__(status_code=status_code, detail=error.model_dump())
        self.error = error


def not_found(resource: str, message: str = "Not found") -> AppException:
    return AppException(404, ErrorDTO(errorCode="NOT_FOUND", resource=resource, message=message))


def bad_request(resource: str, message: str, details: str | None = None) -> AppException:
    return AppException(400, ErrorDTO(errorCode="BAD_REQUEST", resource=resource, message=message, details=details))


def forbidden(resource: str, message: str = "Access denied") -> AppException:
    return AppException(403, ErrorDTO(errorCode="FORBIDDEN", resource=resource, message=message))

