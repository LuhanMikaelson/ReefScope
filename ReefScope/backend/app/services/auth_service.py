import logging
import string
from datetime import datetime, timezone, timedelta
from typing import Optional

import bcrypt
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.models import User

logger = logging.getLogger(__name__)


def _validate_password_strength(password: str) -> None:
    """
    Validate that a password meets minimum security requirements.

    Args:
        password (str): The plaintext password to validate.

    Raises:
        ValueError: If the password is less than 8 characters long or
            does not contain at least one special character.
    """
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long")
    if not any(c in string.punctuation for c in password):
        raise ValueError("Password must contain at least one special character")


def _hash_password(password: str) -> str:
    """
    Securely hash a plaintext password using bcrypt.

    Args:
        password (str): The plaintext password to hash.

    Returns:
        str: The bcrypt hash of the password as a string.
    """
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _verify_password(password: str, hashed: str) -> bool:
    """
    Verify a plaintext password against a bcrypt hash.

    Args:
        password (str): The plaintext password to verify.
        hashed (str): The bcrypt hash to verify against.

    Returns:
        bool: True if the password matches the hash, False otherwise.
    """
    return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))


def _create_token(user_id: str) -> str:
    """
    Create a JSON Web Token (JWT) for user authentication.

    Args:
        user_id (str): The unique identifier of the user.

    Returns:
        str: The encoded JWT string containing the user's ID and expiration.
    """
    expire = datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRY_HOURS)
    payload = {"sub": user_id, "exp": expire}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")


def verify_token(token: str) -> Optional[str]:
    """
    Decode a JWT and return the user_id, or None if invalid.
    Falls back to SECRET_KEY_PREVIOUS during key rotation grace period.

    Args:
        token (str): The JWT string to decode and verify.

    Returns:
        Optional[str]: The user's ID if the token is valid, None otherwise.
    """
    keys_to_try = [settings.SECRET_KEY]
    if settings.SECRET_KEY_PREVIOUS:
        keys_to_try.append(settings.SECRET_KEY_PREVIOUS)

    for key in keys_to_try:
        try:
            payload = jwt.decode(token, key, algorithms=["HS256"])
            return payload.get("sub")
        except JWTError:
            continue
    return None


async def check_login_rate_limit(db: AsyncSession, username: str) -> None:
    """
    Check if the user has exceeded the maximum allowed failed login attempts.
    Max 3 failed attempts within a 15-minute window.

    Args:
        db (AsyncSession): The database session.
        username (str): The username of the user attempting to log in.

    Raises:
        ValueError: If the user has exceeded the login rate limit.
    """
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    if not user:
        return

    if user.lockout_until:
        now = datetime.now(timezone.utc)
        
        lockout = user.lockout_until
        if lockout.tzinfo is None:
            lockout = lockout.replace(tzinfo=timezone.utc)
            
        if lockout > now:
            delta = lockout - now
            raise ValueError(f"Too many failed login attempts. Please try again in {int(delta.total_seconds())} seconds.")
        else:
            # Lockout expired, reset counters
            user.failed_login_attempts = 0
            user.lockout_until = None
            await db.commit()
            logger.info("Lockout expired and counters reset for user: %s", username)


async def record_login_attempt(db: AsyncSession, username: str, successful: bool) -> None:
    """
    Record a login attempt directly on the User model. 
    If successful, clear past attempts to reset the counter.

    Args:
        db (AsyncSession): The database session.
        username (str): The username of the user attempting to log in.
        successful (bool): Whether the login attempt was successful.
    """
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    if not user:
        return

    now = datetime.now(timezone.utc)

    if successful:
        user.failed_login_attempts = 0
        user.last_failed_login = None
        user.lockout_until = None
    else:
        last_failed = user.last_failed_login
        if last_failed and last_failed.tzinfo is None:
            last_failed = last_failed.replace(tzinfo=timezone.utc)
            
        # If the last failure was more than 15 minutes ago, reset the counter to 1
        if last_failed and (now - last_failed) > timedelta(minutes=15):
            user.failed_login_attempts = 1
        else:
            user.failed_login_attempts += 1
            
        user.last_failed_login = now

        if user.failed_login_attempts >= 3:
            user.lockout_until = now + timedelta(minutes=15)
            logger.warning("User %s locked out until %s due to failed login attempts", username, user.lockout_until)
            
    await db.commit()


async def register(
    db: AsyncSession,
    username: str,
    email: str,
    password: str,
    security_question: str,
    security_answer: str,
) -> User:
    """
    Create a new user in the database.

    Args:
        db (AsyncSession): The database session.
        username (str): The desired username.
        email (str): The user's email address.
        password (str): The user's plaintext password.
        security_question (str): The selected security question.
        security_answer (str): The answer to the security question.

    Returns:
        User: The newly created User object.

    Raises:
        ValueError: If the password is too weak or if the username/email already exists.
    """
    _validate_password_strength(password)
    
    # Check uniqueness
    existing = await db.execute(
        select(User).where((User.username == username) | (User.email == email))
    )
    if existing.scalar_one_or_none():
        raise ValueError("Username or email already exists")

    user = User(
        username=username,
        email=email,
        password_hash=_hash_password(password),
        security_question=security_question,
        security_answer_hash=_hash_password(security_answer.lower().strip()),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    logger.info("User registered: %s", username)
    return user


async def login(
    db: AsyncSession, username: str, password: str
) -> tuple[str, User]:
    """
    Authenticate a user and generate a login token.

    Args:
        db (AsyncSession): The database session.
        username (str): The username of the user attempting to log in.
        password (str): The plaintext password provided by the user.

    Returns:
        tuple[str, User]: A tuple containing the JWT string and the authenticated User object.

    Raises:
        ValueError: If the username is invalid or the password does not match.
    """
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()

    if not user:
        raise ValueError("Invalid username")
    if not _verify_password(password, user.password_hash):
        raise ValueError("Invalid password")

    user.last_login = datetime.now(timezone.utc)
    await db.commit()

    token = _create_token(user.id)
    return token, user


async def get_user_by_id(db: AsyncSession, user_id: str) -> Optional[User]:
    """
    Retrieve a user from the database by their unique ID.

    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.

    Returns:
        Optional[User]: The User object if found, None otherwise.
    """
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def get_security_question(db: AsyncSession, username: str) -> Optional[str]:
    """
    Retrieve the security question for a specific user.

    Args:
        db (AsyncSession): The database session.
        username (str): The username of the user.

    Returns:
        Optional[str]: The user's security question if the user exists, None otherwise.
    """
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    return user.security_question if user else None


async def recover_password(
    db: AsyncSession,
    username: str,
    security_answer: str,
    new_password: str,
) -> bool:
    """
    Reset a user's password if the provided security answer matches.

    Args:
        db (AsyncSession): The database session.
        username (str): The username of the user recovering their password.
        security_answer (str): The provided answer to the user's security question.
        new_password (str): The new plaintext password.

    Returns:
        bool: True if the password was successfully reset.

    Raises:
        ValueError: If the user is not found, the security answer is incorrect, 
            or the new password is too weak.
    """
    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()

    if not user:
        raise ValueError("User not found")

    if not _verify_password(
        security_answer.lower().strip(), user.security_answer_hash
    ):
        raise ValueError("Incorrect security answer")

    _validate_password_strength(new_password)
    user.password_hash = _hash_password(new_password)
    await db.commit()
    logger.info("Password recovered for: %s", username)
    return True


async def update_profile(
    db: AsyncSession,
    user_id: str,
    username: str | None = None,
    email: str | None = None,
    full_name: str | None = None,
    professional_title: str | None = None,
    country: str | None = None,
    language: str | None = None,
) -> User:
    """
    Update a user's profile fields.

    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.
        username (str | None, optional): The new username. Defaults to None.
        email (str | None, optional): The new email address. Defaults to None.
        full_name (str | None, optional): The new full name. Defaults to None.
        professional_title (str | None, optional): The new professional title. Defaults to None.
        country (str | None, optional): The new country. Defaults to None.
        language (str | None, optional): The new language preference. Defaults to None.

    Returns:
        User: The updated User object.

    Raises:
        ValueError: If the user is not found, or if the new username/email is already taken.
    """
    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")

    if username and username != user.username:
        existing = await db.execute(
            select(User).where(User.username == username, User.id != user_id)
        )
        if existing.scalar_one_or_none():
            raise ValueError("Username already taken")
        user.username = username

    if email and email != user.email:
        existing = await db.execute(
            select(User).where(User.email == email, User.id != user_id)
        )
        if existing.scalar_one_or_none():
            raise ValueError("Email already in use")
        user.email = email

    if full_name is not None:
        user.full_name = full_name
    if professional_title is not None:
        user.professional_title = professional_title
    if country is not None:
        user.country = country
    if language is not None:
        user.language = language

    await db.commit()
    await db.refresh(user)
    logger.info("Profile updated for user: %s", user_id)
    return user


async def change_password(
    db: AsyncSession,
    user_id: str,
    current_password: str,
    new_password: str,
) -> None:
    """
    Change a user's password after verifying their current password.

    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.
        current_password (str): The user's current plaintext password.
        new_password (str): The desired new plaintext password.

    Raises:
        ValueError: If the user is not found, the current password is incorrect, 
            or the new password is too weak.
    """
    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")

    if not _verify_password(current_password, user.password_hash):
        raise ValueError("Current password is incorrect")

    _validate_password_strength(new_password)
    user.password_hash = _hash_password(new_password)
    await db.commit()
    logger.info("Password changed for user: %s", user_id)


async def upload_avatar(
    db: AsyncSession, user_id: str, contents: bytes, content_type: str
) -> User:
    """
    Upload, process, and resize a user's avatar image.
    Stores the image as a 200x200 JPEG.

    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.
        contents (bytes): The raw image file bytes.
        content_type (str): The MIME type of the image (e.g., 'image/jpeg', 'image/png').

    Returns:
        User: The updated User object with the new avatar.

    Raises:
        ValueError: If the content type is not supported, the file size exceeds 10MB, 
            or the user is not found.
    """
    import io
    from PIL import Image

    if content_type not in ("image/jpeg", "image/png"):
        raise ValueError("Only JPEG and PNG images are allowed")

    if len(contents) > 10 * 1024 * 1024:
        raise ValueError("Avatar must be under 10 MB")

    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")

    img = Image.open(io.BytesIO(contents))
    img = img.convert("RGB")
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    img = img.resize((200, 200), Image.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    user.avatar = buf.getvalue()

    await db.commit()
    await db.refresh(user)
    logger.info("Avatar uploaded for user: %s", user_id)
    return user


async def delete_avatar(db: AsyncSession, user_id: str) -> User:
    """
    Remove a user's avatar.

    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user.

    Returns:
        User: The updated User object with the avatar removed.

    Raises:
        ValueError: If the user is not found.
    """
    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")

    user.avatar = None
    await db.commit()
    await db.refresh(user)
    logger.info("Avatar deleted for user: %s", user_id)
    return user


async def delete_account(db: AsyncSession, user_id: str) -> None:
    """
    Delete a user account and all associated data via CASCADE.

    Args:
        db (AsyncSession): The database session.
        user_id (str): The unique identifier of the user to delete.

    Raises:
        ValueError: If the user is not found.
    """
    user = await get_user_by_id(db, user_id)
    if not user:
        raise ValueError("User not found")

    await db.delete(user)
    await db.commit()
    logger.info("Account deleted for user: %s", user_id)
