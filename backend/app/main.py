from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import engine
import app.models  # noqa: F401  # Ensure all SQLAlchemy models are registered before create_all


def _ensure_additive_columns() -> None:
    """Safely add new nullable/defaulted columns when upgrading an existing SQLite DB."""
    inspector = inspect(engine)
    if "speaking_sessions" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("speaking_sessions")}
        if "word_selection_feedback" not in cols:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "ALTER TABLE speaking_sessions ADD COLUMN word_selection_feedback TEXT NOT NULL DEFAULT '[]'"
                    )
                )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    try:
        settings.validate_production_settings()
        Base.metadata.create_all(bind=engine)
        _ensure_additive_columns()
    except Exception as exc:
        print(f"[FluencyOS Startup Error] {type(exc).__name__}: {exc}", flush=True)
        raise
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=f"{settings.app_name} API",
        version="0.3.0",
        description="Personalized AI English communication & technical interview coach backend.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix="/api/v1")

    @app.get("/")
    def root() -> dict:
        return {
            "app": settings.app_name,
            "phase": 9,
            "docs": "/docs",
            "health": "/api/v1/health",
        }

    return app


app = create_app()
