from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app import models, schemas, database
from typing import List

router = APIRouter(tags=["Farms"])


@router.get("/user/{user_id}")
def get_user_farms(user_id: int, db: Session = Depends(database.get_db)):
    """Get all farms for a user"""
    farms = db.query(models.Farm).filter(models.Farm.user_id == user_id).all()
    return [schemas.FarmResponse.from_orm(farm) for farm in farms]


@router.get("/{farm_id}")
def get_farm(farm_id: int, db: Session = Depends(database.get_db)):
    """Get a specific farm with all its zones"""
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    return schemas.FarmResponse.from_orm(farm)


@router.post("")
def create_farm(farm_data: schemas.FarmCreate, user_id: int, db: Session = Depends(database.get_db)):
    """Create a new farm for a user"""
    # Verify user exists
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    try:
        new_farm = models.Farm(
            user_id=user_id,
            farm_name=farm_data.farm_name,
            location=farm_data.location,
            soil_type=farm_data.soil_type,
            total_surface=farm_data.total_surface
        )
        db.add(new_farm)
        db.commit()
        db.refresh(new_farm)
        return {"status": "success", "farm": schemas.FarmResponse.from_orm(new_farm)}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error creating farm: {str(e)}")


@router.put("/{farm_id}")
def update_farm(farm_id: int, farm_data: schemas.FarmCreate, db: Session = Depends(database.get_db)):
    """Update a farm"""
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    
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
def delete_farm(farm_id: int, db: Session = Depends(database.get_db)):
    """Delete a farm (cascades to zones and nodes)"""
    farm = db.query(models.Farm).filter(models.Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    
    try:
        db.delete(farm)
        db.commit()
        return {"status": "success", "message": "Farm deleted"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error deleting farm: {str(e)}")
