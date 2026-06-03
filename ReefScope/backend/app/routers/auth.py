import base64
import logging

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.models import User
from app.dependencies import get_current_user
from app.models.auth import (
    LoginRequest,
    LoginResponse,
    PasswordChangeRequest,
    ProfileUpdateRequest,
    RecoverRequest,
    RegisterRequest,
    SecurityQuestionResponse,
    UserResponse,
)
from app.services import auth_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["auth"])


def _user_response(user: User) -> UserResponse:
    """Build UserResponse with avatar_base64 if present."""
    resp = UserResponse.model_validate(user)
    if user.avatar:
        resp.avatar_base64 = base64.b64encode(user.avatar).decode("utf-8")
    return resp


@router.post("/register", response_model=UserResponse, status_code=201)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """Register a new user account."""
    try:
        user = await auth_service.register(
            db=db,
            username=body.username,
            email=body.email,
            password=body.password,
            security_question=body.security_question,
            security_answer=body.security_answer,
        )
        return _user_response(user)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))


@router.post("/login", response_model=LoginResponse)
async def login(
    response: Response,
    body: LoginRequest,
    db: AsyncSession = Depends(get_db)
):
    """Authenticate user and return a token."""
    try:
        await auth_service.check_login_rate_limit(db, body.username)
    except ValueError as e:
        import re
        match = re.search(r'in (\d+) seconds', str(e))
        retry_after = match.group(1) if match else "900"
        
        response.headers["Retry-After"] = retry_after
        raise HTTPException(
            status_code=429,
            detail=str(e),
            headers={"Retry-After": retry_after}
        )

    try:
        token, user = await auth_service.login(
            db=db, username=body.username, password=body.password
        )
        await auth_service.record_login_attempt(db, body.username, successful=True)
        return LoginResponse(token=token, user=_user_response(user))
    except ValueError as e:
        await auth_service.record_login_attempt(db, body.username, successful=False)
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/logout")
async def logout(current_user: User = Depends(get_current_user)):
    """Log out the current user."""
    return {"message": "Logged out"}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Get current user profile."""
    return _user_response(current_user)


@router.get("/security-question", response_model=SecurityQuestionResponse)
async def get_security_question(
    username: str = Query(...), db: AsyncSession = Depends(get_db)
):
    """Retrieve the security question for a user."""
    question = await auth_service.get_security_question(db, username)
    if not question:
        raise HTTPException(status_code=404, detail="User not found")
    return SecurityQuestionResponse(security_question=question)


@router.post("/recover")
async def recover_password(
    body: RecoverRequest, db: AsyncSession = Depends(get_db)
):
    """Recover and reset user password."""
    try:
        await auth_service.recover_password(
            db=db,
            username=body.username,
            security_answer=body.security_answer,
            new_password=body.new_password,
        )
        return {"message": "Password updated successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/profile", response_model=UserResponse)
async def update_profile(
    body: ProfileUpdateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update user profile fields."""
    try:
        user = await auth_service.update_profile(
            db,
            current_user.id,
            username=body.username,
            email=body.email,
            full_name=body.full_name,
            professional_title=body.professional_title,
            country=body.country,
            language=body.language,
        )
        return _user_response(user)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))


@router.post("/avatar", response_model=UserResponse)
async def upload_avatar(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload or replace user avatar."""
    try:
        contents = await file.read()
        user = await auth_service.upload_avatar(
            db, current_user.id, contents, file.content_type or ""
        )
        return _user_response(user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/avatar", response_model=UserResponse)
async def delete_avatar(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove user avatar."""
    user = await auth_service.delete_avatar(db, current_user.id)
    return _user_response(user)


@router.post("/change-password")
async def change_password(
    body: PasswordChangeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Change password (requires current password verification)."""
    try:
        await auth_service.change_password(
            db,
            current_user.id,
            current_password=body.current_password,
            new_password=body.new_password,
        )
        return {"message": "Password changed successfully"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/account")
async def delete_account(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete user account and all associated data."""
    await auth_service.delete_account(db, current_user.id)
    return {"message": "Account deleted"}
