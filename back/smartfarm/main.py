import logging
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.config import settings
from app.database import Base, engine

# Import models so SQLAlchemy metadata includes all model classes before create_all
import app.models  # ensures all models (including Alert) are registered

from app.routers import auth, farms, measurements, nodes, zones, alerts, recommendations, requests, disease_scans
from app.services.mqtt_service import start_mqtt_client, stop_mqtt_client
from app.services.node_health_service import start_node_health_monitor, stop_node_health_monitor
from app.services.plant_disease_service import PlantDiseaseService

logger = logging.getLogger(__name__)

app = FastAPI(title="Smart Farm API")
BASE_DIR = Path(__file__).resolve().parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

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

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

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


@app.get("/")
def root():
    return {"message": "Server is up and routes are mounted!"}


mqtt_client_instance = None
node_health_monitor_thread = None


def _ensure_schema_migrations():
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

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


@app.on_event("startup")
def startup_event():
    global mqtt_client_instance, node_health_monitor_thread
    try:
        Base.metadata.create_all(bind=engine)
        _ensure_schema_migrations()
        logger.info("Database schema ensured successfully")
    except Exception as exc:
        # Keep API process alive so operators can start DB container then retry requests.
        logger.error("Database initialization failed at startup: %s", exc, exc_info=True)

    if settings.plant_disease_preload_on_startup:
        try:
            PlantDiseaseService._load_once()
            logger.info("Plant disease model preloaded at startup")
        except Exception as exc:
            logger.warning("Plant disease preload skipped: %s", exc)

    mqtt_client_instance = start_mqtt_client()
    node_health_monitor_thread = start_node_health_monitor()


@app.on_event("shutdown")
def shutdown_event():
    global mqtt_client_instance
    stop_mqtt_client(mqtt_client_instance)
    stop_node_health_monitor()


if __name__ == "__main__":
    uvicorn.run("main:app", host=settings.server_host, port=settings.server_port, reload=settings.debug)
