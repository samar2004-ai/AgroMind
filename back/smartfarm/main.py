import logging
from contextlib import asynccontextmanager
from pathlib import Path

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s:%(name)s:%(message)s",
)

# Imports framework: FastAPI cree l'API, Uvicorn la lance, CORS autorise le front.
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

# Imports internes: configuration globale et connexion base de donnees.
from app.config import settings
from app.database import Base, engine

# Import models so SQLAlchemy metadata includes all model classes before create_all
import app.models  # ensures all models (including Alert) are registered

# Routers = fichiers qui contiennent les endpoints par domaine metier.
from app.routers import auth, farms, measurements, nodes, zones, alerts, recommendations, requests, disease_scans

# Services lances en arriere-plan au demarrage du backend.
from app.services.mqtt_service import start_mqtt_client, stop_mqtt_client
from app.services.node_health_service import start_node_health_monitor, stop_node_health_monitor
from app.services.plant_disease_service import PlantDiseaseService

logger = logging.getLogger(__name__)

# Variables globales pour garder les references des services background.
mqtt_client_instance = None
node_health_monitor_thread = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    startup_event()
    try:
        yield
    finally:
        shutdown_event()


# Creation de l'application FastAPI principale.
app = FastAPI(title="Smart Farm API", lifespan=lifespan)

# Dossier racine du backend et dossier ou seront stockees les images uploadees.
BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

# CORS autorise le frontend web/mobile a appeler l'API depuis certaines adresses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=(
        r"^https?://("
        r"localhost|"
        r"127\.0\.0\.1|"
        r"192\.168\.\d{1,3}\.\d{1,3}|"
        r"10\.\d{1,3}\.\d{1,3}\.\d{1,3}|"
        r"172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}"
        r")(:\d+)?$"
    ),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rend les fichiers du dossier uploads accessibles via l'URL /uploads/...
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# Branchement des routers: prefix + route du router = endpoint final.
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(farms.router, prefix="/api/farms", tags=["Farms"])
app.include_router(zones.router, prefix="/api/zones", tags=["Zones"])
app.include_router(nodes.router, prefix="/api/nodes", tags=["Nodes"])
app.include_router(measurements.router, prefix="/api/measurements", tags=["Measurements"])
app.include_router(alerts.router)
app.include_router(recommendations.router)
app.include_router(recommendations.reports_router)
app.include_router(disease_scans.router)
app.include_router(requests.router)
app.include_router(requests.admin_router)


# Endpoint simple pour verifier que le serveur backend est demarre.
@app.get("/")
def root():
    return {"message": "Server is up and routes are mounted!"}


# Ajoute certaines colonnes manquantes si la base existe deja avec une ancienne structure.
def _ensure_schema_migrations():
    # Inspector lit la structure actuelle de la base sans modifier les donnees.
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

    # Migration additive pour la table zones.
    if "zones" in tables:
        zone_cols = {c["name"] for c in inspector.get_columns("zones")}
        migrations = []
        if "is_active" not in zone_cols:
            migrations.append("ALTER TABLE zones ADD COLUMN is_active BOOLEAN DEFAULT TRUE")
        if "deleted_at" not in zone_cols:
            migrations.append("ALTER TABLE zones ADD COLUMN deleted_at TIMESTAMP NULL")
        if "soil_type_override" not in zone_cols:
            migrations.append("ALTER TABLE zones ADD COLUMN soil_type_override VARCHAR(100) NULL")
        if "culture_justification" not in zone_cols:
            migrations.append("ALTER TABLE zones ADD COLUMN culture_justification TEXT NULL")

        with engine.begin() as conn:
            for sql in migrations:
                conn.execute(text(sql))

    # Migration additive pour la table farms.
    if "farms" in tables:
        farm_cols = {c["name"] for c in inspector.get_columns("farms")}
        farm_migrations = []
        if "gps_lat" not in farm_cols:
            farm_migrations.append("ALTER TABLE farms ADD COLUMN gps_lat DOUBLE PRECISION NULL")
        if "gps_lng" not in farm_cols:
            farm_migrations.append("ALTER TABLE farms ADD COLUMN gps_lng DOUBLE PRECISION NULL")
        if "location_source" not in farm_cols:
            farm_migrations.append("ALTER TABLE farms ADD COLUMN location_source VARCHAR(50) NULL")
        if "location_updated_at" not in farm_cols:
            farm_migrations.append("ALTER TABLE farms ADD COLUMN location_updated_at TIMESTAMP NULL")

        with engine.begin() as conn:
            for sql in farm_migrations:
                conn.execute(text(sql))

    # Migration additive pour la table users.
    if "users" in tables:
        user_cols = {c["name"] for c in inspector.get_columns("users")}
        user_migrations = []
        if "account_status" not in user_cols:
            user_migrations.append("ALTER TABLE users ADD COLUMN account_status VARCHAR(50) DEFAULT 'active'")
        if "approved_at" not in user_cols:
            user_migrations.append("ALTER TABLE users ADD COLUMN approved_at TIMESTAMP NULL")
        if "installation_completed_at" not in user_cols:
            user_migrations.append("ALTER TABLE users ADD COLUMN installation_completed_at TIMESTAMP NULL")

        with engine.begin() as conn:
            for sql in user_migrations:
                conn.execute(text(sql))
            conn.execute(
                text("UPDATE users SET account_status = 'active' WHERE account_status IS NULL OR account_status = ''")
            )

    # Migration additive pour la table measurements.
    if "measurements" in tables:
        measurement_cols = {c["name"] for c in inspector.get_columns("measurements")}
        measurement_migrations = []
        if "air_gas_ppm" not in measurement_cols:
            measurement_migrations.append("ALTER TABLE measurements ADD COLUMN air_gas_ppm DOUBLE PRECISION NULL")
        if "mq135_raw" not in measurement_cols:
            measurement_migrations.append("ALTER TABLE measurements ADD COLUMN mq135_raw DOUBLE PRECISION NULL")

        with engine.begin() as conn:
            for sql in measurement_migrations:
                conn.execute(text(sql))

    # farm_change_logs table is created by SQLAlchemy metadata if missing.
    # Ensure add-only compatibility on existing tables is handled above.


# Fonction appelee automatiquement par le lifespan FastAPI au demarrage.
def startup_event():
    global mqtt_client_instance, node_health_monitor_thread
    try:
        # Cree les tables manquantes a partir des modeles SQLAlchemy.
        Base.metadata.create_all(bind=engine)
        # Complete les anciennes tables sans supprimer les donnees existantes.
        _ensure_schema_migrations()
        logger.info("Database schema ensured successfully")
    except Exception as exc:
        # Keep API process alive so operators can start DB container then retry requests.
        logger.error("Database initialization failed at startup: %s", exc, exc_info=True)

    # Precharge le modele IA maladie si l'option est activee.
    if settings.plant_disease_preload_on_startup:
        try:
            PlantDiseaseService._load_once()
            logger.info("Plant disease model preloaded at startup")
        except Exception as exc:
            preload_error = getattr(PlantDiseaseService, "_load_error", None) or str(exc)
            logger.warning("Plant disease preload skipped: %s", preload_error)

    # Lance l'ecoute MQTT et le monitoring des noeuds en arriere-plan.
    if settings.mqtt_enabled:
        mqtt_client_instance = start_mqtt_client()
    else:
        logger.info("MQTT client startup skipped because MQTT_ENABLED=False")
    node_health_monitor_thread = start_node_health_monitor()


# Fonction appelee automatiquement par le lifespan FastAPI a l'arret.
def shutdown_event():
    global mqtt_client_instance
    # Arrete proprement les services background.
    stop_mqtt_client(mqtt_client_instance)
    mqtt_client_instance = None
    stop_node_health_monitor()


# Permet de lancer le backend avec: python main.py
if __name__ == "__main__":
    uvicorn.run("main:app", host=settings.server_host, port=settings.server_port, reload=settings.debug)
