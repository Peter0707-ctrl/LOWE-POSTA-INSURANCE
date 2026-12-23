"""
cPanel Phusion Passenger entrypoint for LIPCAMS FastAPI backend.

Usage in cPanel > Setup Python App:
- Python version: 3.11 or 3.12
- Application root: lipcams/backend
- Application startup file: passenger_wsgi.py
- Application Entry point: application
- Environment variables: load from backend/.env (copied from .env.production.example)
"""

import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

os.environ.setdefault("ENVIRONMENT", "production")

from a2wsgi import ASGIMiddleware
from app.main import app as asgi_app

application = ASGIMiddleware(asgi_app)
