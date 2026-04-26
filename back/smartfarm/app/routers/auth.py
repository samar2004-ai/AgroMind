from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app import schemas, models, database
from app.security import hash_password, verify_password, create_access_token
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
        "fullName": user.full_name,
        "name": user.full_name,
        "role": user.role,
        "farm": farm_payload,
        "farmId": farm.id if farm else None,
        "farmName": farm.farm_name if farm else None,
    }


@router.post("/register")
def register(user_data: schemas.UserCreate, db: Session = Depends(database.get_db)):
    """Register a new user and create a default farm."""
    user_exists = db.query(models.User).filter(models.User.email == user_data.email).first()
    if user_exists:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email deja utilise")

    try:
        new_user = models.User(
            email=user_data.email,
            full_name=user_data.fullName,
            hashed_password=hash_password(user_data.password),
            role="farmer",
        )
        db.add(new_user)
        db.flush()

        default_farm = models.Farm(
            user_id=new_user.id,
            farm_name=user_data.farmName or "My Farm",
            location=user_data.location,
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
