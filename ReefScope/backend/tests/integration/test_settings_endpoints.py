import pytest

class TestSettingsEndpoints:
    """Integration tests for the settings API endpoints."""

    async def test_set_hf_token_success(self, client, auth_headers):
        """Verify setting a valid HuggingFace token succeeds."""
        resp = await client.post(
            "/api/settings/hf-token",
            headers=auth_headers,
            json={"token": "hf_test_token_123"}
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_set"] is True
        assert data["masked_token"] == "hf_****_123"

    async def test_set_hf_token_unauthorized(self, client):
        """Verify unauthenticated users cannot set a token."""
        resp = await client.post(
            "/api/settings/hf-token",
            json={"token": "hf_test_token_123"}
        )
        assert resp.status_code in (401, 422)

    async def test_set_hf_token_invalid_payload(self, client, auth_headers):
        """Verify token validation (min_length=1) works correctly."""
        resp = await client.post(
            "/api/settings/hf-token",
            headers=auth_headers,
            json={"token": ""}
        )
        assert resp.status_code == 422

    async def test_get_hf_token_exists(self, client, auth_headers):
        """Verify retrieving an existing token."""
        # Setup: Set the token first
        await client.post(
            "/api/settings/hf-token",
            headers=auth_headers,
            json={"token": "hf_test_token_456"}
        )
        
        # Test: Retrieve it
        resp = await client.get(
            "/api/settings/hf-token",
            headers=auth_headers
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_set"] is True
        assert data["masked_token"] == "hf_****_456"

    async def test_delete_hf_token_success(self, client, auth_headers):
        """Verify deleting an existing token."""
        # Setup: Set the token
        await client.post(
            "/api/settings/hf-token",
            headers=auth_headers,
            json={"token": "hf_test_token_789"}
        )
        
        # Test: Delete it
        resp = await client.delete(
            "/api/settings/hf-token",
            headers=auth_headers
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_set"] is False
        assert data["token"] is None
        
        # Verification: Ensure it's actually deleted
        get_resp = await client.get(
            "/api/settings/hf-token",
            headers=auth_headers
        )
        assert get_resp.status_code == 200
        get_data = get_resp.json()
        assert get_data["is_set"] is False
        assert get_data["token"] is None

    async def test_get_hf_token_not_set(self, client, auth_headers):
        """Verify retrieving a token when none is set returns an empty state."""
        # Setup: Ensure it's deleted first
        await client.delete(
            "/api/settings/hf-token",
            headers=auth_headers
        )
        
        # Test: Retrieve
        resp = await client.get(
            "/api/settings/hf-token",
            headers=auth_headers
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_set"] is False
        assert data["token"] is None