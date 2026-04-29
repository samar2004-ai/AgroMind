from datetime import datetime, timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from app import database, models, schemas
from app.security import get_current_user, get_optional_user

router = APIRouter(prefix="/alerts", tags=["Alerts"])
ACTIVE_ALERT_FRESHNESS_MINUTES = 15


def _ensure_zone_access(db: Session, current_user: models.User, zone_id: int):
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")


@router.get("/zone/{zone_id}", response_model=List[schemas.AlertResponse])
def get_alerts_for_zone(
    zone_id: int,
    include_resolved: bool = Query(False),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    _ensure_zone_access(db, current_user, zone_id)

    query = (
        db.query(models.Alert)
        .filter(models.Alert.zone_id == zone_id)
        .order_by(models.Alert.created_at.desc())
    )
    if not include_resolved:
        query = query.filter(models.Alert.resolved_at == None)

    return query.all()


@router.get("/summary/{zone_id}", response_model=schemas.AlertSummary)
def get_alerts_summary(zone_id: int, db: Session = Depends(database.get_db), current_user: models.User = Depends(get_current_user)):
    _ensure_zone_access(db, current_user, zone_id)

    total = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id).scalar() or 0
    high = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.criticality == 'high').scalar() or 0
    medium = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.criticality == 'medium').scalar() or 0
    low = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.criticality == 'low').scalar() or 0
    unresolved = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.resolved_at == None).scalar() or 0

    latest = (
        db.query(models.Alert)
        .filter(models.Alert.zone_id == zone_id)
        .order_by(models.Alert.created_at.desc())
        .first()
    )

    return schemas.AlertSummary(
        zone_id=zone_id,
        total_alerts=total,
        high_criticality=high,
        medium_criticality=medium,
        low_criticality=low,
        unresolved_alerts=unresolved,
        latest_alert=latest
    )


@router.get("/recent", response_model=List[schemas.AlertResponse])
def get_recent_alerts(
    limit: int = 50,
    include_resolved: bool = Query(False),
    db: Session = Depends(database.get_db),
    current_user: models.User | None = Depends(get_optional_user),
):
    query = db.query(models.Alert)

    if current_user is not None:
        query = (
            query.join(models.Zone, models.Alert.zone_id == models.Zone.id)
            .join(models.Farm, models.Zone.farm_id == models.Farm.id)
            .filter(models.Farm.user_id == current_user.id)
        )

    if not include_resolved:
        query = query.filter(models.Alert.resolved_at == None)

        # Show only active alerts tied to nodes that still report recent data.
        # This prevents stale unresolved alerts from old/replaced nodes.
        fresh_cutoff = datetime.utcnow() - timedelta(minutes=ACTIVE_ALERT_FRESHNESS_MINUTES)
        latest_node_measurement = (
            db.query(
                models.Measurement.node_id.label("node_id"),
                func.max(models.Measurement.timestamp).label("latest_ts"),
            )
            .group_by(models.Measurement.node_id)
            .subquery()
        )

        query = (
            query.outerjoin(
                latest_node_measurement,
                models.Alert.node_id == latest_node_measurement.c.node_id,
            )
            .filter(
                or_(
                    latest_node_measurement.c.latest_ts >= fresh_cutoff,
                    models.Alert.node_id == None,
                    models.Alert.created_at >= fresh_cutoff,
                )
            )
        )

    return query.order_by(models.Alert.created_at.desc()).limit(limit).all()
