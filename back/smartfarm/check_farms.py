import sys
import os

# Add the back/smartfarm directory to sys.path
sys.path.append(os.path.join(os.getcwd(), 'back', 'smartfarm'))

from app import models, database

db = next(database.get_db())
farms = db.query(models.Farm).all()

if not farms:
    print("No farms found in database.")
else:
    print(f"Found {len(farms)} farms:")
    for farm in farms:
        print(f" - ID: {farm.id}, Name: {farm.farm_name}, User ID: {farm.user_id}")
db.close()
