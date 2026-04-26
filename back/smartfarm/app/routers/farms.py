from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app import database, models, schemas
from app.security import get_current_user

router = APIRouter(tags=["Farms"])


def _get_farm_or_404(db: Session, farm_id: int) -> models.Farm:
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    return farm


def _ensure_farm_access(current_user: models.User, farm: models.Farm):
    if farm.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


@router.get("/user/{user_id}")
def get_user_farms(
    user_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    if user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    farms = db.query(models.Farm).filter(models.Farm.user_id == user_id).all()
    return [schemas.FarmResponse.from_orm(farm) for farm in farms]


@router.get("/{farm_id}")
def get_farm(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)
    return schemas.FarmResponse.from_orm(farm)


@router.post("")
def create_farm(
    farm_data: schemas.FarmCreate,
    user_id: int | None = None,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    target_user_id = current_user.id
    if user_id is not None and user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    user = db.query(models.User).filter(models.User.id == target_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    try:
        new_farm = models.Farm(
            user_id=target_user_id,
            farm_name=farm_data.farm_name,
            location=farm_data.location,
            soil_type=farm_data.soil_type,
            total_surface=farm_data.total_surface,
        )
        db.add(new_farm)
        db.commit()
        db.refresh(new_farm)
        return {"status": "success", "farm": schemas.FarmResponse.from_orm(new_farm)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating farm: {str(e)}")


@router.put("/{farm_id}")
def update_farm(
    farm_id: int,
    farm_data: schemas.FarmCreate,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)

    try:
        farm.farm_name = farm_data.farm_name
        farm.location = farm_data.location
        farm.soil_type = farm_data.soil_type
        farm.total_surface = farm_data.total_surface
        db.commit()
        db.refresh(farm)
        return {"status": "success", "farm": schemas.FarmResponse.from_orm(farm)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error updating farm: {str(e)}")


@router.delete("/{farm_id}")
def delete_farm(
    farm_id: int,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(get_current_user),
):
    farm = _get_farm_or_404(db, farm_id)
    _ensure_farm_access(current_user, farm)

    try:
        db.delete(farm)
        db.commit()
        return {"status": "success", "message": "Farm deleted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error deleting farm: {str(e)}")
