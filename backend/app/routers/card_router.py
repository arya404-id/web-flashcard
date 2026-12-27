"""
Card Router — CRUD operations, CSV bulk import, bulk delete, difficulty filter.
"""
import csv
import io
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Card
from app.schemas import (
    CardCreate, CardUpdate, CardResponse,
    BulkDeleteRequest, BulkDeleteResponse,
)
from app.dependencies import get_current_user
from app.config import MAX_CSV_ROWS

router = APIRouter(prefix="/api/cards", tags=["Cards"])


@router.get("", response_model=list[CardResponse])
def list_cards(
    search: str = Query(default="", max_length=100),
    difficulty: str = Query(default="", max_length=10),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    List kartu milik user.
    Filter opsional: ?search=keyword&difficulty=new|ready|easy|medium|hard
    """
    query = db.query(Card).filter(Card.user_id == user.id)

    if search:
        query = query.filter(
            Card.front.ilike(f"%{search}%") | Card.back.ilike(f"%{search}%")
        )

    # ── Filter berdasarkan tingkat kesulitan ──────────────────────────
    if difficulty:
        if difficulty == "new":
            # Kartu baru: belum pernah di-review (difficulty masih NULL)
            query = query.filter(Card.difficulty.is_(None))
        elif difficulty in ("ready", "easy", "medium", "hard"):
            query = query.filter(Card.difficulty == difficulty)
        # Abaikan nilai yang tidak valid — tampilkan semua

    return query.order_by(Card.created_at.desc()).offset(skip).limit(limit).all()


@router.get("/count")
def count_cards(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return total kartu dan kartu jatuh tempo hari ini."""
    from datetime import datetime, timezone

    total = db.query(Card).filter(Card.user_id == user.id).count()
    due = (
        db.query(Card)
        .filter(Card.user_id == user.id, Card.next_review <= datetime.now(timezone.utc))
        .count()
    )
    return {"total": total, "due_today": due}


@router.post("", response_model=CardResponse, status_code=status.HTTP_201_CREATED)
def create_card(
    body: CardCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tambah kartu baru."""
    card = Card(
        user_id=user.id,
        front=body.front.strip(),
        back=body.back.strip(),
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return card


@router.put("/{card_id}", response_model=CardResponse)
def update_card(
    card_id: int,
    body: CardUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Edit kartu. Hanya pemilik yang bisa edit."""
    card = db.query(Card).filter(Card.id == card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Kartu tidak ditemukan")

    if body.front is not None:
        card.front = body.front.strip()
    if body.back is not None:
        card.back = body.back.strip()

    db.commit()
    db.refresh(card)
    return card


# ── Bulk Delete (Atomic Transaction) ────────────────────────────────

@router.delete("/bulk", response_model=BulkDeleteResponse)
def bulk_delete_cards(
    body: BulkDeleteRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Hapus banyak kartu sekaligus dalam satu transaksi atomic.
    Jika ada ID yang tidak ditemukan atau bukan milik user → rollback semua.
    """
    requested_ids = set(body.ids)

    # Single query: ambil semua kartu yang diminta DAN milik user
    found_cards = (
        db.query(Card)
        .filter(Card.id.in_(requested_ids), Card.user_id == user.id)
        .all()
    )
    found_ids = {c.id for c in found_cards}

    # Cek apakah ada ID yang tidak ditemukan / bukan milik user
    missing_ids = requested_ids - found_ids
    if missing_ids:
        # Rollback — jangan hapus apapun jika ada yang gagal
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kartu tidak ditemukan atau bukan milik Anda: {sorted(missing_ids)}",
        )

    # Atomic delete — semua atau tidak sama sekali
    try:
        for card in found_cards:
            db.delete(card)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Gagal menghapus kartu. Transaksi di-rollback.",
        )

    return BulkDeleteResponse(
        deleted=len(found_cards),
        message=f"{len(found_cards)} kartu berhasil dihapus",
    )


@router.delete("/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_card(
    card_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Hapus kartu. Hanya pemilik yang bisa hapus."""
    card = db.query(Card).filter(Card.id == card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Kartu tidak ditemukan")
    db.delete(card)
    db.commit()


@router.post("/import-csv", status_code=status.HTTP_201_CREATED)
async def import_csv(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Upload CSV untuk bulk insert kartu.
    Format CSV harus memiliki kolom: front,back (baris pertama = header).
    Maksimal 500 baris per upload.
    """
    # Validasi tipe file
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="File harus berformat .csv")

    content = await file.read()
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File harus berenkode UTF-8")

    reader = csv.DictReader(io.StringIO(text))

    # Validasi header
    if not reader.fieldnames or "front" not in reader.fieldnames or "back" not in reader.fieldnames:
        raise HTTPException(
            status_code=400,
            detail="CSV harus memiliki kolom 'front' dan 'back'",
        )

    cards_to_add = []
    for i, row in enumerate(reader):
        if i >= MAX_CSV_ROWS:
            break
        front = (row.get("front") or "").strip()
        back = (row.get("back") or "").strip()
        if front and back:
            cards_to_add.append(Card(user_id=user.id, front=front, back=back))

    if not cards_to_add:
        raise HTTPException(status_code=400, detail="Tidak ada data valid dalam CSV")

    db.add_all(cards_to_add)
    db.commit()

    return {"imported": len(cards_to_add)}
