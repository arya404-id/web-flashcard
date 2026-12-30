"""
SQLAlchemy ORM models.
"""
from datetime import datetime, timezone
from sqlalchemy import (
    Column, Integer, String, Text, DateTime, ForeignKey, Boolean
)
from sqlalchemy.orm import relationship
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    email = Column(String(120), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    is_admin_role = Column("is_admin", Boolean, default=False, nullable=False)
    active_seconds = Column(Integer, default=0, nullable=False)
    last_active_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    @property
    def is_admin(self) -> bool:
        return self.id == 1 or bool(self.is_admin_role)

    cards = relationship("Card", back_populates="owner", cascade="all, delete-orphan")
    review_logs = relationship("ReviewLog", back_populates="user", cascade="all, delete-orphan")


class Card(Base):
    __tablename__ = "cards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    front = Column(Text, nullable=False)          # sisi depan (kosa kata)
    back = Column(Text, nullable=False)            # sisi belakang (arti)
    box_level = Column(Integer, default=1)         # Leitner box 1-5
    difficulty = Column(String(10), nullable=True, default=None)  # None=baru, "easy"/"medium"/"hard"
    next_review = Column(DateTime, default=lambda: datetime.now(timezone.utc))  # kapan harus di-review
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    owner = relationship("User", back_populates="cards")
    review_logs = relationship("ReviewLog", back_populates="card", cascade="all, delete-orphan")


class ReviewLog(Base):
    """Mencatat setiap review yang dilakukan user untuk analytics."""
    __tablename__ = "review_logs"

    id = Column(Integer, primary_key=True, index=True)
    card_id = Column(Integer, ForeignKey("cards.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    rating = Column(String(10), nullable=False)     # "easy", "medium", "hard"
    reviewed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    card = relationship("Card", back_populates="review_logs")
    user = relationship("User", back_populates="review_logs")
