"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/config.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

# os lit les variables d'environnement, Path construit les chemins de fichiers.
import os
from pathlib import Path
from typing import Optional

# dotenv charge le fichier .env, Pydantic valide et convertit la configuration.
from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# BASE_DIR pointe vers back/smartfarm, c'est la racine du backend.
BASE_DIR = Path(__file__).resolve().parent.parent

# Charge les variables du fichier back/smartfarm/.env dans l'environnement Python.
load_dotenv(BASE_DIR / ".env", override=True)


# JURY-FUNC: Orchestre la logique metier pour: env bool.
def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    normalized = str(raw).strip().lower()
    return normalized in {"true", "1", "yes", "y", "on"}


# JURY-FUNC: Orchestre la logique metier pour: env optional.
def _env_optional(name: str) -> Optional[str]:
    raw = os.getenv(name)
    if raw is None:
        return None
    value = str(raw).strip()
    return value or None


_smtp_username_raw = _env_optional("SMTP_USERNAME")
_smtp_password_raw = _env_optional("SMTP_PASSWORD")
_smtp_host_raw = _env_optional("SMTP_HOST")
_smtp_from_email_raw = _env_optional("SMTP_FROM_EMAIL")

# Gmail app password est souvent copie avec des espaces; SMTP attend une chaine continue.
if _smtp_password_raw:
    # Users often paste Gmail app passwords with spaces; SMTP expects continuous chars.
    _smtp_password_raw = _smtp_password_raw.replace(" ", "")

# Si l'utilisateur SMTP est un Gmail, on devine automatiquement le serveur smtp.gmail.com.
_smtp_host_fallback = "smtp.gmail.com" if (_smtp_username_raw and _smtp_username_raw.lower().endswith("@gmail.com")) else None

# Par defaut, l'adresse expediteur est le meme email que le compte SMTP.
_smtp_from_fallback = _smtp_username_raw

# Active les emails par defaut seulement si toute la configuration SMTP minimale existe.
_email_notifications_default_enabled = bool(
    (_smtp_host_raw or _smtp_host_fallback)
    and (_smtp_from_email_raw or _smtp_from_fallback)
    and _smtp_username_raw
    and _smtp_password_raw
)

# Chemins par defaut du modele IA maladie et du fichier des labels.
_default_plant_model_path = str(
    (BASE_DIR / "ai" / "models" / "plant_disease" / "plant_disease_model.h5").resolve()
)
_default_plant_labels_path = str((BASE_DIR / "ai" / "models" / "plant_disease" / "class_labels.json").resolve())


# JURY-FUNC: Orchestre la logique metier pour: settings.
class Settings(BaseSettings):
    # Configuration Pydantic: lit .env, ignore les variables inconnues et accepte la casse libre.
    model_config = SettingsConfigDict(
        case_sensitive=False,
        extra="ignore",
        env_ignore_empty=True,
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
    )

    # URL de la base: PostgreSQL en production, SQLite local si rien n'est configure.
    database_url: str = os.getenv(
        "DATABASE_URL_OVERRIDE",
        os.getenv("DATABASE_URL", "sqlite:///./smartfarm.db"),
    )

    # Parametres JWT: signature du token, algorithme et duree d'expiration.
    secret_key: str = os.getenv("SECRET_KEY", "CHANGE_ME_DEV_ONLY")
    algorithm: str = os.getenv("ALGORITHM", "HS256")
    access_token_expire_minutes: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

    # Parametres MQTT: broker local ou cloud, port, compte et TLS si connexion securisee.
    mqtt_enabled: bool = _env_bool("MQTT_ENABLED", True)
    mqtt_broker: str = os.getenv("MQTT_BROKER", "localhost")
    mqtt_port: int = int(os.getenv("MQTT_PORT", "1883"))
    mqtt_username: Optional[str] = _env_optional("MQTT_USERNAME")
    mqtt_password: Optional[str] = _env_optional("MQTT_PASSWORD")
    mqtt_connect_timeout_seconds: float = float(os.getenv("MQTT_CONNECT_TIMEOUT_SECONDS", "5"))
    # MQTT_USE_TLS=True permet au backend Render de se connecter
    # a un broker cloud comme HiveMQ sur le port 8883.
    mqtt_use_tls: bool = _env_bool("MQTT_USE_TLS", False)
    weather_enabled: bool = _env_bool("WEATHER_ENABLED", True)

    # Parametres du serveur Uvicorn/FastAPI.
    server_host: str = os.getenv("SERVER_HOST", "0.0.0.0")
    server_port: int = int(os.getenv("SERVER_PORT", "8000"))
    debug: bool = False

    # Origines frontend autorisees a appeler l'API en local.
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Interrupteur general des notifications.
    notifications_enabled: bool = _env_bool("NOTIFICATIONS_ENABLED", True)

    # Configuration email: SMTP local/dev ou Brevo HTTPS en production.
    email_notifications_enabled: bool = _env_bool("EMAIL_NOTIFICATIONS_ENABLED", _email_notifications_default_enabled)
    smtp_host: Optional[str] = _smtp_host_raw or _smtp_host_fallback
    smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
    smtp_username: Optional[str] = _smtp_username_raw
    smtp_password: Optional[str] = _smtp_password_raw
    smtp_from_email: Optional[str] = _smtp_from_email_raw or _smtp_from_fallback
    smtp_use_tls: bool = _env_bool("SMTP_USE_TLS", True)
    smtp_use_ssl: bool = _env_bool("SMTP_USE_SSL", False)
    smtp_timeout_seconds: int = int(os.getenv("SMTP_TIMEOUT_SECONDS", "15"))
    # JURY: Brevo est utilise en production car Render free peut bloquer SMTP.
    # L'envoi passe par HTTPS, plus stable pour les codes email.
    brevo_api_key: Optional[str] = os.getenv("BREVO_API_KEY")
    brevo_sender_email: Optional[str] = os.getenv("BREVO_SENDER_EMAIL")
    brevo_sender_name: str = os.getenv("BREVO_SENDER_NAME", "AgroMind")

    # Canaux optionnels pour alertes SMS, WhatsApp et Telegram.
    sms_notifications_enabled: bool = _env_bool("SMS_NOTIFICATIONS_ENABLED", False)
    twilio_account_sid: Optional[str] = os.getenv("TWILIO_ACCOUNT_SID")
    twilio_auth_token: Optional[str] = os.getenv("TWILIO_AUTH_TOKEN")
    twilio_from_number: Optional[str] = os.getenv("TWILIO_FROM_NUMBER")
    twilio_sms_timeout_seconds: int = int(os.getenv("TWILIO_SMS_TIMEOUT_SECONDS", "15"))
    sms_default_country_code: str = os.getenv("SMS_DEFAULT_COUNTRY_CODE", "+216")
    fire_alert_phone: Optional[str] = os.getenv("FIRE_ALERT_PHONE")
    whatsapp_notifications_enabled: bool = _env_bool("WHATSAPP_NOTIFICATIONS_ENABLED", False)
    whatsapp_api_key: Optional[str] = os.getenv("WHATSAPP_API_KEY")
    whatsapp_alert_phone: Optional[str] = os.getenv("WHATSAPP_ALERT_PHONE")
    whatsapp_timeout_seconds: int = int(os.getenv("WHATSAPP_TIMEOUT_SECONDS", "15"))
    telegram_notifications_enabled: bool = _env_bool("TELEGRAM_NOTIFICATIONS_ENABLED", False)
    telegram_bot_token: Optional[str] = os.getenv("TELEGRAM_BOT_TOKEN")
    telegram_fire_alert_chat_id: Optional[str] = os.getenv("TELEGRAM_FIRE_ALERT_CHAT_ID")
    telegram_timeout_seconds: int = int(os.getenv("TELEGRAM_TIMEOUT_SECONDS", "15"))

    # Email de l'administrateur principal, configurable sans modifier le code.
    admin_email: Optional[str] = os.getenv("ADMIN_EMAIL")

    # Configuration du scan maladie: modele, labels, taille image et seuils de confiance.
    plant_disease_model_path: str = _env_optional("PLANT_DISEASE_MODEL_PATH") or _default_plant_model_path
    plant_disease_labels_path: str = _env_optional("PLANT_DISEASE_LABELS_PATH") or _default_plant_labels_path
    plant_disease_image_size: int = int(os.getenv("PLANT_DISEASE_IMAGE_SIZE", "224"))
    plant_disease_preprocess: str = os.getenv("PLANT_DISEASE_PREPROCESS", "mobilenet_v2")
    plant_disease_confidence_min: float = float(os.getenv("PLANT_DISEASE_CONFIDENCE_MIN", "70"))
    plant_disease_confidence_high: float = float(os.getenv("PLANT_DISEASE_CONFIDENCE_HIGH", "85"))
    plant_disease_min_probable_margin: float = float(os.getenv("PLANT_DISEASE_MIN_PROBABLE_MARGIN", "12"))
    plant_disease_leaf_green_min_ratio: float = float(os.getenv("PLANT_DISEASE_LEAF_GREEN_MIN_RATIO", "0.012"))
    plant_disease_leaf_sat_min_ratio: float = float(os.getenv("PLANT_DISEASE_LEAF_SAT_MIN_RATIO", "0.08"))
    plant_disease_leaf_component_min_ratio: float = float(os.getenv("PLANT_DISEASE_LEAF_COMPONENT_MIN_RATIO", "0.008"))
    plant_disease_leaf_center_min_ratio: float = float(os.getenv("PLANT_DISEASE_LEAF_CENTER_MIN_RATIO", "0.007"))
    plant_disease_leaf_dominant_green_min_ratio: float = float(
        os.getenv("PLANT_DISEASE_LEAF_DOMINANT_GREEN_MIN_RATIO", "0.01")
    )
    plant_disease_leaf_center_dominant_green_min_ratio: float = float(
        os.getenv("PLANT_DISEASE_LEAF_CENTER_DOMINANT_GREEN_MIN_RATIO", "0.007")
    )
    plant_disease_leaf_exg_min_ratio: float = float(os.getenv("PLANT_DISEASE_LEAF_EXG_MIN_RATIO", "0.012"))
    plant_disease_leaf_center_exg_min_ratio: float = float(os.getenv("PLANT_DISEASE_LEAF_CENTER_EXG_MIN_RATIO", "0.008"))
    plant_disease_leaf_hard_green_floor: float = float(os.getenv("PLANT_DISEASE_LEAF_HARD_GREEN_FLOOR", "0.004"))
    plant_disease_leaf_hard_dominant_green_floor: float = float(
        os.getenv("PLANT_DISEASE_LEAF_HARD_DOMINANT_GREEN_FLOOR", "0.004")
    )
    plant_disease_leaf_hard_exg_floor: float = float(os.getenv("PLANT_DISEASE_LEAF_HARD_EXG_FLOOR", "0.006"))
    plant_disease_debug_log: bool = _env_bool("PLANT_DISEASE_DEBUG_LOG", False)
    plant_disease_preload_on_startup: bool = _env_bool("PLANT_DISEASE_PRELOAD_ON_STARTUP", True)

    # Convertit DEBUG=yes/dev/true en True et DEBUG=prod/false/no en False.
    @field_validator("debug", mode="before")
    @classmethod
    # JURY-FUNC: Transforme/formate les donnees pour: parse debug flag.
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

    # Accepte CORS_ORIGINS sous forme de liste ou de chaine separee par des virgules.
    @field_validator("cors_origins", mode="before")
    @classmethod
    # JURY-FUNC: Transforme/formate les donnees pour: parse cors origins.
    def parse_cors_origins(cls, value):
        if value is None:
            return []
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        if isinstance(value, list):
            return value
        raise ValueError("Unsupported CORS_ORIGINS value")


# Objet global importe par le reste du backend: from app.config import settings.
settings = Settings()
if os.getenv("DATABASE_URL_OVERRIDE"):
    settings.database_url = os.getenv("DATABASE_URL_OVERRIDE")



