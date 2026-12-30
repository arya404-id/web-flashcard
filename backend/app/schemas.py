"""
Pydantic schemas for request validation & response serialization.
"""
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


# ── Auth ─────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_]+$")
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    is_admin: bool = False


class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    created_at: datetime
    is_admin: bool = False

    class Config:
        from_attributes = True

class AdminUserItem(BaseModel):
    id: int
    username: str
    email: str
    created_at: datetime
    card_count: int
    is_admin: bool = False
    active_seconds: int = 0
    last_active_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ToggleAdminRequest(BaseModel):
    is_admin: bool


class AdminCreateUserRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_]+$")
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class HeartbeatRequest(BaseModel):
    seconds: int = Field(..., ge=1, le=120)


class ProfileUpdateRequest(BaseModel):
    """Schema untuk PATCH /api/users/me. Semua field opsional."""
    username: Optional[str] = Field(None, min_length=3, max_length=50, pattern=r"^[a-zA-Z0-9_]+$")
    email: Optional[EmailStr] = None
    # password: None = tidak diubah, "" = diabaikan, string ≥6 = diubah
    password: Optional[str] = Field(None, max_length=128)


# ── Card ─────────────────────────────────────────────────────────────

class CardCreate(BaseModel):
    front: str = Field(..., min_length=1, max_length=500)
    back: str = Field(..., min_length=1, max_length=1000)


class CardUpdate(BaseModel):
    front: Optional[str] = Field(None, min_length=1, max_length=500)
    back: Optional[str] = Field(None, min_length=1, max_length=1000)


class CardResponse(BaseModel):
    id: int
    front: str
    back: str
    box_level: int
    difficulty: Optional[str] = None
    next_review: datetime
    created_at: datetime

    class Config:
        from_attributes = True


# ── Bulk Delete ──────────────────────────────────────────────────────

class BulkDeleteRequest(BaseModel):
    ids: list[int] = Field(..., min_length=1, max_length=200)


class BulkDeleteResponse(BaseModel):
    deleted: int
    message: str


# ── Review ───────────────────────────────────────────────────────────

class ReviewAnswer(BaseModel):
    card_id: int
    rating: str = Field(..., pattern=r"^(easy|medium|hard)$")


class ReviewCardResponse(BaseModel):
    id: int
    front: str
    back: str
    box_level: int
    difficulty: Optional[str] = None

    class Config:
        from_attributes = True


class PracticeReadyRequest(BaseModel):
    card_id: int


class ReviewSessionResponse(BaseModel):
    cards: list[ReviewCardResponse]
    total_due: int
    total_new: int


class PracticeSessionResponse(BaseModel):
    cards: list[ReviewCardResponse]
    total_new: int
    total_hard: int
