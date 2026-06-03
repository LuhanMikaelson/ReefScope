from __future__ import annotations

from pydantic import BaseModel, Field


class HFTokenRequest(BaseModel):
    """
    Schema for setting a HuggingFace API token.

    This model validates the incoming request payload when a user submits
    their HuggingFace API token to be stored securely.

    Attributes:
        token (str): The HuggingFace API token to store. Must be at least 
            1 character long.
    """
    token: str = Field(..., min_length=1)


class HFTokenResponse(BaseModel):
    """
    Schema for retrieving HuggingFace API token status and value.

    This model shapes the response returned when querying the current user's 
    HuggingFace token. It indicates whether a token is set and optionally 
    provides the decrypted token itself.

    Attributes:
        is_set (bool): Indicates whether a token is currently stored for the user.
        token (str | None): The decrypted HuggingFace token if `is_set` is True;
            otherwise, None.
    """
    is_set: bool
    token: str | None = None          # only populated by /hf-token/reveal
    masked_token: str | None = None   # populated by GET /hf-token
