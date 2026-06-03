from datetime import datetime
from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6)
    security_question: str = Field(..., min_length=5)
    security_answer: str = Field(..., min_length=1)


class LoginRequest(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: str
    username: str
    email: str
    full_name: str | None = None
    professional_title: str | None = None
    country: str | None = None
    language: str = "en"
    avatar_base64: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class LoginResponse(BaseModel):
    token: str
    user: UserResponse


class RecoverRequest(BaseModel):
    username: str
    security_answer: str
    new_password: str = Field(..., min_length=6)


class SecurityQuestionResponse(BaseModel):
    security_question: str


class ProfileUpdateRequest(BaseModel):
    username: str | None = Field(None, min_length=3, max_length=50)
    email: str | None = Field(None, min_length=5, max_length=255)
    full_name: str | None = Field(None, max_length=255)
    professional_title: str | None = Field(None, max_length=255)
    country: str | None = Field(None, max_length=100)
    language: str | None = Field(None, max_length=10)


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6)
