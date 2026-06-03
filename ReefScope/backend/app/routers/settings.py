import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import User
from app.dependencies import get_current_user
from app.models.settings import HFTokenRequest, HFTokenResponse
from app.services import settings_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["settings"])

@router.post("/hf-token", response_model=HFTokenResponse)
async def set_hf_token(
    body: HFTokenRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> HFTokenResponse:
    """Set or update a user's HuggingFace token securely."""
    try:
        # Pass the plaintext token to the service for encryption and storage
        await settings_service.set_hf_token(db, current_user.id, body.token)
        logger.info(f"HuggingFace token successfully set for user: {current_user.id}")
        masked = f"hf_****{body.token[-4:]}"
        return HFTokenResponse(is_set=True, masked_token=masked)
    except ValueError as e:
        # A ValueError typically indicates a predictable business logic error (e.g., user not found)
        logger.warning(f"Failed to set HuggingFace token for user {current_user.id}: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/hf-token/reveal", response_model=HFTokenResponse)
async def reveal_hf_token(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> HFTokenResponse:
    """Return the full decrypted HuggingFace token for display purposes."""
    token = await settings_service.get_decrypted_hf_token(db, current_user.id)
    if not token:
        raise HTTPException(status_code=404, detail="No token set")
    return HFTokenResponse(is_set=True, token=token)

@router.get("/hf-token", response_model=HFTokenResponse)
async def get_hf_token(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> HFTokenResponse:
    """Retrieve the current user's HuggingFace token status with a masked token value."""
    token = await settings_service.get_decrypted_hf_token(db, current_user.id)
    if token:
        masked = f"hf_****{token[-4:]}"
        return HFTokenResponse(is_set=True, masked_token=masked)
    return HFTokenResponse(is_set=False)

@router.delete("/hf-token", response_model=HFTokenResponse)
async def delete_hf_token(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> HFTokenResponse:
    """Remove the stored HuggingFace token for the user."""
    try:
        await settings_service.delete_hf_token(db, current_user.id)
        logger.info(f"HuggingFace token successfully removed for user: {current_user.id}")
        return HFTokenResponse(is_set=False, token=None)
    except ValueError as e:
        logger.warning(f"Failed to delete HuggingFace token for user {current_user.id}: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))
