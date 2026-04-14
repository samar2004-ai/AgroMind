from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc
from .. import models, schemas, database
from typing import List, Optional
from datetime import datetime

router = APIRouter(tags=["Measurements"])

# ──────────────────────────────────────────────────────────
# ✅ FIXED: /latest endpoint - returns most recent measurement
# ──────────────────────────────────────────────────────────
@router.get("/latest")
def get_latest_measurement(
    zone_id: Optional[int] = Query(None),
    db: Session = Depends(database.get_db)
):
    """
    Get the most recent measurement(s).

    - If zone_id provided: returns latest from that zone
    - If no zone_id: returns latest from all zones

    Returns fields in format matching frontend expectations.
    """
    try:
        query = db.query(models.Measurement).order_by(desc(models.Measurement.timestamp))

        if zone_id:
            query = query.filter(models.Measurement.zone_id == zone_id)

        latest = query.first()

        if not latest:
            return {"message": "No measurements available yet"}

        # ✅ Map database column names to frontend-friendly names
        return {
            "temperature": getattr(latest, 'temp_air', 0),
            "humidity": getattr(latest, 'hum_air', 0),
            "soilHumidity": getattr(latest, 'hum_sol', 0),
            "soilTemperature": getattr(latest, 'temp_sol', 0),
            "soilEC": getattr(latest, 'ec_sol', 0),
            "light": getattr(latest, 'light_lux', 0),
            "airQualityPPM": getattr(latest, 'air_quality_ppm', 0),
            "node_id": latest.node_id,
            "zone_id": latest.zone_id,
            "timestamp": latest.timestamp.isoformat() if latest.timestamp else None,
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error fetching latest measurement: {str(e)}"
        )


# ──────────────────────────────────────────────────────────
# Create a new measurement (ESP32 sends data)
# ──────────────────────────────────────────────────────────
@router.post("/")
def create_measurement(
    measurement: schemas.MeasurementCreate,
    db: Session = Depends(database.get_db)
):
    """Create a new measurement record from ESP32"""
    try:
        # Verify zone exists
        zone = db.query(models.Zone).filter(models.Zone.id == measurement.zone_id).first()
        if not zone:
            raise HTTPException(status_code=404, detail=f"Zone {measurement.zone_id} not found")

        # Verify node exists (if provided)
        if measurement.node_id:
            node = db.query(models.Node).filter(models.Node.node_id == measurement.node_id).first()
            if not node:
                raise HTTPException(status_code=404, detail=f"Node {measurement.node_id} not found")

        new_measurement = models.Measurement(
            temp_air=measurement.temperature,
            hum_air=measurement.humidity,
            hum_sol=measurement.soilHumidity,
            temp_sol=measurement.soilTemperature,
            ec_sol=measurement.soilEC,
            light_lux=measurement.light,
            air_quality_ppm=measurement.airQualityPPM,
            zone_id=measurement.zone_id,
            node_id=measurement.node_id,
            timestamp=datetime.utcnow()
        )
        db.add(new_measurement)
        db.commit()
        db.refresh(new_measurement)

        return {"status": "success", "measurement_id": new_measurement.id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating measurement: {str(e)}")


# ──────────────────────────────────────────────────────────
# Get measurements history for a zone
# ──────────────────────────────────────────────────────────
@router.get("/zone/{zone_id}")
def get_zone_measurements(
    zone_id: int,
    limit: int = Query(40, le=100),  # max 100 for safety
    db: Session = Depends(database.get_db)
):
    """Get recent measurements for a specific zone"""
    try:
        measurements = (
            db.query(models.Measurement)
            .filter(models.Measurement.zone_id == zone_id)
            .order_by(desc(models.Measurement.timestamp))
            .limit(limit)
            .all()
        )

        return [
            {
                "temperature": m.temp_air,
                "humidity": m.hum_air,
                "soilHumidity": m.hum_sol,
                "light": m.light_lux,
                "airQualityPPM": m.air_quality_ppm,
                "timestamp": m.timestamp.isoformat() if m.timestamp else None,
            }
            for m in reversed(measurements)  # oldest first
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching measurements: {str(e)}")


# ──────────────────────────────────────────────────────────
# Get measurements for a specific node
# ──────────────────────────────────────────────────────────
@router.get("/node/{node_id}")
def get_node_measurements(
    node_id: str,
    limit: int = Query(40, le=100),
    db: Session = Depends(database.get_db)
):
    """Get recent measurements from a specific node"""
    try:
        # Verify node exists
        node = db.query(models.Node).filter(models.Node.node_id == node_id).first()
        if not node:
            raise HTTPException(status_code=404, detail=f"Node {node_id} not found")

        measurements = (
            db.query(models.Measurement)
            .filter(models.Measurement.node_id == node_id)
            .order_by(desc(models.Measurement.timestamp))
            .limit(limit)
            .all()
        )

        return [
            {
                "temperature": m.temp_air,
                "humidity": m.hum_air,
                "soilHumidity": m.hum_sol,
                "light": m.light_lux,
                "airQualityPPM": m.air_quality_ppm,
                "timestamp": m.timestamp.isoformat() if m.timestamp else None,
            }
            for m in reversed(measurements)
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching node measurements: {str(e)}")


# ──────────────────────────────────────────────────────────
# Health check endpoint (for debugging)
# ──────────────────────────────────────────────────────────
@router.get("/health")
def health_check(db: Session = Depends(database.get_db)):
    """Check if measurements table is accessible"""
    try:
        count = db.query(models.Measurement).count()
        return {
            "status": "ok",
            "measurement_count": count,
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        return {
            "status": "error",
            "error": str(e),
            "timestamp": datetime.utcnow().isoformat()
        }