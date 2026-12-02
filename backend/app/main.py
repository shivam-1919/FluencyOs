from contextlib import asynccontextmanager
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import engine
import app.models  # noqa: F401  # Ensure all SQLAlchemy models are registered before create_all


def _ensure_additive_columns() -> None:
    """Safely add new nullable/defaulted columns and indexes on existing SQLite/Postgres DBs."""
    inspector = inspect(engine)
    dialect_name = engine.dialect.name
    if "speaking_sessions" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("speaking_sessions")}
        if "word_selection_feedback" not in cols:
            col_ddl = (
                "JSONB NOT NULL DEFAULT '[]'::jsonb"
                if dialect_name == "postgresql"
                else "TEXT NOT NULL DEFAULT '[]'"
            )
            with engine.begin() as conn:
                conn.execute(
                    text(
                        f"ALTER TABLE speaking_sessions ADD COLUMN word_selection_feedback {col_ddl}"
                    )
                )

    for table in Base.metadata.tables.values():
        if table.name not in inspector.get_table_names():
            continue
        existing_indexes = {idx["name"] for idx in inspector.get_indexes(table.name) if idx.get("name")}
        for idx in table.indexes:
            if idx.name not in existing_indexes:
                idx.create(bind=engine, checkfirst=True)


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

    @app.api_route("/health", methods=["GET", "HEAD"], include_in_schema=False)
    def root_health() -> dict:
        return {"status": "ok"}

    static_env = os.getenv("FLUENCYOS_STATIC_DIR", "").strip()
    static_dir = Path(static_env) if static_env else Path(__file__).resolve().parents[1] / "static"
    if static_dir.is_dir() and (static_dir / "index.html").is_file():
        resolved_root = static_dir.resolve()
        assets_dir = resolved_root / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not Found")
            if full_path:
                candidate = (resolved_root / full_path).resolve()
                if candidate.is_relative_to(resolved_root) and candidate.is_file():
                    return FileResponse(str(candidate))
            return FileResponse(str(resolved_root / "index.html"))
    else:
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
