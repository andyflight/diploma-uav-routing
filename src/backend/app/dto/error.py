from typing import Optional
from pydantic import BaseModel


class ErrorDTO(BaseModel):
    errorCode: str
    resource: str
    message: str
    details: Optional[str] = None

