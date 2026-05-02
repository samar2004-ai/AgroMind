"""
Pre-demo healthcheck for AgroMind.
Runs a compact set of integration checks and prints PASS/FAIL/WARN.
Exit code:
  0 = all critical checks passed
  1 = at least one critical check failed
"""

from __future__ import annotations

import sys
import uuid
from dataclasses import dataclass
from typing import Callable

from fastapi import HTTPException
from sqlalchemy import inspect

from app.database import SessionLocal, engine
from app.models import Alert, Farm, Measurement, Node, Prediction, User
from app.routers.auth import register
from app.schemas import UserCreate
from app.services import ai_service, node_health_service


@dataclass
class CheckResult:
    name: str
    status: str  # PASS | WARN | FAIL
    details: str


def run_check(name: str, fn: Callable[[], CheckResult]) -> CheckResult:
    try:
        result = fn()
        return result
    except Exception as exc:  # pragma: no cover - defensive
        return CheckResult(name=name, status="FAIL", details=f"Exception: {exc}")


def check_imports() -> CheckResult:
    _ = ai_service.DEFAULT_ZONE_CONFIG
    _ = node_health_service.OFFLINE_TIMEOUT_MINUTES
    return CheckResult("Imports", "PASS", "Core modules import correctly.")


def check_farm_schema_columns() -> CheckResult:
    inspector = inspect(engine)
    columns = {c["name"] for c in inspector.get_columns("farms")}
    required = {"gps_lat", "gps_lng", "location_source", "location_updated_at"}
    missing = sorted(required - columns)
    if missing:
        return CheckResult("Farm schema", "FAIL", f"Missing columns: {missing}")
    return CheckResult("Farm schema", "PASS", "GPS columns exist on farms table.")


def check_gps_farm_exists() -> CheckResult:
    db = SessionLocal()
    try:
        farm = (
            db.query(Farm)
            .filter(Farm.gps_lat != None, Farm.gps_lng != None)  # noqa: E711
            .first()
        )
        if not farm:
            return CheckResult("GPS data", "WARN", "No farm currently has GPS coordinates.")
        return CheckResult(
            "GPS data",
            "PASS",
            f"Farm #{farm.id} has GPS ({farm.gps_lat}, {farm.gps_lng}) source={farm.location_source}.",
        )
    finally:
        db.close()


def check_counts() -> CheckResult:
    db = SessionLocal()
    try:
        users = db.query(User).count()
        farms = db.query(Farm).count()
        nodes = db.query(Node).count()
        measurements = db.query(Measurement).count()
        alerts = db.query(Alert).count()
        predictions = db.query(Prediction).count()
        if users == 0 or farms == 0:
            return CheckResult(
                "Data counts",
                "FAIL",
                f"users={users}, farms={farms}, nodes={nodes}, measurements={measurements}, alerts={alerts}, predictions={predictions}",
            )
        if nodes == 0:
            return CheckResult(
                "Data counts",
                "WARN",
                f"users={users}, farms={farms}, nodes={nodes}. Add at least one node for live demo.",
            )
        return CheckResult(
            "Data counts",
            "PASS",
            f"users={users}, farms={farms}, nodes={nodes}, measurements={measurements}, alerts={alerts}, predictions={predictions}",
        )
    finally:
        db.close()


def check_register_requires_gps() -> CheckResult:
    db = SessionLocal()
    email = f"nogps_{uuid.uuid4().hex[:8]}@example.com"
    try:
        payload = UserCreate(
            firstName="No",
            lastName="Gps",
            email=email,
            password="Aa!12345",
            phone=f"+216{uuid.uuid4().int % 10**8:08d}",
            farmName="NoGpsFarm",
            location=None,
            gpsLat=None,
            gpsLng=None,
            locationSource=None,
            soilType="Limoneux",
            cropTypes=["Tomate"],
            totalSurface=1.0,
            numZones=1,
            zones=[],
        )
        register(payload, db)
        return CheckResult("Register GPS rule", "FAIL", "Register succeeded without GPS but should fail.")
    except HTTPException as exc:
        if exc.status_code == 400:
            return CheckResult("Register GPS rule", "PASS", "Register correctly rejects missing GPS.")
        return CheckResult("Register GPS rule", "FAIL", f"Unexpected HTTP {exc.status_code}: {exc.detail}")
    finally:
        db.close()


def check_register_persists_gps() -> CheckResult:
    db = SessionLocal()
    email = f"gps_{uuid.uuid4().hex[:8]}@example.com"
    phone = f"+216{uuid.uuid4().int % 10**8:08d}"
    created_user_id = None
    created_farm_id = None
    try:
        payload = UserCreate(
            firstName="Yes",
            lastName="Gps",
            email=email,
            password="Aa!12345",
            phone=phone,
            farmName="GpsFarm",
            location=None,
            gpsLat=36.8,
            gpsLng=10.18,
            locationSource="web_init",
            soilType="Limoneux",
            cropTypes=["Tomate"],
            totalSurface=1.0,
            numZones=1,
            zones=[],
        )
        register(payload, db)
        user = db.query(User).filter(User.email == email).first()
        if not user:
            return CheckResult("Register GPS persist", "FAIL", "User not found after register.")
        farm = db.query(Farm).filter(Farm.user_id == user.id).first()
        if not farm:
            return CheckResult("Register GPS persist", "FAIL", "Farm not found after register.")
        created_user_id = user.id
        created_farm_id = farm.id

        if farm.gps_lat is None or farm.gps_lng is None:
            return CheckResult("Register GPS persist", "FAIL", "Farm created without GPS.")
        return CheckResult(
            "Register GPS persist",
            "PASS",
            f"GPS saved ({farm.gps_lat}, {farm.gps_lng}) source={farm.location_source}.",
        )
    finally:
        # cleanup test data
        try:
            if created_farm_id is not None:
                farm = db.query(Farm).filter(Farm.id == created_farm_id).first()
                if farm:
                    db.delete(farm)
            if created_user_id is not None:
                user = db.query(User).filter(User.id == created_user_id).first()
                if user:
                    db.delete(user)
            db.commit()
        except Exception:
            db.rollback()
        db.close()


def main() -> int:
    checks = [
        ("Imports", check_imports),
        ("Farm schema", check_farm_schema_columns),
        ("GPS data", check_gps_farm_exists),
        ("Data counts", check_counts),
        ("Register GPS rule", check_register_requires_gps),
        ("Register GPS persist", check_register_persists_gps),
    ]

    results: list[CheckResult] = [run_check(name, fn) for name, fn in checks]

    print("=== AgroMind Pre-Demo Healthcheck ===")
    for r in results:
        print(f"[{r.status}] {r.name}: {r.details}")

    has_fail = any(r.status == "FAIL" for r in results)
    if has_fail:
        print("\nResult: FAILED")
        return 1
    print("\nResult: OK (no critical failures)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
