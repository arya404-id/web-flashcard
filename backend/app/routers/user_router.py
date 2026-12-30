"""
User Router — Profile management endpoints (GET & PATCH /api/users/me).
"""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.database import get_db
from app.models import User
from app.schemas import (
    UserResponse, ProfileUpdateRequest, AdminUserItem,
    AdminCreateUserRequest, HeartbeatRequest, ToggleAdminRequest,
)
from app.auth import hash_password
from app.dependencies import get_current_user

router = APIRouter(prefix="/api/users", tags=["User Profile"])


def _require_admin(current_user: User):
    if not current_user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya admin yang dapat mengakses resource ini"
        )


@router.get("/all", response_model=list[AdminUserItem])
def get_all_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Ambil semua data user beserta jumlah flashcard dan waktu aktif (Hanya Admin)."""
    _require_admin(current_user)

    users = db.query(User).order_by(User.id.asc()).all()
    result = []
    for u in users:
        result.append({
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "created_at": u.created_at,
            "card_count": len(u.cards),
            "is_admin": u.is_admin,
            "active_seconds": u.active_seconds or 0,
            "last_active_at": u.last_active_at,
        })
    return result


@router.post("", response_model=AdminUserItem, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    req: AdminCreateUserRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Tambah user baru (Hanya Admin)."""
    _require_admin(current_user)

    if db.query(User).filter(User.username == req.username).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username sudah digunakan",
        )
    if db.query(User).filter(User.email == req.email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email sudah terdaftar",
        )

    user = User(
        username=req.username,
        email=req.email,
        hashed_password=hash_password(req.password),
        active_seconds=0,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "created_at": user.created_at,
        "card_count": 0,
        "is_admin": False,
        "active_seconds": 0,
        "last_active_at": None,
    }


@router.patch("/{user_id}/admin")
def toggle_user_admin(
    user_id: int,
    req: ToggleAdminRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Jadikan atau cabut hak admin pada user (Hanya Admin)."""
    _require_admin(current_user)

    if user_id == 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hak admin utama tidak dapat diubah",
        )
    if user_id == current_user.id and not req.is_admin:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Anda tidak dapat mencabut hak admin akun sendiri",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengguna tidak ditemukan",
        )

    user.is_admin_role = req.is_admin
    db.commit()
    action = "dijadikan admin" if req.is_admin else "dicabut dari admin"
    return {
        "id": user.id,
        "username": user.username,
        "is_admin": user.is_admin,
        "message": f"Pengguna '{user.username}' berhasil {action}",
    }


@router.delete("/{user_id}")
def admin_delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Hapus user beserta seluruh kartu dan log review-nya (Hanya Admin)."""
    _require_admin(current_user)

    if user_id == current_user.id or user_id == 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Akun admin utama tidak dapat dihapus",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengguna tidak ditemukan",
        )

    username = user.username
    db.delete(user)
    db.commit()
    return {"message": f"Pengguna '{username}' berhasil dihapus"}


@router.post("/heartbeat")
def track_active_time(
    req: HeartbeatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Catat akumulasi waktu aktif user yang sedang membuka dan berinteraksi di tab."""
    current_user.active_seconds = (current_user.active_seconds or 0) + req.seconds
    current_user.last_active_at = datetime.now(timezone.utc)
    db.commit()
    return {"active_seconds": current_user.active_seconds}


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
