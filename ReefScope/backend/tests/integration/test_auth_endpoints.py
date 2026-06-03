"""Integration tests for auth API endpoints."""

import io

import pytest
from PIL import Image


def _create_test_avatar(width=200, height=200, fmt="JPEG") -> bytes:
    """Create a minimal test image for avatar upload."""
    img = Image.new("RGB", (width, height), color=(128, 64, 192))
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


class TestRegister:
    async def test_register_success(self, client):
        resp = await client.post("/api/auth/register", json={
            "username": "newuser",
            "email": "new@example.com",
            "password": "secret123$",
            "security_question": "What is your pet name?",
            "security_answer": "buddy",
        })
        assert resp.status_code == 201
        data = resp.json()
        assert data["username"] == "newuser"
        assert data["email"] == "new@example.com"
        assert "id" in data

    async def test_register_duplicate_username(self, client, test_user):
        resp = await client.post("/api/auth/register", json={
            "username": test_user.username,
            "email": "other@example.com",
            "password": "secret123$",
            "security_question": "What is your pet name?",
            "security_answer": "buddy",
        })
        assert resp.status_code == 409

    async def test_register_duplicate_email(self, client, test_user):
        resp = await client.post("/api/auth/register", json={
            "username": "different_user",
            "email": test_user.email,
            "password": "secret123$",
            "security_question": "What is your pet name?",
            "security_answer": "buddy",
        })
        assert resp.status_code == 409

    async def test_register_validation(self, client):
        """Short password → 422."""
        resp = await client.post("/api/auth/register", json={
            "username": "shortpw",
            "email": "sp@example.com",
            "password": "12345",  # < 6 chars
            "security_question": "What is your pet name?",
            "security_answer": "buddy",
        })
        assert resp.status_code == 422


class TestLogin:
    async def test_login_success(self, client, test_user):
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "testpass123",
        })
        assert resp.status_code == 200
        data = resp.json()
        assert "token" in data
        assert data["user"]["username"] == "testuser"

    async def test_login_wrong_password(self, client, test_user):
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "wrongpass",
        })
        assert resp.status_code == 401

    async def test_login_nonexistent_user(self, client):
        resp = await client.post("/api/auth/login", json={
            "username": "nobody",
            "password": "anything",
        })
        assert resp.status_code == 401

class TestLoginRateLimiting:
    async def test_rate_limiting_blocks_after_3_failures(self, client, test_user):
        # 3 failed attempts
        for _ in range(3):
            resp = await client.post("/api/auth/login", json={
                "username": "testuser",
                "password": "wrongpass",
            })
            assert resp.status_code == 401
        
        # 4th attempt should be blocked
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "wrongpass",
        })
        assert resp.status_code == 429
        assert "Retry-After" in resp.headers

    async def test_successful_login_resets_counter(self, client, test_user):
        # 2 failed attempts
        for _ in range(2):
            resp = await client.post("/api/auth/login", json={
                "username": "testuser",
                "password": "wrongpass",
            })
            assert resp.status_code == 401
            
        # 1 successful attempt resets
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "testpass123",
        })
        assert resp.status_code == 200
        
        # Another 2 failed attempts should not block (since counter reset)
        for _ in range(2):
            resp = await client.post("/api/auth/login", json={
                "username": "testuser",
                "password": "wrongpass",
            })
            assert resp.status_code == 401
            
        # 3rd failure (since reset) should block? No, wait:
        # After reset, the counter is 0. We did 2 failed attempts, counter is 2.
        # Next attempt is 3rd failure, so it will be 401, then counter becomes 3.
        # 4th failure will be 429.
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "wrongpass",
        })
        assert resp.status_code == 401
        
        # Now it should be blocked
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "wrongpass",
        })
        assert resp.status_code == 429

    async def test_automatic_unblocking_after_15_minutes(self, client, test_user, test_db):
        from datetime import datetime, timedelta, timezone
        from sqlalchemy import update
        from app.db.models import User
        
        # 3 failed attempts
        for _ in range(3):
            await client.post("/api/auth/login", json={
                "username": "testuser",
                "password": "wrongpass",
            })
            
        # Verify it's blocked
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "wrongpass",
        })
        assert resp.status_code == 429
        
        # Manipulate database to simulate time passing (set lockout_until to 16 mins ago)
        now = datetime.now(timezone.utc)
        past_time = now - timedelta(minutes=16)
        await test_db.execute(
            update(User)
            .where(User.username == "testuser")
            .values(lockout_until=past_time)
        )
        await test_db.commit()
        
        # Next attempt should not be 429 (should be 401 because it's a wrong password)
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "wrongpass",
        })
        assert resp.status_code == 401


class TestMe:
    async def test_me_authenticated(self, client, auth_headers):
        resp = await client.get("/api/auth/me", headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["username"] == "testuser"

    async def test_me_no_token(self, client):
        resp = await client.get("/api/auth/me")
        assert resp.status_code in (401, 422)


class TestSecurityQuestion:
    async def test_security_question(self, client, test_user):
        resp = await client.get(
            "/api/auth/security-question",
            params={"username": "testuser"},
        )
        assert resp.status_code == 200
        assert resp.json()["security_question"] == "What is your pet name?"


class TestRecoverPassword:
    async def test_recover_password(self, client, test_user):
        resp = await client.post("/api/auth/recover", json={
            "username": "testuser",
            "security_answer": "fluffy",
            "new_password": "newpass123$",
        })
        assert resp.status_code == 200

        # Verify login with new password
        login = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "newpass123$",
        })
        assert login.status_code == 200


class TestProfile:
    async def test_update_profile(self, client, auth_headers):
        resp = await client.put("/api/auth/profile", json={
            "username": "updated_user",
        }, headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["username"] == "updated_user"


class TestChangePassword:
    async def test_change_password(self, client, auth_headers):
        resp = await client.post("/api/auth/change-password", json={
            "current_password": "testpass123",
            "new_password": "newpass456$",
        }, headers=auth_headers)
        assert resp.status_code == 200

    async def test_change_password_wrong_current(self, client, auth_headers):
        resp = await client.post("/api/auth/change-password", json={
            "current_password": "wrongcurrent",
            "new_password": "newpass456$",
        }, headers=auth_headers)
        assert resp.status_code == 400


class TestAvatarResponse:
    async def test_register_returns_null_avatar(self, client):
        """Register response includes avatar_base64 as null."""
        resp = await client.post("/api/auth/register", json={
            "username": "avatar_test_user",
            "email": "avatar@example.com",
            "password": "secret123$",
            "security_question": "What is your pet name?",
            "security_answer": "buddy",
        })
        assert resp.status_code == 201
        assert resp.json()["avatar_base64"] is None

    async def test_login_returns_avatar_field(self, client, test_user):
        """Login response user object contains avatar_base64."""
        resp = await client.post("/api/auth/login", json={
            "username": "testuser",
            "password": "testpass123",
        })
        assert resp.status_code == 200
        assert "avatar_base64" in resp.json()["user"]

    async def test_me_returns_avatar_field(self, client, auth_headers):
        """GET /me response contains avatar_base64."""
        resp = await client.get("/api/auth/me", headers=auth_headers)
        assert resp.status_code == 200
        assert "avatar_base64" in resp.json()


class TestAvatar:
    async def test_upload_avatar(self, client, auth_headers):
        """POST /auth/avatar uploads and resizes avatar, returns avatar_base64."""
        img_bytes = _create_test_avatar()
        resp = await client.post(
            "/api/auth/avatar",
            files=[("file", ("avatar.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["avatar_base64"] is not None
        assert len(data["avatar_base64"]) > 0

    async def test_upload_avatar_appears_in_me(self, client, auth_headers):
        """After uploading avatar, GET /me returns the avatar_base64."""
        img_bytes = _create_test_avatar()
        await client.post(
            "/api/auth/avatar",
            files=[("file", ("avatar.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        me_resp = await client.get("/api/auth/me", headers=auth_headers)
        assert me_resp.status_code == 200
        assert me_resp.json()["avatar_base64"] is not None

    async def test_upload_avatar_png(self, client, auth_headers):
        """PNG format is also accepted for avatar upload."""
        img_bytes = _create_test_avatar(fmt="PNG")
        resp = await client.post(
            "/api/auth/avatar",
            files=[("file", ("avatar.png", img_bytes, "image/png"))],
            headers=auth_headers,
        )
        assert resp.status_code == 200
        assert resp.json()["avatar_base64"] is not None

    async def test_upload_avatar_invalid_type(self, client, auth_headers):
        """Non-image content type is rejected with 400."""
        resp = await client.post(
            "/api/auth/avatar",
            files=[("file", ("doc.txt", b"not an image", "text/plain"))],
            headers=auth_headers,
        )
        assert resp.status_code == 400

    async def test_delete_avatar(self, client, auth_headers):
        """DELETE /auth/avatar removes avatar; subsequent GET /me shows null."""
        # Upload first
        img_bytes = _create_test_avatar()
        await client.post(
            "/api/auth/avatar",
            files=[("file", ("avatar.jpg", img_bytes, "image/jpeg"))],
            headers=auth_headers,
        )
        # Delete
        resp = await client.delete("/api/auth/avatar", headers=auth_headers)
        assert resp.status_code == 200
        assert resp.json()["avatar_base64"] is None

        # Verify via /me
        me_resp = await client.get("/api/auth/me", headers=auth_headers)
        assert me_resp.json()["avatar_base64"] is None


class TestDeleteAccount:
    async def test_delete_account(self, client, auth_headers):
        resp = await client.delete("/api/auth/account", headers=auth_headers)
        assert resp.status_code == 200

        # Verify user is gone
        me = await client.get("/api/auth/me", headers=auth_headers)
        assert me.status_code == 401
