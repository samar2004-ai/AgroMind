"""
Reset SmartFarm database data for clean test runs.

Usage:
  python reset_db.py --yes
  python reset_db.py --keep-users --yes
"""

from __future__ import annotations

import argparse
from sqlalchemy import text

from app.database import engine


ALL_TABLES = [
    "alerts",
    "predictions",
    "measurements",
    "nodes",
    "zones",
    "farms",
    "users",
]

KEEP_USERS_TABLES = [
    "alerts",
    "predictions",
    "measurements",
    "nodes",
    "zones",
    "farms",
]


def reset_tables(keep_users: bool) -> None:
    tables = KEEP_USERS_TABLES if keep_users else ALL_TABLES

    with engine.begin() as conn:
        conn.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
        for table in tables:
            conn.execute(text(f"TRUNCATE TABLE `{table}`"))
        conn.execute(text("SET FOREIGN_KEY_CHECKS = 1"))

    print("Database reset completed.")
    print(f"Truncated tables: {', '.join(tables)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset SmartFarm DB data.")
    parser.add_argument(
        "--keep-users",
        action="store_true",
        help="Keep users table and delete all farm/zone/node/measurement/alert data.",
    )
    parser.add_argument(
        "--yes",
        action="store_true",
        help="Required to execute reset.",
    )
    args = parser.parse_args()

    if not args.yes:
        print("Dry run only. Nothing changed.")
        print("Run with --yes to execute.")
        if args.keep_users:
            print("Mode: keep users")
            print(f"Would truncate: {', '.join(KEEP_USERS_TABLES)}")
        else:
            print("Mode: full reset")
            print(f"Would truncate: {', '.join(ALL_TABLES)}")
        return

    reset_tables(keep_users=args.keep_users)


if __name__ == "__main__":
    main()

