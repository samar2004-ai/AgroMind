import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
from typing import Optional
from pathlib import Path
from dotenv import load_dotenv

# Get the directory of this file
BASE_DIR = Path(__file__).resolve().parent.parent

# Load the local .env file and let project values override unrelated machine-wide env vars.
load_dotenv(BASE_DIR / ".env", override=True)

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        case_sensitive=False,
        extra='ignore',
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
    )
    
    # Base de données
    database_url: str = os.getenv("DATABASE_URL", "mysql+pymysql://root:@localhost:3306/smartfarm")

    # JWT
    secret_key: str = os.getenv("SECRET_KEY", "AgroMind_2026_Secure_Super_Secret_Key_99_STIP_Tunisia")
    algorithm: str = os.getenv("ALGORITHM", "HS256")
    access_token_expire_minutes: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

    # MQTT
    mqtt_broker: str = os.getenv("MQTT_BROKER", "localhost")
    mqtt_port: int = int(os.getenv("MQTT_PORT", "1883"))
    mqtt_username: Optional[str] = os.getenv("MQTT_USERNAME")
    mqtt_password: Optional[str] = os.getenv("MQTT_PASSWORD")

    # Serveur
    server_host: str = os.getenv("SERVER_HOST", "0.0.0.0")
    server_port: int = int(os.getenv("SERVER_PORT", "8000"))
    debug: bool = False

    @field_validator("debug", mode="before")
    @classmethod
    def parse_debug_flag(cls, value):
        if isinstance(value, bool):
            return value
        if value is None:
            return False

        normalized = str(value).strip().lower()
        if normalized in {"true", "1", "yes", "y", "on", "debug", "dev", "development"}:
            return True
        if normalized in {"false", "0", "no", "n", "off", "release", "prod", "production"}:
            return False

        raise ValueError(f"Unsupported DEBUG value: {value}")

settings = Settings()
