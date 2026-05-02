from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app import schemas, models, database
from app.security import hash_password, verify_password, create_access_token, get_current_user
import datetime

router = APIRouter()


def _serialize_user(user, farm):
    farm_payload = {
        "id": farm.id if farm else None,
        "farmName": farm.farm_name if farm else None,
    } if farm else None

    return {
        "id": user.id,
        "email": user.email,
        "firstName": user.first_name,
        "lastName": user.last_name,
        "fullName": f"{user.first_name} {user.last_name}",
        "role": user.role,
        "farm": farm_payload,
        "farmId": farm.id if farm else None,
        "farmName": farm.farm_name if farm else None,
    }

@router.get("/check-phone/{phone}")
def check_phone(phone: str, db: Session = Depends(database.get_db)):
    """Check if a phone number already exists in the database."""
    # Ensure we normalize the phone number format if needed (e.g., removing + if stored without it)
    exists = db.query(models.User).filter(models.User.phone == phone).first() is not None
    return {"exists": exists}


@router.get("/check-email/{email}")
def check_email(email: str, db: Session = Depends(database.get_db)):
    """Check if an email already exists in the database."""
    exists = db.query(models.User).filter(models.User.email == email).first() is not None
    return {"exists": exists}


@router.post("/register")
def register(user_data: schemas.UserCreate, db: Session = Depends(database.get_db)):
    """Register a new user and create a default farm."""
    user_exists = db.query(models.User).filter(models.User.email == user_data.email).first()
    if user_exists:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email deja utilise")

    if user_data.phone:
        phone_exists = db.query(models.User).filter(models.User.phone == user_data.phone).first()
        if phone_exists:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Numero de telephone deja utilise")

    if user_data.gpsLat is None or user_data.gpsLng is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Localisation GPS initiale requise pour creer la ferme.",
        )

    # Optional GPS validation for initial farm localization
    if user_data.gpsLat is not None and not (-90 <= user_data.gpsLat <= 90):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Latitude invalide.")
    if user_data.gpsLng is not None and not (-180 <= user_data.gpsLng <= 180):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Longitude invalide.")

    try:
        new_user = models.User(
            email=user_data.email,
            first_name=user_data.firstName,
            last_name=user_data.lastName,
            hashed_password=hash_password(user_data.password),
            phone=user_data.phone,
            role="farmer",
        )
        db.add(new_user)
        db.flush()

        default_farm = models.Farm(
            user_id=new_user.id,
            farm_name=user_data.farmName or "My Farm",
            location=user_data.location,
            gps_lat=user_data.gpsLat,
            gps_lng=user_data.gpsLng,
            location_source=user_data.locationSource or ("web_init" if user_data.gpsLat is not None and user_data.gpsLng is not None else None),
            location_updated_at=datetime.datetime.utcnow() if user_data.gpsLat is not None and user_data.gpsLng is not None else None,
            soil_type=user_data.soilType,
            total_surface=user_data.totalSurface,
            created_at=datetime.datetime.utcnow(),
        )
        db.add(default_farm)
        db.flush()

        # Create zones if provided
        if user_data.zones:
            for z in user_data.zones:
                new_zone = models.Zone(
                    farm_id=default_farm.id,
                    name=z.name,
                    culture_type=z.culture,
                    surface=z.surface
                )
                db.add(new_zone)
        
        db.commit()
        db.refresh(new_user)

        return {
            "status": "success",
            "user": _serialize_user(new_user, default_farm),
        }
    except Exception as e:
        db.rollback()
        print(f"ERROR DB: {e}")
        raise HTTPException(status_code=500, detail="Erreur lors de la creation du compte")


@router.post("/login")
def login(user_credentials: schemas.UserLogin, db: Session = Depends(database.get_db)):
    user = db.query(models.User).filter(models.User.email == user_credentials.email).first()

    if not user:
        raise HTTPException(status_code=403, detail="Email ou mot de passe incorrect")

    if not verify_password(user_credentials.password, user.hashed_password):
        raise HTTPException(status_code=403, detail="Email ou mot de passe incorrect")

    access_token = create_access_token(data={"user_id": user.id})
    first_farm = db.query(models.Farm).filter(models.Farm.user_id == user.id).first()

    return {
        "status": "success",
        "access_token": access_token,
        "token_type": "bearer",
        "user": _serialize_user(user, first_farm),
    }


@router.post("/reauth")
def reauth(
    payload: schemas.ReauthRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    user = db.query(models.User).filter(models.User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable.")
    is_valid = verify_password(payload.password, user.hashed_password)
    return {"valid": bool(is_valid)}


@router.post("/change-password")
def change_password(
    payload: schemas.ChangePasswordRequest,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    user = db.query(models.User).filter(models.User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable.")

    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Mot de passe actuel incorrect.")

    if len(payload.new_password or "") < 6:
        raise HTTPException(status_code=400, detail="Le nouveau mot de passe doit contenir au moins 6 caracteres.")

    if verify_password(payload.new_password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Le nouveau mot de passe doit etre different de l ancien.")

    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"status": "success", "message": "Mot de passe mis a jour avec succes."}
