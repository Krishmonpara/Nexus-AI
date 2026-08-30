"""Application configuration via pydantic-settings."""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "NEXUS"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = True

    DATABASE_URL: str = "postgresql+asyncpg://nexus:nexus_dev_password@localhost:5432/nexus"
    SYNC_DATABASE_URL: str = "postgresql://nexus:nexus_dev_password@localhost:5432/nexus"
    REDIS_URL: str = "redis://localhost:6379/0"

    JWT_SECRET: str = "change-me-in-production-nexus-dev"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24

    ANTHROPIC_API_KEY: str = ""
    CLAUDE_MODEL: str = "claude-opus-4-8"

    MLFLOW_TRACKING_URI: str = "http://localhost:5001"

    SEED_ON_STARTUP: bool = True

    RATE_LIMIT_AI_QUERIES_PER_MINUTE: int = 10

    # ── Autonomous "Fleet Intelligence Brief" agent (Celery beat) ──────────────
    # Kill-switch: set false to stop the scheduled agent from running at all.
    AGENT_BRIEF_ENABLED: bool = True
    # Circuit breaker: the agent will not start a run once the summed estimated
    # cost of today's briefs reaches this ceiling. Guards against unattended spend.
    AGENT_BRIEF_DAILY_USD_BUDGET: float = 1.00

    CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
