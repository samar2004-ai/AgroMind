import sys
import os

# Add the back/smartfarm directory to sys.path
sys.path.append(os.path.join(os.getcwd(), 'back', 'smartfarm'))

from app import models, database

db = next(database.get_db())
count = db.query(models.Measurement).count()
print(f"Total measurements in DB: {count}")

if count > 0:
    latest = db.query(models.Measurement).order_by(models.Measurement.timestamp.desc()).first()
    print(f"Latest measurement:")
    print(f" - ID: {latest.id}")
    print(f" - Zone ID: {latest.zone_id}")
    print(f" - Node ID: {latest.node_id}")
    print(f" - Timestamp: {latest.timestamp}")
db.close()
