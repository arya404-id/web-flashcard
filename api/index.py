import sys
import os

# Tambahkan folder backend ke dalam system path agar Python bisa menemukan modul 'app'
sys.path.append(os.path.join(os.path.dirname(__file__), '..', 'backend'))

from app.main import app
