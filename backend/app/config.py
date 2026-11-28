from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables or the .env file.

    If a required setting is missing, the app stops at startup with a clear error.
    """

    model_config = SettingsConfigDict(env_file=".env")

    database_url: str
    jwt_secret_key: str
    access_token_expire_minutes: int = 30
    # Decides what "today" is, for example when a subscription is due.
    timezone: str = "Asia/Kolkata"


settings = Settings()
