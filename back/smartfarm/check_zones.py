import sys
import os

# Add the back/smartfarm directory to sys.path
sys.path.append(os.path.join(os.getcwd(), 'back', 'smartfarm'))

from app import models, database

db = next(database.get_db())
zones = db.query(models.Zone).all()

if not zones:
    print("No zones found in database.")
else:
    print(f"Found {len(zones)} zones:")
    for zone in zones:
        print(f" - ID: {zone.id}, Name: {zone.name}")
db.close()
