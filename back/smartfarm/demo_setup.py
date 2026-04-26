"""
Bootstrap minimal demo data for AgroMind.

Creates (idempotent):
- demo user
- one farm
- two zones
"""

from app.database import Base, SessionLocal, engine
from app.models import Farm, User, Zone
from app.security import hash_password

DEMO_EMAIL = "demo@agromind.tn"
DEMO_PASSWORD = "Demo123456"
DEMO_NAME = "Demo Farmer"
DEMO_FARM_NAME = "Smart Demo Farm"
DEMO_LOCATION = "Tunis"
DEMO_SOIL_TYPE = "Loamy"


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == DEMO_EMAIL).first()
        if not user:
            user = User(
                email=DEMO_EMAIL,
                full_name=DEMO_NAME,
                hashed_password=hash_password(DEMO_PASSWORD),
                role="farmer",
            )
            db.add(user)
            db.flush()

        farm = db.query(Farm).filter(Farm.user_id == user.id).first()
        if not farm:
            farm = Farm(
                user_id=user.id,
                farm_name=DEMO_FARM_NAME,
                location=DEMO_LOCATION,
                soil_type=DEMO_SOIL_TYPE,
                total_surface=5.0,
            )
            db.add(farm)
            db.flush()

        existing_zone_names = {z.name for z in db.query(Zone).filter(Zone.farm_id == farm.id).all()}
        zones_to_create = [
            ("Zone 1", "Tomato", 2.5),
            ("Zone 2", "Lettuce", 2.5),
        ]
        for zone_name, culture_type, surface in zones_to_create:
            if zone_name not in existing_zone_names:
                db.add(
                    Zone(
                        farm_id=farm.id,
                        name=zone_name,
                        culture_type=culture_type,
                        surface=surface,
                        gps_lat=36.8065,
                        gps_lng=10.1815,
                    )
                )

        db.commit()

        zones = db.query(Zone).filter(Zone.farm_id == farm.id).order_by(Zone.id.asc()).all()
        print("DEMO_SETUP_OK")
        print(f"email={DEMO_EMAIL}")
        print(f"password={DEMO_PASSWORD}")
        print(f"user_id={user.id}")
        print(f"farm_id={farm.id}")
        print(f"zones={[z.id for z in zones]}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
