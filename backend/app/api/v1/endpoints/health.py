from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db
from app.services.ai_provider import get_ai_provider

router = APIRouter()


@router.api_route("/health", methods=["GET", "HEAD"])
def health_check(db: Session = Depends(get_db)) -> dict:
    settings = get_settings()
    provider_status = get_ai_provider(settings).status()
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    dialect = settings.database_url.split("://")[0].split("+")[0]
    persistence = (
        "Supabase / PostgreSQL"
        if "postgres" in dialect.lower()
        else "SQLite (PostgreSQL/Supabase-compatible)"
    )

    return {
        "status": "ok" if db_ok else "degraded",
        "app": settings.app_name,
        "environment": settings.app_env,
        "phase": 9,
        "database": {
            "connected": db_ok,
            "dialect": dialect,
            "persistence": persistence,
        },
        "ai_provider": {
            "active": provider_status.active_provider,
            "model": provider_status.model,
            "configured": provider_status.configured,
            "note": provider_status.note,
        },
        "speech": {
            "stt_provider": settings.stt_provider,
            "tts_provider": settings.tts_provider,
        },
    }
