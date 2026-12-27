"""
Application configuration.
Semua settings disimpan di sini agar mudah diubah tanpa menyentuh logic.
"""
import os
from datetime import timedelta


# ── JWT ──────────────────────────────────────────────────────────────
SECRET_KEY = os.getenv("SECRET_KEY", "super-secret-key-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE = timedelta(hours=24)

# ── Database ─────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'flashcard.db')}")

# Perbaikan untuk URL postgres:// atau postgresql:// dari cloud providers
# Gunakan driver psycopg2 secara eksplisit agar tidak mencari psycopg v3
if DATABASE_URL and DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg2://", 1)
elif DATABASE_URL and DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

# ── Spaced Repetition ────────────────────────────────────────────────
# Interval (hari) untuk setiap Leitner box
BOX_INTERVALS = {
    1: 1,    # Box 1 → review besok
    2: 3,    # Box 2 → 3 hari
    3: 7,    # Box 3 → 1 minggu
    4: 14,   # Box 4 → 2 minggu
    5: 30,   # Box 5 → 1 bulan
}

# Batas kartu baru per hari
DAILY_NEW_CARD_LIMIT = 20

# ── CSV Import ───────────────────────────────────────────────────────
MAX_CSV_ROWS = 500
