from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = (
        "postgresql+psycopg://flowmind:flowmind@localhost:5432/flowmind"
    )
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"
    extractor: str = "gemini"          # "gemini" | "fake"
    # Retry budget for the extraction call. Backoff matters more than
    # count: an instant retry just re-hits the same rate-limit window.
    extraction_attempts: int = 2
    extraction_backoff_s: float = 2.0


settings = Settings()


def get_extractor():
    """The seam. Falls back to the deterministic fake whenever there is no
    key, so the system is always runnable and CI never calls a paid API."""
    if settings.extractor == "fake" or not settings.gemini_api_key:
        from .extraction.fake import FakeExtractor
        return FakeExtractor()
    from .extraction.gemini import GeminiExtractor
    return GeminiExtractor()


def extractor_name() -> str:
    """Actor label for the audit log - records which extractor actually ran."""
    if settings.extractor == "fake" or not settings.gemini_api_key:
        return "system:fake-extractor"
    return f"system:{settings.gemini_model}"
