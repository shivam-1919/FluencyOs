from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    app_name: str = "FluencyOS"
    app_env: str = "development"
    app_debug: bool = True
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,http://localhost"

    # Database (SQLite default, PostgreSQL/Supabase compatible)
    database_url: str = "sqlite:///./fluencyos.db"

    # Security / JWT Auth
    jwt_secret_key: str = "dev-only-change-me-in-production-fluencyos"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    # AI Provider Abstraction (keys stay strictly on backend)
    ai_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "llama3.2:3b"

    # Speech & Audio configuration
    stt_provider: str = "browser"
    tts_provider: str = "browser"

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(ROOT_DIR / "backend" / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        if "*" in origins:
            return origins
        # Always allow Capacitor WebView / localhost mobile origins alongside web domain.
        for mobile_origin in ("https://localhost", "http://localhost", "capacitor://localhost"):
            if mobile_origin not in origins:
                origins.append(mobile_origin)
        return origins

    def validate_production_settings(self) -> None:
        if self.app_env.lower() == "production":
            if (
                not self.jwt_secret_key
                or self.jwt_secret_key == "dev-only-change-me-in-production-fluencyos"
                or len(self.jwt_secret_key) < 24
            ):
                raise RuntimeError(
                    "Production startup blocked: set a strong JWT_SECRET_KEY (24+ chars) in environment variables."
                )


@lru_cache
def get_settings() -> Settings:
    return Settings()
