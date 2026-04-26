from app.database import SessionLocal
from app.models import Measurement
from sqlalchemy import desc

if __name__ == '__main__':
    db = SessionLocal()
    try:
        rows = db.query(Measurement).order_by(desc(Measurement.id)).limit(20).all()
        if not rows:
            print('No measurements in DB')
        else:
            for r in rows:
                print(r.id, r.node_id, r.zone_id, r.temp_air, r.hum_air, r.hum_sol, r.temp_sol, r.ec_sol, r.light_lux, r.air_quality_ppm, r.timestamp)
    finally:
        db.close()
