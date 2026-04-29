import logging

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.config import settings
from app.database import Base, engine

# Import models so SQLAlchemy metadata includes all model classes before create_all
import app.models  # ensures all models (including Alert) are registered

from app.routers import auth, farms, measurements, nodes, zones, alerts, recommendations
from app.services.mqtt_service import start_mqtt_client, stop_mqtt_client

logger = logging.getLogger(__name__)

app = FastAPI(title="Smart Farm API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(farms.router, prefix="/api/farms", tags=["Farms"])
app.include_router(zones.router, prefix="/api/zones", tags=["Zones"])
app.include_router(nodes.router, prefix="/api/nodes", tags=["Nodes"])
app.include_router(measurements.router, prefix="/api/measurements", tags=["Measurements"])
app.include_router(alerts.router)
app.include_router(recommendations.router)
app.include_router(recommendations.reports_router)


@app.get("/")
def root():
    return {"message": "Server is up and routes are mounted!"}


mqtt_client_instance = None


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

    # farm_change_logs table is created by SQLAlchemy metadata if missing.
    # Ensure add-only compatibility on existing tables is handled above.


@app.on_event("startup")
def startup_event():
    global mqtt_client_instance
    try:
        Base.metadata.create_all(bind=engine)
        _ensure_schema_migrations()
        logger.info("Database schema ensured successfully")
    except Exception as exc:
        # Keep API process alive so operators can start DB container then retry requests.
        logger.error("Database initialization failed at startup: %s", exc, exc_info=True)
    mqtt_client_instance = start_mqtt_client()


@app.on_event("shutdown")
def shutdown_event():
    global mqtt_client_instance
    stop_mqtt_client(mqtt_client_instance)


if __name__ == "__main__":
    uvicorn.run("main:app", host=settings.server_host, port=settings.server_port, reload=settings.debug)
