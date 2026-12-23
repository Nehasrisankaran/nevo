from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for the WorkMate MCP server."""

    workmate_api_url: str = "http://localhost:8000/api/v1"
    workmate_email: str | None = None
    workmate_password: str | None = None
    workmate_access_token: str | None = None
    workmate_refresh_token: str | None = None
    workmate_timeout: float = 30.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


def get_settings() -> Settings:
    return Settings()
