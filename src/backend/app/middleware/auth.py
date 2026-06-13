import logging
from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.database import get_connection
from app.utils.exceptions import forbidden

security = HTTPBearer()
logger = logging.getLogger("uav.auth")


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> str:
    """Extract and validate bearer token. Returns user_id or raises 403."""
    token = credentials.credentials
    conn = get_connection()
    try:
        row = conn.execute("SELECT user_id FROM tokens WHERE token = ?", (token,)).fetchone()
    finally:
        conn.close()
    if not row:
        logger.warning("Authentication failed: invalid or expired bearer token")
        raise forbidden("auth", "Неправильний або прострочений токен")
    return row["user_id"]

