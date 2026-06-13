"""Authentication service — interface and stub implementation."""

import logging
import uuid
from abc import ABC, abstractmethod

import bcrypt

from app.database import get_connection
from app.dto.auth import AuthResponseDTO
from app.utils.exceptions import bad_request, forbidden

logger = logging.getLogger("uav.auth")


class IAuthService(ABC):
    @abstractmethod
    def login(self, username: str, password: str) -> AuthResponseDTO: ...

    @abstractmethod
    def register(self, username: str, password: str) -> AuthResponseDTO: ...

    @abstractmethod
    def refresh(self, refresh_token: str) -> AuthResponseDTO: ...

    @abstractmethod
    def logout(self, token: str) -> None: ...


class AuthService(IAuthService):
    """Stub implementation that works with SQLite tokens table."""

    # ---- helpers ----

    @staticmethod
    def _generate_tokens(user_id: str) -> AuthResponseDTO:
        token = str(uuid.uuid4())
        refresh = str(uuid.uuid4())
        conn = get_connection()
        try:
            conn.execute(
                "INSERT INTO tokens (token, user_id, refresh_token) VALUES (?, ?, ?)",
                (token, user_id, refresh),
            )
            conn.commit()
        finally:
            conn.close()
        return AuthResponseDTO(token=token, refreshToken=refresh)

    # ---- public API ----

    def login(self, username: str, password: str) -> AuthResponseDTO:
        logger.info("Login attempt for user: %s", username)
        if not username or not password:
            logger.warning("Failed login attempt: username and password are required")
            raise bad_request("auth", "Логін та пароль обовʼязкові")

        conn = get_connection()
        try:
            row = conn.execute("SELECT id, password_hash FROM users WHERE username = ?", (username,)).fetchone()
        finally:
            conn.close()

        if not row or not bcrypt.checkpw(password.encode(), row["password_hash"].encode()):
            logger.warning("Failed login attempt for user: %s (invalid credentials)", username)
            raise forbidden("auth", "Неправильний логін або пароль")

        logger.info("User %s logged in successfully", username)
        return self._generate_tokens(row["id"])

    def register(self, username: str, password: str) -> AuthResponseDTO:
        logger.info("Registration attempt for user: %s", username)
        if not username or not password:
            logger.warning("Registration failed: username and password are required")
            raise bad_request("auth", "Логін та пароль обовʼязкові")

        user_id = str(uuid.uuid4())
        pw_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

        conn = get_connection()
        try:
            existing = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
            if existing:
                logger.warning("Registration failed: username %s already exists", username)
                raise bad_request("auth", "Логін уже зайнятий")
            conn.execute(
                "INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)",
                (user_id, username, pw_hash),
            )
            conn.commit()
        finally:
            conn.close()

        logger.info("User %s registered successfully (ID: %s)", username, user_id)
        return self._generate_tokens(user_id)

    def refresh(self, refresh_token: str) -> AuthResponseDTO:
        conn = get_connection()
        try:
            row = conn.execute("SELECT user_id, token FROM tokens WHERE refresh_token = ?", (refresh_token,)).fetchone()
            if not row:
                logger.warning("Failed token refresh: invalid refresh token")
                raise forbidden("auth", "Невалідний токен оновлення")
            # Delete old token pair
            conn.execute("DELETE FROM tokens WHERE refresh_token = ?", (refresh_token,))
            conn.commit()
        finally:
            conn.close()

        logger.info("Tokens refreshed successfully for user ID: %s", row["user_id"])
        return self._generate_tokens(row["user_id"])

    def logout(self, token: str) -> None:
        conn = get_connection()
        try:
            row = conn.execute("SELECT user_id FROM tokens WHERE token = ?", (token,)).fetchone()
            if row:
                logger.info("User %s logging out", row["user_id"])
            else:
                logger.info("Logout request received for unrecognized token")
            conn.execute("DELETE FROM tokens WHERE token = ?", (token,))
            conn.commit()
        finally:
            conn.close()

