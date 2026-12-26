"""
User Router — Profile management endpoints (GET & PATCH /api/users/me).
"""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.database import get_db
from app.models import User
from app.schemas import UserResponse, ProfileUpdateRequest, AdminUserItem
from app.auth import hash_password
from app.dependencies import get_current_user

router = APIRouter(prefix="/api/users", tags=["User Profile"])

@router.get("/all", response_model=list[AdminUserItem])
def get_all_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Ambil semua data user beserta jumlah flashcard (Hanya Admin)."""
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya admin yang dapat mengakses resource ini"
        )
    
    users = db.query(User).all()
    result = []
    for u in users:
        result.append({
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "created_at": u.created_at,
            "card_count": len(u.cards)
        })
    return result


@router.get("/me", response_model=UserResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    """Ambil data profil user yang sedang login. Password hash TIDAK dikirim."""
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    req: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Perbarui profil user (username, email, password).
    - Jika password kosong/null → hanya update username & email.
    - Jika password diisi → hash ulang sebelum simpan.
    - IntegrityError (duplikat) → HTTP 400 dengan pesan jelas.
    """
    if req.username is not None:
        current_user.username = req.username
    if req.email is not None:
        current_user.email = req.email
    if req.password is not None and req.password.strip():
        if len(req.password.strip()) < 6:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Password baru minimal 6 karakter",
            )
        current_user.hashed_password = hash_password(req.password)

    try:
        db.commit()
        db.refresh(current_user)
    except IntegrityError as exc:
        db.rollback()
        error_msg = str(exc.orig).lower()
        if "username" in error_msg:
            detail = "Username sudah digunakan oleh akun lain"
        elif "email" in error_msg:
            detail = "Email sudah terdaftar oleh akun lain"
        else:
            detail = "Username atau email sudah digunakan oleh akun lain"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=detail,
        )

    return current_user
