import ssl
from typing import Generator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def normalize_database_url(url: str) -> str:
    """Normalize Postgres/Supabase URLs to use psycopg3 and SSL when required."""
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgres://") :]
    elif cleaned.startswith("postgresql://") and not cleaned.startswith("postgresql+"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgresql://") :]

    if "supabase.co" in cleaned or "pooler.supabase.com" in cleaned:
        if "sslmode=" not in cleaned:
            sep = "&" if "?" in cleaned else "?"
            cleaned = f"{cleaned}{sep}sslmode=require"
    return cleaned


def _to_pg8000_url_and_args(url: str) -> tuple[str, dict]:
    """Convert postgresql+psycopg://...(?sslmode=require) into pg8000 URL + ssl_context."""
    parts = urlsplit(url)
    scheme = "postgresql+pg8000" if parts.scheme.startswith("postgresql") else parts.scheme
    query_pairs = parse_qsl(parts.query, keep_blank_values=True)
    need_ssl = any(k.lower() == "sslmode" and v.lower() != "disable" for k, v in query_pairs)
    filtered_query = [(k, v) for k, v in query_pairs if k.lower() != "sslmode"]
    pg8000_url = urlunsplit(
        (scheme, parts.netloc, parts.path, urlencode(filtered_query), parts.fragment)
    )
    connect_args = {"ssl_context": ssl.create_default_context()} if need_ssl else {}
    return pg8000_url, connect_args


def _build_engine():
    settings = get_settings()
    url = normalize_database_url(settings.database_url)
    if url.startswith("sqlite"):
        return create_engine(url, connect_args={"check_same_thread": False}, pool_pre_ping=True)

    # Prefer psycopg3 (Linux/Docker prod), fall back to pure-Python pg8000 when libpq DLL is blocked (Windows WDAC).
    if url.startswith("postgresql+psycopg://"):
        try:
            import psycopg  # noqa: F401
        except Exception:
            try:
                import pg8000  # noqa: F401

                pg_url, pg_args = _to_pg8000_url_and_args(url)
                return create_engine(pg_url, connect_args=pg_args, pool_pre_ping=True)
            except Exception:
                pass

    return create_engine(
        url,
        connect_args={},
        pool_pre_ping=True,
    )


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
