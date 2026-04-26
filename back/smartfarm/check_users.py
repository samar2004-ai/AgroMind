import sys
import os

# Add the back/smartfarm directory to sys.path
sys.path.append(os.path.join(os.getcwd(), 'back', 'smartfarm'))

from app import models, database

db = next(database.get_db())
users = db.query(models.User).all()

if not users:
    print("No users found in database.")
else:
    print(f"Found {len(users)} users:")
    for user in users:
        print(f" - {user.email}")
db.close()
