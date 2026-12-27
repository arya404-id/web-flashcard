"""
Review Router — Spaced Repetition (Leitner System) session & answer logic.
Supports configurable daily quota with smart priority ordering.
"""
import random
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, case, literal, or_
from app.database import get_db
from app.models import User, Card, ReviewLog
from app.schemas import (
    ReviewAnswer, ReviewSessionResponse, ReviewCardResponse,
    PracticeReadyRequest, PracticeSessionResponse,
)
from app.dependencies import get_current_user
from app.config import BOX_INTERVALS, DAILY_NEW_CARD_LIMIT

router = APIRouter(prefix="/api/review", tags=["Review"])


@router.get("/session", response_model=ReviewSessionResponse)
def get_review_session(
    limit: int = Query(default=DAILY_NEW_CARD_LIMIT, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Ambil kartu untuk sesi review dengan kuota yang bisa dikonfigurasi.
    
    Prioritas pengambilan kartu (query efisien):
    1. Kartu BARU (belum pernah di-review) — diambil duluan
    2. Kartu LAMA yang jatuh tempo (next_review <= sekarang)
    3. Jika masih kurang, kartu lama dengan jadwal terdekat
    
    Hasil akhir di-shuffle agar user tidak bisa memprediksi urutan.
    """
    now = datetime.now(timezone.utc)
    collected = []
    seen_ids = set()
    remaining = limit

    # ── 1) Kartu BARU terlebih dahulu (prioritas utama) ──────────────
    # Kartu yang belum ada ReviewLog sama sekali
    new_cards = (
        db.query(Card)
        .outerjoin(ReviewLog, ReviewLog.card_id == Card.id)
        .filter(
            Card.user_id == user.id,
            ReviewLog.id.is_(None),  # belum pernah di-review
        )
        .limit(remaining)
        .all()
    )
    for card in new_cards:
        if card.id not in seen_ids:
            seen_ids.add(card.id)
            collected.append(card)
    remaining = limit - len(collected)

    # ── 2) Kartu LAMA jatuh tempo (next_review <= sekarang) ──────────
    if remaining > 0:
        due_cards = (
            db.query(Card)
            .filter(
                Card.user_id == user.id,
                Card.next_review <= now,
                Card.id.notin_(seen_ids) if seen_ids else True,
            )
            .join(ReviewLog, ReviewLog.card_id == Card.id)
            .distinct()
            .order_by(Card.next_review.asc())  # yang paling overdue dulu
            .limit(remaining)
            .all()
        )
        for card in due_cards:
            if card.id not in seen_ids:
                seen_ids.add(card.id)
                collected.append(card)
        remaining = limit - len(collected)

    # ── 3) Jika masih kurang, ambil kartu dengan jadwal terdekat ─────
    if remaining > 0:
        upcoming_cards = (
            db.query(Card)
            .filter(
                Card.user_id == user.id,
                Card.next_review > now,
                Card.id.notin_(seen_ids) if seen_ids else True,
            )
            .join(ReviewLog, ReviewLog.card_id == Card.id)
            .distinct()
            .order_by(Card.next_review.asc())  # jadwal terdekat dulu
            .limit(remaining)
            .all()
        )
        for card in upcoming_cards:
            if card.id not in seen_ids:
                seen_ids.add(card.id)
                collected.append(card)

    # ── Hitung statistik untuk UI badges ─────────────────────────────
    total_new = (
        db.query(func.count(Card.id))
        .outerjoin(ReviewLog, ReviewLog.card_id == Card.id)
        .filter(Card.user_id == user.id, ReviewLog.id.is_(None))
        .scalar()
    )
    total_due = (
        db.query(func.count(func.distinct(Card.id)))
        .join(ReviewLog, ReviewLog.card_id == Card.id)
        .filter(Card.user_id == user.id, Card.next_review <= now)
        .scalar()
    )

    random.shuffle(collected)

    return ReviewSessionResponse(
        cards=[ReviewCardResponse.model_validate(c) for c in collected],
        total_due=total_due or 0,
        total_new=total_new or 0,
    )


@router.get("/practice", response_model=PracticeSessionResponse)
def get_practice_session(
    limit: int = Query(default=DAILY_NEW_CARD_LIMIT, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Ambil kartu untuk Mode Latihan:
    gabungan kartu BARU (difficulty NULL) dan kartu SULIT (difficulty == 'hard').
    Hasil diacak agar urutan tidak mudah ditebak.
    """
    cards = (
        db.query(Card)
        .filter(
            Card.user_id == user.id,
            or_(Card.difficulty.is_(None), Card.difficulty == "hard"),
        )
        .order_by(Card.created_at.desc())
        .limit(limit)
        .all()
    )

    total_new = (
        db.query(func.count(Card.id))
        .filter(Card.user_id == user.id, Card.difficulty.is_(None))
        .scalar()
    )
    total_hard = (
        db.query(func.count(Card.id))
        .filter(Card.user_id == user.id, Card.difficulty == "hard")
        .scalar()
    )

    random.shuffle(cards)

    return PracticeSessionResponse(
        cards=[ReviewCardResponse.model_validate(c) for c in cards],
        total_new=total_new or 0,
        total_hard=total_hard or 0,
    )


@router.post("/practice/ready")
def mark_card_ready_for_test(
    body: PracticeReadyRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Tandai kartu di Mode Latihan sebagai 'Hafal / Siap Tes'.
    Kartu langsung masuk antrian Mode Tes hari ini tanpa menambah ReviewLog
    dan tanpa mengubah box_level.
    """
    card = db.query(Card).filter(Card.id == body.card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Kartu tidak ditemukan")

    card.difficulty = "ready"
    card.next_review = datetime.now(timezone.utc)
    db.commit()

    return {
        "card_id": card.id,
        "difficulty": card.difficulty,
        "next_review": card.next_review.isoformat(),
    }


@router.post("/answer")
def submit_answer(
    body: ReviewAnswer,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Proses jawaban user setelah melihat kartu.

    Algoritma Leitner System:
    ┌──────────┬─────────────────────────────────────────────────────┐
    │ Rating   │ Aksi                                                │
    ├──────────┼─────────────────────────────────────────────────────┤
    │ "hard"   │ Reset ke Box 1 → review besok (1 hari)             │
    │ "medium" │ Tetap di box saat ini → review sesuai interval box │
    │ "easy"   │ Naik 1 box (max 5) → review sesuai interval baru  │
    └──────────┴─────────────────────────────────────────────────────┘

    Interval per box: {1: 1d, 2: 3d, 3: 7d, 4: 14d, 5: 30d}
    """
    now = datetime.now(timezone.utc)

    card = db.query(Card).filter(Card.id == body.card_id, Card.user_id == user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Kartu tidak ditemukan")

    # ── Tentukan box baru berdasarkan rating ─────────────────────────
    if body.rating == "hard":
        # Reset ke box 1 — kartu ini butuh pengulangan lebih sering
        card.box_level = 1

    elif body.rating == "medium":
        # Tetap di box saat ini — belum cukup yakin untuk naik
        pass

    elif body.rating == "easy":
        # Naik 1 level, maksimal box 5
        card.box_level = min(5, card.box_level + 1)

    # ── Update difficulty field — menyimpan rating terakhir ──────────
    card.difficulty = body.rating

    # ── Hitung tanggal review berikutnya (Reset jam 00:00 lokal) ─────
    interval_days = BOX_INTERVALS.get(card.box_level, 1)
    
    # Ambil waktu lokal komputer (karena ini aplikasi lokal)
    now_local = datetime.now().astimezone()
    # Tambah hari sesuai interval
    next_date_local = now_local + timedelta(days=interval_days)
    # Reset jam menjadi tepat 00:00:00 waktu lokal
    next_midnight_local = next_date_local.replace(hour=0, minute=0, second=0, microsecond=0)
    
    # Simpan kembali dalam format UTC untuk database
    card.next_review = next_midnight_local.astimezone(timezone.utc)

    # ── Catat review log ─────────────────────────────────────────────
    log = ReviewLog(
        card_id=card.id,
        user_id=user.id,
        rating=body.rating,
    )
    db.add(log)
    db.commit()

    return {
        "card_id": card.id,
        "new_box_level": card.box_level,
        "difficulty": card.difficulty,
        "next_review": card.next_review.isoformat(),
    }
