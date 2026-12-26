"""Production WSGI entrypoint (e.g. gunicorn --threads 100 wsgi:app)."""

from app import create_app
from config import Config

app = create_app(start_simulator=Config.SIMULATOR_AUTO_START)
