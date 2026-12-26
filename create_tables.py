import os
import sys

# Pastikan DATABASE_URL diset lewat environment variable sebelum menjalankan script ini
# Contoh (PowerShell): $env:DATABASE_URL="postgresql://user:password@host:6543/postgres"
if not os.getenv("DATABASE_URL"):
    print("ERROR: Environment variable DATABASE_URL belum diset.")
    print('Contoh: $env:DATABASE_URL="postgresql://user:password@host:6543/postgres"')
    sys.exit(1)

# Setup path
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

from app.database import engine, Base
# Import all models to ensure they are registered in Base
from app import models

print("Creating database tables...")
Base.metadata.create_all(bind=engine)
print("Tables created successfully!")
