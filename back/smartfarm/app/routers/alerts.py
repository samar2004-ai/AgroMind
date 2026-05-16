"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/alerts.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from datetime import datetime, timedelta
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from app import database, models, schemas
from app.security import get_current_user, get_optional_user

router = APIRouter(prefix="/alerts", tags=["Alerts"])
# Fenetre de "fraicheur" pour considerer qu'un noeud remonte encore des donnees.
ACTIVE_ALERT_FRESHNESS_MINUTES = 15


# JURY-FUNC: Valide les preconditions/regles pour: ensure zone access.
def _ensure_zone_access(db: Session, current_user: models.User, zone_id: int):
    """
    Verifie que la zone existe et qu'elle appartient a l'utilisateur courant.
    Cette fonction centralise le controle d'autorisation pour eviter les fuites de donnees.
    """
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    if farm.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")


@router.get("/zone/{zone_id}", response_model=List[schemas.AlertResponse])
# JURY-FUNC: Recupere les donnees pour: get alerts for zone.
def get_alerts_for_zone(
    zone_id: int,
    include_resolved: bool = Query(False),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    # 1) Controle acces sur la zone demandee.
    _ensure_zone_access(db, current_user, zone_id)

    # 2) On recupere les alertes de la zone (plus recentes en premier).
    query = (
        db.query(models.Alert)
        .filter(models.Alert.zone_id == zone_id)
        .order_by(models.Alert.created_at.desc())
    )
    # 3) Par defaut, on masque les alertes deja resolues.
    if not include_resolved:
        query = query.filter(models.Alert.resolved_at == None)

    return query.all()


@router.get("/summary/{zone_id}", response_model=schemas.AlertSummary)
# JURY-FUNC: Recupere les donnees pour: get alerts summary.
def get_alerts_summary(zone_id: int, db: Session = Depends(database.get_db), current_user: models.User = Depends(get_current_user)):
    # Verification acces utilisateur -> zone.
    _ensure_zone_access(db, current_user, zone_id)

    # Agregations SQL: nombre total, par criticite, et non resolues.
    total = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id).scalar() or 0
    high = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.criticality == 'high').scalar() or 0
    medium = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.criticality == 'medium').scalar() or 0
    low = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.criticality == 'low').scalar() or 0
    unresolved = db.query(func.count(models.Alert.id)).filter(models.Alert.zone_id == zone_id, models.Alert.resolved_at == None).scalar() or 0

    # Derniere alerte (utile pour afficher "dernier incident").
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
# JURY-FUNC: Recupere les donnees pour: get recent alerts.
def get_recent_alerts(
    limit: int = 50,
    include_resolved: bool = Query(False),
    db: Session = Depends(database.get_db),
    current_user: models.User | None = Depends(get_optional_user),
):
    # Base query: alertes globales.
    query = db.query(models.Alert)
    technical_parameter = "sensor_status"

    # Si utilisateur connecte: limiter aux alertes de ses fermes.
    if current_user is not None:
        query = (
            query.join(models.Zone, models.Alert.zone_id == models.Zone.id)
            .join(models.Farm, models.Zone.farm_id == models.Farm.id)
            .filter(models.Farm.user_id == current_user.id)
        )
        role = str(current_user.role or "").strip().lower()
        if role == "admin":
            # Admin/technicien: alertes techniques uniquement.
            query = query.filter(models.Alert.parameter == technical_parameter)
        else:
            # Farmer: masquer les alertes purement techniques capteur/noeud.
            query = query.filter(or_(models.Alert.parameter != technical_parameter, models.Alert.parameter == None))

    if not include_resolved:
        # On ne garde que les alertes encore ouvertes.
        query = query.filter(models.Alert.resolved_at == None)

        # Filtre anti-bruit:
        # garder seulement les alertes liees a des noeuds "frais" (mesure recente),
        # pour eviter d'afficher des alertes anciennes de noeuds abandonnes/remplaces.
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
                    # Noeud actif recemment
                    latest_node_measurement.c.latest_ts >= fresh_cutoff,
                    # Alertes non liees a un noeud specifique (conservees)
                    models.Alert.node_id == None,
                    # Alertes tres recentes (conservees meme sans mesure noeud recente)
                    models.Alert.created_at >= fresh_cutoff,
                )
            )
        )

    # Reponse finale: recentes d'abord + limite configurable.
    return query.order_by(models.Alert.created_at.desc()).limit(limit).all()



