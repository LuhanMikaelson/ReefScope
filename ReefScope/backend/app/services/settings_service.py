import base64
import hashlib
import logging
from typing import Optional

from cryptography.fernet import Fernet, MultiFernet, InvalidToken
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.models import User
from app.services.auth_service import get_user_by_id

logger = logging.getLogger(__name__)

def _get_fernet() -> MultiFernet:
    """
    Derive a MultiFernet instance from the application's SECRET_KEY 
    and SECRET_KEY_PREVIOUS to support automatic key rotation.
    
    Returns:
        MultiFernet: An instance of MultiFernet initialized with primary and previous keys.
        
    Raises:
        ValueError: If `SECRET_KEY` is not configured.
    """
    if not settings.SECRET_KEY:
        raise ValueError("SECRET_KEY is not configured")
    
    fernet_instances = []
    
    # Hash the primary SECRET_KEY to ensure it's always exactly 32 bytes
    key_bytes = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    fernet_instances.append(Fernet(base64.urlsafe_b64encode(key_bytes)))
    
    # Include previous key if it exists
    if getattr(settings, "SECRET_KEY_PREVIOUS", None):
        prev_key_bytes = hashlib.sha256(settings.SECRET_KEY_PREVIOUS.encode("utf-8")).digest()
        fernet_instances.append(Fernet(base64.urlsafe_b64encode(prev_key_bytes)))
        
    return MultiFernet(fernet_instances)

def _get_primary_fernet() -> Fernet:
    """
    Get only the primary Fernet instance for rotation checks.
    
    Returns:
        Fernet: The primary Fernet instance initialized with the current SECRET_KEY.
    """
    key_bytes = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(key_bytes))

def encrypt_token(token: str) -> str:
    """
    Encrypts a string token using the configured Fernet keys.
    
    Args:
        token (str): The plaintext token to encrypt.
        
    Returns:
        str: The encrypted token as a URL-safe base64-encoded string.
    """
    f = _get_fernet()
    return f.encrypt(token.encode("utf-8")).decode("utf-8")

def decrypt_token(encrypted_token: str) -> str:
    """
    Decrypts an encrypted token string.
    
    Args:
        encrypted_token (str): The encrypted token string.
        
    Returns:
        str: The decrypted plaintext token.
        
    Raises:
        InvalidToken: If the token is invalid or cannot be decrypted.
    """
    f = _get_fernet()
    return f.decrypt(encrypted_token.encode("utf-8")).decode("utf-8")

async def set_hf_token(db: AsyncSession, user_id: str, token: str) -> User:
    """
    Encrypt and store the user's HuggingFace token in the database.
    
    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.
        token (str): The plaintext HuggingFace token to store.
        
    Returns:
        User: The updated user object.
        
    Raises:
        ValueError: If the user associated with `user_id` is not found.
    """
    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")
        
    user.hf_token_encrypted = encrypt_token(token)
    await db.commit()
    await db.refresh(user)
    logger.info("HF Token updated for user %s", user_id)
    return user

async def get_decrypted_hf_token(db: AsyncSession, user_id: str) -> Optional[str]:
    """
    Retrieve and decrypt the user's HuggingFace token. Automatically handles
    Fernet key rotation by re-encrypting the token with the primary key if it was
    encrypted using an older key.
    
    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.
        
    Returns:
        Optional[str]: The decrypted token, or None if not found or decryption fails.
    """
    user = await get_user_by_id(db, user_id)
    if not user or not user.hf_token_encrypted:
        return None
        
    try:
        decrypted_token = decrypt_token(user.hf_token_encrypted)
        
        # Check if the token was encrypted with an old key
        primary = _get_primary_fernet()
        try:
            primary.decrypt(user.hf_token_encrypted.encode("utf-8"))
        except InvalidToken:
            # Re-encrypt with the latest key
            try:
                user.hf_token_encrypted = encrypt_token(decrypted_token)
                await db.commit()
                logger.info("HF Token re-encrypted with latest key for user %s", user_id)
            except Exception as e:
                logger.error("Failed to save re-encrypted token for user %s: %s", user_id, e)
                await db.rollback()
            
        return decrypted_token
    except InvalidToken:
        logger.error("Invalid token encountered during decryption for user %s", user_id)
        return None
    except Exception as e:
        logger.error("Unexpected error decrypting HF token for user %s: %s", user_id, e)
        return None

async def delete_hf_token(db: AsyncSession, user_id: str) -> User:
    """
    Remove the user's HuggingFace token from the database.
    
    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.
        
    Returns:
        User: The updated user object with the token removed.
        
    Raises:
        ValueError: If the user associated with `user_id` is not found.
    """
    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")
        
    user.hf_token_encrypted = None
    await db.commit()
    await db.refresh(user)
    logger.info("HF Token removed for user %s", user_id)
    return user
