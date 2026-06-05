"""JURY-OVERVIEW
File: C:/Users/samar/OneDrive/Desktop/AgroMind/back/smartfarm/app/routers/disease_scans.py
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
"""

from datetime import datetime
import re
import unicodedata
import os
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, Form, Request
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.config import settings
from app.security import get_current_user
from app.services.plant_disease_service import PlantDiseaseService

router = APIRouter(prefix="/api/disease-scans", tags=["Disease Scans"])
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DISEASE_SCAN_UPLOAD_DIR = PROJECT_ROOT / "uploads" / "disease_scans"
DISEASE_SCAN_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Business thresholds for scan quality
SCAN_CONFIDENCE_MIN = float(getattr(settings, "plant_disease_confidence_min", 70.0))
SCAN_CONFIDENCE_HIGH = float(getattr(settings, "plant_disease_confidence_high", 85.0))
SCAN_AUTO_SAVE_CONFIDENCE = float(os.getenv("SCAN_AUTO_SAVE_CONFIDENCE", "85"))
DEMO_RELAXED_SCAN_SAVE = str(os.getenv("DEMO_RELAXED_SCAN_SAVE", "0")).strip().lower() in {"1", "true", "yes", "on"}
DEMO_SCAN_MIN_CONFIDENCE = float(os.getenv("DEMO_SCAN_MIN_CONFIDENCE", "15"))
DEMO_DISABLE_ZONE_CROP_GUARD = str(os.getenv("DEMO_DISABLE_ZONE_CROP_GUARD", "0")).strip().lower() in {"1", "true", "yes", "on"}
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
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"}
CONTENT_TYPE_TO_EXT = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/bmp": ".bmp",
    "image/gif": ".gif",
}

CROP_ALIASES: dict[str, tuple[str, ...]] = {
    "tomato": ("tomate", "tomato"),
    "potato": ("pomme de terre", "pommedeterre", "potato"),
    "grape": ("vigne", "raisin", "grape"),
    "apple": ("pommier", "pomme", "apple"),
    "pepper": ("poivron", "piment", "pepper"),
    "olive": ("olivier", "olive", "zitoun"),
    "lettuce": ("laitue", "lettuce"),
}


# JURY: Helper role: true si l'utilisateur courant est administrateur.
def _is_admin(user: models.User) -> bool:
    return str(user.role or "").lower() == "admin"


# JURY: Determine l'extension image valide via nom fichier ou content-type.
def _resolve_image_extension(filename: str | None, content_type: str | None) -> str:
    suffix = Path(str(filename or "")).suffix.lower()
    if suffix in ALLOWED_IMAGE_EXTENSIONS:
        return suffix
    type_key = str(content_type or "").strip().lower()
    return CONTENT_TYPE_TO_EXT.get(type_key, ".jpg")


# JURY: Stocke physiquement l'image du scan avec nom unique et traceable.
def _store_scan_image(data: bytes, original_name: str | None, content_type: str | None) -> str:
    extension = _resolve_image_extension(original_name, content_type)
    stamped_name = f"scan_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{uuid4().hex[:12]}{extension}"
    target_path = DISEASE_SCAN_UPLOAD_DIR / stamped_name
    target_path.write_bytes(data)
    return stamped_name


# JURY: Construit l'URL publique de l'image enregistree.
def _build_scan_image_url(request: Request, image_name: str) -> str:
    return f"{str(request.base_url).rstrip('/')}/uploads/disease_scans/{image_name}"


# JURY: Valide le format `YYYY-MM` des requetes de synthese mensuelle.
def _validate_month_key(month: str) -> str:
    try:
        datetime.strptime(month, "%Y-%m")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM") from exc
    return month


# JURY: Convertit `YYYY-MM` en bornes datetime [debut, fin) pour filtrage SQL.
def _month_bounds(month_key: str) -> tuple[datetime, datetime]:
    start = datetime.strptime(month_key, "%Y-%m")
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start, end


# JURY: Normalise la confiance en pourcentage [0..100], avec validation stricte.
def _normalize_confidence(raw: float) -> float:
    value = float(raw)
    if 0 <= value <= 1:
        value *= 100
    if value < 0 or value > 100:
        raise HTTPException(status_code=400, detail="confidence must be between 0 and 100.")
    return round(value, 2)


# JURY: Uniformise la cle maladie pour comparaison et regles metier.
def _normalize_disease_key(name: str) -> str:
    return str(name or "").strip().lower().replace("-", "_").replace(" ", "_")


# JURY: Fonction metier `_is_unknown_disease` utilisee dans le workflow API.
def _is_unknown_disease(name: str) -> bool:
    return _normalize_disease_key(name) in UNKNOWN_DISEASE_KEYS


# JURY: Normalise top3 prediction vers un JSON compact pour persistence.
def _build_top3_json(raw_top3) -> list[dict] | None:
    if not isinstance(raw_top3, list):
        return None
    top3_json: list[dict] = []
    for item in raw_top3[:3]:
        if not isinstance(item, dict):
            continue
        item_name = str(item.get("name") or item.get("class_name") or "").strip()
        if not item_name:
            continue
        raw_conf = item.get("confidence", 0)
        try:
            item_conf = _normalize_confidence(float(raw_conf))
        except Exception:
            item_conf = 0.0
        top3_json.append({"name": item_name, "confidence": item_conf})
    return top3_json or None


# JURY: Transforme les donnees pour rendre `_normalize_text` stable et reutilisable.
def _normalize_text(value: str | None) -> str:
    text = str(value or "").strip().lower()
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^a-z0-9\s_]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


# JURY: Detecte la culture cible (tomato/potato/...) a partir de textes libres.
def _infer_crop_bucket(value: str | None) -> str | None:
    text = _normalize_text(value)
    if not text:
        return None

    normalized_text = text.replace(" ", "")
    for crop_bucket, aliases in CROP_ALIASES.items():
        for alias in aliases:
            alias_norm = _normalize_text(alias)
            if not alias_norm:
                continue
            if alias_norm in text or alias_norm.replace(" ", "") in normalized_text:
                return crop_bucket
    return None


# JURY: Verifie acces utilisateur et recupere la zone utilisee pour le scan.
def _resolve_zone_for_predict(
    db: Session,
    current_user: models.User,
    zone_id: int,
) -> models.Zone:
    zone = db.query(models.Zone).filter(models.Zone.id == zone_id, models.Zone.is_active == True).first()  # noqa: E712
    if not zone:
        raise HTTPException(status_code=404, detail="Zone introuvable.")

    farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Ferme introuvable.")
    if not _is_admin(current_user) and int(farm.user_id) != int(current_user.id):
        raise HTTPException(status_code=403, detail="Acces refuse.")
    return zone


# JURY: Bloque les predictions incoherentes avec la culture reelle de la zone.
def _apply_zone_crop_guard(prediction: dict, zone: models.Zone) -> dict:
    expected_crop = _infer_crop_bucket(zone.culture_type)
    if not expected_crop:
        return prediction

    predicted_crop = _infer_crop_bucket(
        str(prediction.get("class_name") or "")
        + " "
        + str(prediction.get("disease") or "")
        + " "
        + str(prediction.get("disease_key") or "")
    )
    if not predicted_crop:
        return prediction

    if predicted_crop == expected_crop:
        return prediction

    zone_crop_label = str(zone.culture_type or "la culture de cette zone")
    return {
        "status": "success",
        "class_id": -1,
        "class_name": None,
        "disease": "Image non valide (hors culture de la zone)",
        "disease_key": "unknown_non_leaf",
        "confidence": 0.0,
        "description": "--",
        "treatment": (
            f"Zone {zone.name}: prends une photo de feuille correspondant a la culture '{zone_crop_label}'."
        ),
        "recommended_action": (
            f"Recadrer une feuille de la culture '{zone_crop_label}' puis relancer le scan."
        ),
        "verdict": "non_concluant",
        "can_save": False,
        "message": (
            f"Photo refusee: le resultat detecte ne correspond pas a la culture de la zone ({zone_crop_label})."
        ),
        "top3": [],
    }


# JURY: Fonction metier `_extract_candidate_crop` utilisee dans le workflow API.
def _extract_candidate_crop(candidate: dict) -> str | None:
    return _infer_crop_bucket(
        str(candidate.get("class_name") or "")
        + " "
        + str(candidate.get("name") or "")
        + " "
        + str(candidate.get("disease_key") or "")
    )


# JURY: Traduit confiance + classe en verdict metier (probable/a_verifier/non_concluant).
def _build_predict_verdict(disease_key: str, confidence: float) -> tuple[str, bool, str]:
    key = _normalize_disease_key(disease_key)
    if key in UNKNOWN_DISEASE_KEYS:
        return (
            "non_concluant",
            False,
            "Image non valide: aucune feuille exploitable detectee.",
        )
    if confidence < SCAN_CONFIDENCE_MIN:
        return (
            "non_concluant",
            False,
            (
                f"Confiance faible ({round(confidence, 2)}%). "
                "Resultat non concluant: reprendre la photo plus proche et plus nette."
            ),
        )
    if confidence < SCAN_CONFIDENCE_HIGH:
        return (
            "a_verifier",
            False,
            (
                f"Confiance moyenne ({round(confidence, 2)}%). "
                "Resultat a verifier avant action."
            ),
        )
    return (
        "probable",
        True,
        "Diagnostic probable.",
    )


# JURY: Fonction metier `_apply_zone_crop_preference` utilisee dans le workflow API.
def _apply_zone_crop_preference(prediction: dict, zone: models.Zone) -> dict:
    expected_crop = _infer_crop_bucket(zone.culture_type)
    if not expected_crop:
        return prediction

    top3 = prediction.get("top3")
    if not isinstance(top3, list) or not top3:
        return prediction

    current_crop = _infer_crop_bucket(
        str(prediction.get("class_name") or "")
        + " "
        + str(prediction.get("disease") or "")
        + " "
        + str(prediction.get("disease_key") or "")
    )
    if current_crop == expected_crop:
        return prediction

    primary_conf = float(prediction.get("confidence") or 0.0)
    matching_candidate = None
    for candidate in top3:
        if not isinstance(candidate, dict):
            continue
        if _extract_candidate_crop(candidate) != expected_crop:
            continue
        matching_candidate = candidate
        break

    if not matching_candidate:
        return prediction

    match_conf = float(matching_candidate.get("confidence") or 0.0)
    # Only rerank when the zone-compatible candidate is close enough.
    if primary_conf > 0 and match_conf < max(20.0, primary_conf - 18.0):
        return prediction

    patched = dict(prediction)
    class_id = matching_candidate.get("class_id")
    if class_id is not None:
        try:
            patched["class_id"] = int(class_id)
        except (TypeError, ValueError):
            pass

    disease_name = str(matching_candidate.get("name") or prediction.get("disease") or "").strip()
    if disease_name:
        patched["disease"] = disease_name
    patched["class_name"] = matching_candidate.get("class_name") or prediction.get("class_name")
    patched["disease_key"] = _normalize_disease_key(
        matching_candidate.get("disease_key") or disease_name or prediction.get("disease_key")
    )
    patched["confidence"] = round(match_conf, 2)
    patched["description"] = matching_candidate.get("description") or prediction.get("description") or "--"
    patched["treatment"] = matching_candidate.get("treatment") or prediction.get("treatment") or "--"
    patched["recommended_action"] = patched["treatment"]
    verdict, can_save, message = _build_predict_verdict(patched["disease_key"], patched["confidence"])
    patched["verdict"] = verdict
    patched["can_save"] = can_save
    patched["message"] = message
    patched["zone_crop_adjusted"] = True
    return patched


# JURY: Fonction metier `_resolve_zone_and_farm_for_create` utilisee dans le workflow API.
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


# JURY: Fonction metier `_resolve_scope_access` utilisee dans le workflow API.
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
    request: Request,
    image: UploadFile = File(...),
    zone_id: int | None = Form(None),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    if not image:
        raise HTTPException(status_code=400, detail="Image requise.")

    filename = str(image.filename or "").lower()
    if filename and Path(filename).suffix.lower() not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Format image invalide.")

    data = await image.read()
    if not data:
        raise HTTPException(status_code=400, detail="Image vide.")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image trop lourde (max 10MB).")

    try:
        saved_image_name = _store_scan_image(data, image.filename, image.content_type)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Echec sauvegarde image: {exc}") from exc

    saved_image_url = _build_scan_image_url(request, saved_image_name)

    prediction = PlantDiseaseService.predict_from_bytes(data)
    zone = None
    if zone_id is not None:
        zone = _resolve_zone_for_predict(db, current_user, int(zone_id))
        prediction = _apply_zone_crop_preference(prediction, zone)
        if not DEMO_DISABLE_ZONE_CROP_GUARD:
            prediction = _apply_zone_crop_guard(prediction, zone)
    prediction = dict(prediction or {})
    prediction["image_url"] = saved_image_url
    prediction["image_name"] = saved_image_name
    prediction["uploaded"] = True

    # Auto-save high-confidence scans for farmers (draft mode: confirmed=False).
    try:
        confidence_value = _normalize_confidence(float(prediction.get("confidence") or 0))
    except Exception:
        confidence_value = 0.0

    predicted_disease = str(prediction.get("disease") or prediction.get("disease_key") or "").strip()
    auto_save_eligible = (
        (not _is_admin(current_user))
        and (zone is not None)
        and bool(predicted_disease)
        and (not _is_unknown_disease(predicted_disease))
        and (confidence_value >= SCAN_AUTO_SAVE_CONFIDENCE)
    )

    if auto_save_eligible:
        existing_auto = (
            db.query(models.DiseaseScan)
            .filter(
                models.DiseaseScan.farmer_id == current_user.id,
                models.DiseaseScan.zone_id == zone.id,
                models.DiseaseScan.image_name == saved_image_name,
            )
            .order_by(models.DiseaseScan.id.desc())
            .first()
        )
        if existing_auto:
            prediction["auto_saved"] = True
            prediction["auto_saved_scan_id"] = existing_auto.id
        else:
            auto_scan = models.DiseaseScan(
                farmer_id=current_user.id,
                farm_id=zone.farm_id,
                zone_id=zone.id,
                image_url=saved_image_url,
                image_name=saved_image_name,
                predicted_disease=predicted_disease,
                confidence=confidence_value,
                top3_json=_build_top3_json(prediction.get("top3")),
                recommended_action=str(
                    prediction.get("recommended_action") or prediction.get("treatment") or ""
                ).strip()
                or None,
                source="auto_scan",
                confirmed=False,
            )
            db.add(auto_scan)
            db.commit()
            db.refresh(auto_scan)
            prediction["auto_saved"] = True
            prediction["auto_saved_scan_id"] = auto_scan.id

    return prediction


@router.post("/", response_model=schemas.DiseaseScanResponse)
# JURY: Persiste un scan IA (image + prediction + contexte ferme/zone) avec controles metier.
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

    # Farmer-side safeguard: only high-confidence scans are storable.
    if not _is_admin(current_user):
        if _is_unknown_disease(predicted_disease):
            raise HTTPException(
                status_code=422,
                detail="Image non valide: aucune feuille exploitable detectee. Reprends une photo nette de la feuille.",
            )
        min_required = DEMO_SCAN_MIN_CONFIDENCE if DEMO_RELAXED_SCAN_SAVE else SCAN_CONFIDENCE_HIGH
        if confidence_value < min_required:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"Confiance trop faible ({confidence_value}%). "
                    f"Minimum requis: {int(min_required)}% pour enregistrer le scan."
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

    # Upgrade existing auto-saved draft if the same image is manually saved.
    image_name = str(payload.image_name or "").strip() or None
    existing_auto = None
    if image_name:
        existing_auto = (
            db.query(models.DiseaseScan)
            .filter(
                models.DiseaseScan.farmer_id == current_user.id,
                models.DiseaseScan.farm_id == farm.id,
                models.DiseaseScan.zone_id == zone.id,
                models.DiseaseScan.image_name == image_name,
            )
            .order_by(models.DiseaseScan.id.desc())
            .first()
        )
    if existing_auto:
        existing_auto.image_url = str(payload.image_url or "").strip() or existing_auto.image_url
        existing_auto.predicted_disease = predicted_disease
        existing_auto.confidence = confidence_value
        existing_auto.top3_json = top3_json
        existing_auto.recommended_action = str(payload.recommended_action or "").strip() or existing_auto.recommended_action
        existing_auto.source = str(payload.source or "manual_scan").strip()[:50] or "manual_scan"
        existing_auto.confirmed = payload.confirmed if payload.confirmed is not None else True
        db.commit()
        db.refresh(existing_auto)
        return schemas.DiseaseScanResponse(
            id=existing_auto.id,
            farmer_id=existing_auto.farmer_id,
            farm_id=existing_auto.farm_id,
            farm_name=farm.farm_name,
            zone_id=existing_auto.zone_id,
            zone_name=zone.name,
            image_url=existing_auto.image_url,
            image_name=existing_auto.image_name,
            predicted_disease=existing_auto.predicted_disease,
            confidence=existing_auto.confidence,
            top3_json=existing_auto.top3_json,
            recommended_action=existing_auto.recommended_action,
            source=existing_auto.source,
            confirmed=existing_auto.confirmed,
            created_at=existing_auto.created_at,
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


@router.get("/history", response_model=list[schemas.DiseaseScanResponse])
# JURY: Retourne l'historique des scans maladies (filtrable par ferme/zone).
def get_scan_history(
    farm_id: int | None = Query(None),
    zone_id: int | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.DiseaseScan)

    if zone_id is not None:
        zone = db.query(models.Zone).filter(models.Zone.id == zone_id).first()
        if not zone:
            raise HTTPException(status_code=404, detail="Zone not found.")
        farm = db.query(models.Farm).filter(models.Farm.id == zone.farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found.")
        if not _is_admin(current_user) and int(farm.user_id) != int(current_user.id):
            raise HTTPException(status_code=403, detail="Access denied.")
        query = query.filter(models.DiseaseScan.zone_id == int(zone_id))
    elif farm_id is not None:
        farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found.")
        if not _is_admin(current_user) and int(farm.user_id) != int(current_user.id):
            raise HTTPException(status_code=403, detail="Access denied.")
        query = query.filter(models.DiseaseScan.farm_id == int(farm_id))
    elif not _is_admin(current_user):
        # Farmer default scope: only his/her scans.
        user_farm_ids = [farm.id for farm in db.query(models.Farm).filter(models.Farm.user_id == current_user.id).all()]
        if not user_farm_ids:
            return []
        query = query.filter(models.DiseaseScan.farm_id.in_(user_farm_ids))

    scans = query.order_by(models.DiseaseScan.created_at.desc()).limit(limit).all()
    responses: list[schemas.DiseaseScanResponse] = []
    for scan in scans:
        responses.append(
            schemas.DiseaseScanResponse(
                id=scan.id,
                farmer_id=scan.farmer_id,
                farm_id=scan.farm_id,
                farm_name=scan.farm.farm_name if scan.farm else None,
                zone_id=scan.zone_id,
                zone_name=scan.zone.name if scan.zone else None,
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
        )
    return responses


@router.get("/monthly-summary", response_model=schemas.DiseaseScanMonthlySummaryResponse)
# JURY: Retourne la synthese mensuelle des scans maladies pour dashboard/rapport.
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



