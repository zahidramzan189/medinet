"""Application settings loaded from environment variables (never hardcoded)."""
from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

DEV_ORIGIN_RE = r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "MediNet API"
    ENVIRONMENT: str = Field("development", pattern="^(development|test|staging|production)$")
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+psycopg://medinet:medinet@localhost:5432/medinet"
    REDIS_URL: str = "redis://127.0.0.1:6379/0"
    # auto = use Redis when reachable, else in-memory. memory = never contact Redis (fine for a single API process).
    # Development sample pharmacies (scripts/seed.py) are hidden from customers unless this is true.
    SHOW_SAMPLE_DATA: bool = False
    RATE_LIMIT_BACKEND: str = Field("auto", pattern="^(auto|redis|memory)$")

    JWT_SECRET: str = Field(..., min_length=32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 7
    REFRESH_TOKEN_DAYS_REMEMBER: int = 30
    REFRESH_COOKIE_NAME: str = "medinet_refresh"
    COOKIE_SECURE: bool = True
    COOKIE_SAMESITE: str = "lax"

    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:3000"]  # comma-separated in env
    FRONTEND_URL: str = "http://localhost:3000"

    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_WINDOW_SECONDS: int = 900
    API_RATE_LIMIT_PER_MINUTE: int = 120

    RESERVATION_HOLD_HOURS: int = 24
    LOW_STOCK_DEFAULT_THRESHOLD: int = 10
    EXPIRY_ALERT_DAYS: int = 60
    INLINE_JOBS: bool = True  # run reservation expiry / expired batches / alerts inside the API (no Celery on Render free)

    UPLOAD_DIR: str = "/data/uploads"
    MAX_UPLOAD_MB: int = 10

    # Optional external services — the app degrades gracefully when unset.
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_FROM: str = "MediNet <no-reply@medinet.local>"
    SMTP_SECURITY: str = Field("auto", pattern="^(auto|starttls|ssl|none)$")  # auto: 465 -> ssl, else starttls
    SMTP_TIMEOUT: int = 15
    EMAIL_DELIVERY: str = Field("inline", pattern="^(inline|celery)$")  # celery only if a worker is running
    SUPPORT_EMAIL: str = "support@medinet.local"
    LLM_API_KEY: str | None = None
    LLM_API_URL: str | None = None
    LLM_MODEL: str | None = None

    ML_MODEL_DIR: str = "/data/models"
    ML_MIN_TRAINING_DAYS: int = 28

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, v):
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @field_validator("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "LLM_API_KEY", "LLM_API_URL", "LLM_MODEL", mode="before")
    @classmethod
    def blank_to_none(cls, v):
        return None if isinstance(v, str) and not v.strip() else v

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
