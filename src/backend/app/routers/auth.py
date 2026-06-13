from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials

from app.dto.auth import LoginDTO, RegisterDTO, RefreshTokenDTO, AuthResponseDTO
from app.middleware.auth import security, get_current_user
from app.services.auth_service import AuthService

router = APIRouter()
auth_service = AuthService()


@router.post("/login", response_model=AuthResponseDTO)
def login(body: LoginDTO):
    return auth_service.login(body.username, body.password)


@router.post("/register", response_model=AuthResponseDTO)
def register(body: RegisterDTO):
    return auth_service.register(body.username, body.password)


@router.post("/logout")
def logout(credentials: HTTPAuthorizationCredentials = Depends(security)):
    auth_service.logout(credentials.credentials)
    return {"ok": True}


@router.post("/refresh", response_model=AuthResponseDTO)
def refresh(body: RefreshTokenDTO):
    return auth_service.refresh(body.refreshToken)

