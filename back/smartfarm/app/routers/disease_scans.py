from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.config import settings
from app.security import get_current_user
from app.services.plant_disease_service import PlantDiseaseService

router = APIRouter(prefix="/api/disease-scans", tags=["Disease Scans"])

# Business thresholds for scan quality
SCAN_CONFIDENCE_MIN = float(getattr(settings, "plant_disease_confidence_min", 70.0))
SCAN_CONFIDENCE_HIGH = float(getattr(settings, "plant_disease_confidence_high", 85.0))
UNKNOWN_DISEASE_KEYS = {
    "unknown",
    "inconnu",
    "unknown_non_leaf",
    "non_leaf",
    "not_leaf",
    "no_leaf",
    "pas_feuille",
    "hors_domaine",
    "background",
}


def _is_admin(user: models.User) -> bool:
    return str(user.role or "").lower() == "admin"


def _validate_month_key(month: str) -> str:
    try:
        datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM") from exc
    return month


def _month_bounds(month_key: str) -> tuple[datetime, datetime]:
    start = datetime.strptime(month_key, "%Y-%m")
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start, end


def _normalize_confidence(raw: float) -> float:
    value = float(raw)
    if 0 <= value <= 1:
        value *= 100
    if value < 0 or value > 100:
        raise HTTPException(status_code=400, detail="confidence must be between 0 and 100.")
    return round(value, 2)


def _normalize_disease_key(name: str) -> str:
    return str(name or "").strip().lower().replace("-", "_").replace(" ", "_")


def _is_unknown_disease(name: str) -> bool:
    return _normalize_disease_key(name) in UNKNOWN_DISEASE_KEYS


def _resolve_zone_and_farm_for_create(
    db: Session,
    current_user: models.User,
    zone_id: int,
    farm_id: int | None,
) -> tuple[models.Zone, models.Farm]:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found.")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found.")

    if farm_id is not None and int(farm_id) != int(farm.id):
        raise HTTPException(status_code=400, detail="farm_id does not match zone_id.")

    if not _is_admin(current_user) and int(farm.user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Access denied.")

    return zone, farm


def _resolve_scope_access(
    db: Session,
    current_user: models.User,
    farm_id: int | None,
    zone_id: int | None,
) -> tuple[str, int]:
    if (farm_id is None and zone_id is None) or (farm_id is not None and zone_id is not None):
        raise HTTPException(status_code=400, detail="Provide exactly one of farm_id or zone_id.")

    if farm_id is not None:
        farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found.")
        if not _is_admin(current_user) and int(farm.user_id) != int(current_user.id):
            raise HTTPException(status_code=403, detail="Access denied.")
        return "farm", int(farm_id)

    zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found.")
    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found.")
    if not _is_admin(current_user) and int(farm.user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Access denied.")
    return "zone", int(zone_id)


@router.post("/predict-image")
async def predict_disease_from_image(
    image: UploadFile = File(...),
    current_user: models.User = Depends(get_current_user),
):
    _ = current_user

    if not image:
        raise HTTPException(status_code=400, detail="Image requise.")

    filename = str(image.filename or "").lower()
    allowed_ext = (".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif")
    if filename and not filename.endswith(allowed_ext):
        raise HTTPException(status_code=400, detail="Format image invalide.")

    data = await image.read()
    if not data:
        raise HTTPException(status_code=400, detail="Image vide.")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image trop lourde (max 10MB).")

    return PlantDiseaseService.predict_from_bytes(data)


@router.post("/", response_model=schemas.DiseaseScanResponse)
def create_disease_scan(
    payload: schemas.DiseaseScanCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    zone, farm = _resolve_zone_and_farm_for_create(db, current_user, payload.zone_id, payload.farm_id)

    predicted_disease = str(payload.predicted_disease or "").strip()
    if not predicted_disease:
        raise HTTPException(status_code=400, detail="predicted_disease is required.")
    confidence_value = _normalize_confidence(payload.confidence)

    # Farmer-side safeguard: low confidence / invalid image should not be saved as final disease.
    if not _is_admin(current_user):
        if _is_unknown_disease(predicted_disease):
            raise HTTPException(
                status_code=422,
                detail="Image non valide: aucune feuille exploitable detectee. Reprends une photo nette de la feuille.",
            )
        if confidence_value < SCAN_CONFIDENCE_MIN:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Confiance trop faible ({confidence_value}%). "
                    f"Minimum requis: {int(SCAN_CONFIDENCE_MIN)}% pour enregistrer le scan."
                ),
            )

    top3_json = None
    if payload.top3:
        top3_json = []
        for item in payload.top3[:3]:
            item_name = str(item.name or "").strip()
            if not item_name:
                continue
            top3_json.append(
                {
                    "name": item_name,
                    "confidence": _normalize_confidence(item.confidence),
                }
            )

    scan = models.DiseaseScan(
        farmer_id=current_user.id,
        farm_id=farm.id,
        zone_id=zone.id,
        image_url=str(payload.image_url or "").strip() or None,
        image_name=str(payload.image_name or "").strip() or None,
        predicted_disease=predicted_disease,
        confidence=confidence_value,
        top3_json=top3_json,
        recommended_action=str(payload.recommended_action or "").strip() or None,
        source=str(payload.source or "manual_scan").strip()[:50] or "manual_scan",
        confirmed=payload.confirmed,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    return schemas.DiseaseScanResponse(
        id=scan.id,
        farmer_id=scan.farmer_id,
        farm_id=scan.farm_id,
        farm_name=farm.farm_name,
        zone_id=scan.zone_id,
        zone_name=zone.name,
        image_url=scan.image_url,
        image_name=scan.image_name,
        predicted_disease=scan.predicted_disease,
        confidence=scan.confidence,
        top3_json=scan.top3_json,
        recommended_action=scan.recommended_action,
        source=scan.source,
        confirmed=scan.confirmed,
        created_at=scan.created_at,
    )


@router.get("/monthly-summary", response_model=schemas.DiseaseScanMonthlySummaryResponse)
def get_monthly_scan_summary(
    month: str = Query(..., description="Format YYYY-MM"),
    farm_id: int | None = Query(None),
    zone_id: int | None = Query(None),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    scope_type, scope_id = _resolve_scope_access(db, current_user, farm_id, zone_id)
    month_key = _validate_month_key(month)
    month_start, month_end = _month_bounds(month_key)

    query = db.query(models.DiseaseScan).filter(
        models.DiseaseScan.created_at >= month_start,
        models.DiseaseScan.created_at < month_end,
    )

    if scope_type == "farm":
        query = query.filter(models.DiseaseScan.farm_id == scope_id)
    else:
        query = query.filter(models.DiseaseScan.zone_id == scope_id)

    scans = query.order_by(models.DiseaseScan.created_at.desc()).all()

    if not scans:
        return schemas.DiseaseScanMonthlySummaryResponse(
            month=month_key,
            farm_id=farm_id if scope_type == "farm" else None,
            zone_id=zone_id if scope_type == "zone" else None,
            scans_count=0,
            avg_confidence=0,
            high_confidence_count=0,
            medium_confidence_count=0,
            low_confidence_count=0,
            top_diseases=[],
        )

    confidences = [float(item.confidence or 0) for item in scans]
    avg_conf = round(sum(confidences) / len(confidences), 1) if confidences else 0
    high_count = sum(1 for c in confidences if c >= SCAN_CONFIDENCE_HIGH)
    medium_count = sum(1 for c in confidences if SCAN_CONFIDENCE_MIN <= c < SCAN_CONFIDENCE_HIGH)
    low_count = sum(1 for c in confidences if c < SCAN_CONFIDENCE_MIN)

    disease_stats = {}
    for scan in scans:
        key = str(scan.predicted_disease or "").strip().lower()
        if not key:
            key = "inconnu"
        if key not in disease_stats:
            disease_stats[key] = {"count": 0, "sum_conf": 0.0}
        disease_stats[key]["count"] += 1
        disease_stats[key]["sum_conf"] += float(scan.confidence or 0)

    top_diseases = sorted(
        (
            {
                "name": name,
                "scans": values["count"],
                "avg_confidence": round(values["sum_conf"] / values["count"], 1),
            }
            for name, values in disease_stats.items()
        ),
        key=lambda item: item["scans"],
        reverse=True,
    )[:5]

    return schemas.DiseaseScanMonthlySummaryResponse(
        month=month_key,
        farm_id=farm_id if scope_type == "farm" else None,
        zone_id=zone_id if scope_type == "zone" else None,
        scans_count=len(scans),
        avg_confidence=avg_conf,
        high_confidence_count=high_count,
        medium_confidence_count=medium_count,
        low_confidence_count=low_count,
        top_diseases=top_diseases,
    )
