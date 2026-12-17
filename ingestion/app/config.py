"""Application settings loaded from environment variables / .env."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: str = "development"
    # Shared secret so only the Next.js admin backend can call the service.
    service_token: str = ""

    # OpenRouter (free models only). The model name is configuration, not code.
    openrouter_api_key: str = ""
    openrouter_model: str = ""
    openrouter_fallback_model: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"

    # Embeddings run locally to stay at zero cost.
    # "auto" uses sentence-transformers when installed, otherwise a deterministic
    # hashed embedder for development. Use "sentence-transformers" in production.
    embedding_provider: str = "auto"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dimension: int = 384


@lru_cache
def get_settings() -> Settings:
    return Settings()
