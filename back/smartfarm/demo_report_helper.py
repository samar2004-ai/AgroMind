"""
Prepare and verify monthly report inputs for demo.

What it does:
- Upsert monthly water counters (farm and/or zones)
- Print quick monthly summary (alerts/predictions) for report readiness
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone

from app.database import SessionLocal
from app.models import Alert, Farm, Measurement, MonthlyWaterEntry, Prediction, Zone


def _month_bounds(month_key: str) -> tuple[datetime, datetime]:
    start = datetime.strptime(month_key, "%Y-%m")
    if start.month == 12:
        end = start.replace(year=start.year + 1, month=1)
    else:
        end = start.replace(month=start.month + 1)
    return start, end


def _parse_int_csv(value: str | None) -> list[int]:
    if not value:
        return []
    out: list[int] = []
    for tok in value.split(","):
        tok = tok.strip()
        if not tok:
            continue
        out.append(int(tok))
    return out


def _upsert_monthly_water(
    db,
    scope_type: str,
    scope_id: int,
    month: str,
    start_level: float | None,
    end_level: float | None,
    added_volume: float | None,
) -> None:
    row = (
        db.query(MonthlyWaterEntry)
        .filter(
            MonthlyWaterEntry.scope_type == scope_type,
            MonthlyWaterEntry.scope_id == scope_id,
            MonthlyWaterEntry.month == month,
        )
        .first()
    )
    if row is None:
        row = MonthlyWaterEntry(
            scope_type=scope_type,
            scope_id=scope_id,
            month=month,
        )
        db.add(row)

    row.start_level = start_level
    row.end_level = end_level
    row.added_volume = added_volume


def main():
    parser = argparse.ArgumentParser(description="AgroMind report demo helper")
    parser.add_argument("--month", default=datetime.now(timezone.utc).strftime("%Y-%m"), help="Month key (YYYY-MM)")
    parser.add_argument("--farm-id", type=int, default=0, help="Farm ID (0 = first farm in DB)")
    parser.add_argument("--zone-ids", default="", help="Optional CSV zone IDs (default: all farm zones)")
    parser.add_argument("--apply-to", choices=["farm", "zones", "both", "none"], default="both")
    parser.add_argument("--start", type=float, default=8.0, help="Start level")
    parser.add_argument("--end", type=float, default=4.0, help="End level")
    parser.add_argument("--added", type=float, default=4.0, help="Added volume")
    args = parser.parse_args()

    try:
        month_start, month_end = _month_bounds(args.month)
    except ValueError as exc:
        raise SystemExit(f"Invalid --month format: {args.month}. Use YYYY-MM.") from exc

    db = SessionLocal()
    try:
        farm: Farm | None
        if args.farm_id:
            farm = db.query(Farm).filter(Farm.id == args.farm_id).first()
        else:
            farm = db.query(Farm).order_by(Farm.id.asc()).first()
        if not farm:
            raise SystemExit("No farm found in DB.")

        zone_ids = _parse_int_csv(args.zone_ids)
        if not zone_ids:
            zone_ids = [z.id for z in db.query(Zone).filter(Zone.farm_id == farm.id).all()]

        if args.apply_to in ("farm", "both"):
            _upsert_monthly_water(
                db=db,
                scope_type="farm",
                scope_id=farm.id,
                month=args.month,
                start_level=args.start,
                end_level=args.end,
                added_volume=args.added,
            )

        if args.apply_to in ("zones", "both"):
            for zid in zone_ids:
                _upsert_monthly_water(
                    db=db,
                    scope_type="zone",
                    scope_id=zid,
                    month=args.month,
                    start_level=args.start,
                    end_level=args.end,
                    added_volume=args.added,
                )
        db.commit()

        preds_q = (
            db.query(Prediction)
            .join(Measurement, Measurement.id == Prediction.measurement_id)
            .filter(
                Prediction.timestamp >= month_start,
                Prediction.timestamp < month_end,
            )
        )
        if zone_ids:
            preds_q = preds_q.filter(Measurement.zone_id.in_(zone_ids))
        preds = preds_q.count()
        alerts = (
            db.query(Alert)
            .filter(Alert.created_at >= month_start, Alert.created_at < month_end)
            .all()
        )
        by_crit = Counter((a.criticality or "unknown").lower() for a in alerts)
        by_param = Counter((a.parameter or "unknown").lower() for a in alerts)

        zone_name = {z.id: (z.name or f"Zone {z.id}") for z in db.query(Zone).filter(Zone.id.in_(zone_ids)).all()}
        zone_alerts: dict[int, int] = defaultdict(int)
        for a in alerts:
            if a.zone_id in zone_name:
                zone_alerts[a.zone_id] += 1

        print(f"[report-helper] farm_id={farm.id} farm_name={farm.farm_name} month={args.month}")
        print(f"[report-helper] zones={zone_ids}")
        print(f"[report-helper] water_counters apply_to={args.apply_to} start={args.start} end={args.end} added={args.added}")
        print(f"[report-helper] monthly alerts={len(alerts)} criticalities={dict(by_crit)}")
        print(f"[report-helper] top parameters={dict(by_param.most_common(6))}")
        print(f"[report-helper] predictions_in_month={preds}")
        for zid in zone_ids:
            print(f"  - {zone_name.get(zid, f'Zone {zid}')}: alerts={zone_alerts.get(zid, 0)}")

        print("[report-helper] Ready: open page 'Rapports mensuels' and generate/export HTML.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
