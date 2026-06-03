"""Unit tests for auth_service — password hashing and token logic."""

from datetime import datetime, timedelta
from unittest.mock import patch

import pytest
from jose import jwt

from app.config import settings
from app.services.auth_service import (
    _create_token,
    _hash_password,
    _verify_password,
    verify_token,
)


class TestPasswordHashing:
    def test_hash_returns_bcrypt(self):
        """Hash starts with $2b$ (bcrypt format)."""
        hashed = _hash_password("mysecret")
        assert hashed.startswith("$2b$")

    def test_verify_correct(self):
        """Correct password → True."""
        hashed = _hash_password("correct-horse-battery")
        assert _verify_password("correct-horse-battery", hashed) is True

    def test_verify_wrong(self):
        """Wrong password → False."""
        hashed = _hash_password("correct-horse-battery")
        assert _verify_password("wrong-password", hashed) is False


class TestTokens:
    def test_create_returns_jwt(self):
        """Token is a 3-part dot-separated string (JWT format)."""
        token = _create_token("user-id-123")
        parts = token.split(".")
        assert len(parts) == 3

    def test_verify_valid(self):
        """Create → verify → returns user_id."""
        token = _create_token("user-id-456")
        result = verify_token(token)
        assert result == "user-id-456"

    def test_verify_expired(self):
        """Token with past expiry → returns None."""
        payload = {
            "sub": "user-id-789",
            "exp": datetime.utcnow() - timedelta(hours=1),
        }
        token = jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")
        assert verify_token(token) is None

    def test_verify_invalid(self):
        """Garbage string → returns None."""
        assert verify_token("not.a.valid.token") is None
        assert verify_token("") is None
        assert verify_token("garbage") is None
