"""
List farms and zones for one user email.
Useful before running simulator with --zone-ids or --node-map.
"""

import argparse

from app.database import SessionLocal
from app.models import Farm, User, Zone


def main():
    parser = argparse.ArgumentParser(description="List zone IDs for a user email")
    parser.add_argument("--email", required=True, help="User email")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == args.email).first()
        if not user:
            print("USER_NOT_FOUND")
            return

        farms = db.query(Farm).filter(Farm.user_id == user.id).order_by(Farm.id.asc()).all()
        if not farms:
            print(f"user_id={user.id} has no farms")
            return

        print(f"user_id={user.id}")
        for farm in farms:
            print(f"farm_id={farm.id} farm_name={farm.farm_name}")
            zones = db.query(Zone).filter(Zone.farm_id == farm.id).order_by(Zone.id.asc()).all()
            for zone in zones:
                print(
                    f"  zone_id={zone.id} zone_name={zone.name} culture={zone.culture_type} surface={zone.surface}"
                )
    finally:
        db.close()


if __name__ == "__main__":
    main()
