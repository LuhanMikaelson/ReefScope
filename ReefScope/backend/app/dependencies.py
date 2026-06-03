from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import User
from app.services import auth_service

security = HTTPBearer()

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    Dependency to extract and verify the JWT Bearer token, returning the authenticated user.

    Args:
        credentials (HTTPAuthorizationCredentials): The parsed Bearer token from the Authorization header.
        db (AsyncSession): The database session dependency.

    Returns:
        User: The authenticated user instance.

    Raises:
        HTTPException: If the token is invalid, expired, or the user is not found.
    """
    token = credentials.credentials
    user_id = auth_service.verify_token(token)

    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    user = await auth_service.get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    return user


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False)),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """
    Dependency to optionally extract and verify the JWT Bearer token.
    Like get_current_user but returns None instead of raising an HTTP 401 exception.

    Args:
        credentials (Optional[HTTPAuthorizationCredentials]): The optional Bearer token.
        db (AsyncSession): The database session dependency.

    Returns:
        Optional[User]: The authenticated user instance if valid, otherwise None.
    """
    if not credentials:
        return None

    token = credentials.credentials
    user_id = auth_service.verify_token(token)
    if not user_id:
        return None

    return await auth_service.get_user_by_id(db, user_id)
