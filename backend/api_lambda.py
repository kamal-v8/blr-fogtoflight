"""API Gateway HTTP API Lambda for BLR FogToFlight."""

from __future__ import annotations

import decimal
import json
import os
import re
import uuid
from typing import Any

from shared import (
    CORRIDORS,
    NEIGHBORHOODS,
    build_replay_snapshot,
    build_synthetic_baseline,
    compute_staleness,
    compute_trip_plan,
    fetch_all_points,
    now_ist,
)

TABLE_NAME = os.environ.get("TABLE_NAME", "")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_LOCAL_CACHE: dict[str, Any] = {}


def _cors_headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    }


def _resp(status: int, body: dict[str, Any]) -> dict[str, Any]:
    return {"statusCode": status, "headers": _cors_headers(), "body": json.dumps(body)}


def _to_ddb(value: Any) -> Any:
    if isinstance(value, float):
        return decimal.Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_ddb(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_to_ddb(v) for v in value]
    return value


def _from_ddb(value: Any) -> Any:
    if isinstance(value, decimal.Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, dict):
        return {k: _from_ddb(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_ddb(v) for v in value]
    return value


def _get_table():
    if not TABLE_NAME:
        return None
    import boto3

    return boto3.resource("dynamodb").Table(TABLE_NAME)


def _load_snapshot(mode: str = "live") -> dict[str, Any]:
    if mode in ("fog_surge", "rain_spike"):
        return build_replay_snapshot(mode)

    table = _get_table()
    if table is not None:
        try:
            item = table.get_item(Key={"pk": "WEATHER#LATEST", "sk": "SNAPSHOT"}).get("Item")
            if item and "snapshot" in item:
                snap = _from_ddb(item["snapshot"])
                stale = compute_staleness(snap.get("fetched_at", ""))
                if stale["staleness_minutes"] <= 45:
                    return snap
        except Exception as exc:
            print(f"DynamoDB read failed: {exc}")

    if table is None and "snapshot" in _LOCAL_CACHE:
        cached = _LOCAL_CACHE["snapshot"]
        if compute_staleness(cached.get("fetched_at", ""))["staleness_minutes"] <= 10:
            return cached

    try:
        snap = fetch_all_points(timeout_sec=5.5)
        if table is not None:
            table.put_item(
                Item=_to_ddb(
                    {
                        "pk": "WEATHER#LATEST",
                        "sk": "SNAPSHOT",
                        "snapshot": snap,
                        "updated_at": now_ist().isoformat(),
                        "status": "live",
                    }
                )
            )
        else:
            _LOCAL_CACHE["snapshot"] = snap
        return snap
    except Exception as exc:
        print(f"Live fetch failed: {exc}")
        return build_synthetic_baseline()


def _parse_body(event: dict[str, Any]) -> dict[str, Any]:
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        import base64

        raw = base64.b64decode(raw).decode("utf-8")
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {}


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    rc = event.get("requestContext") or {}
    http = rc.get("http") or {}
    method = (http.get("method") or event.get("httpMethod") or "GET").upper()
    path = http.get("path") or event.get("path") or "/"

    if method == "OPTIONS":
        return _resp(200, {"ok": True})

    qs = event.get("queryStringParameters") or {}

    if method == "GET" and path.endswith("/health"):
        snap = _load_snapshot("live")
        return _resp(
            200,
            {
                "ok": True,
                "service": "blr-fogtoflight-api",
                "aws_region": os.environ.get("AWS_REGION", "local"),
                "table_configured": bool(TABLE_NAME),
                "sns_configured": bool(SNS_TOPIC_ARN),
                "weather_source": snap.get("source"),
                "fetched_at": snap.get("fetched_at"),
                "staleness": compute_staleness(snap.get("fetched_at", "")),
                "server_time_ist": now_ist().isoformat(),
            },
        )

    if method == "GET" and path.endswith("/meta"):
        return _resp(
            200,
            {
                "neighborhoods": NEIGHBORHOODS,
                "corridors": list(CORRIDORS.values()),
                "modes": [
                    {"id": "live", "label": "Live Forecast (Open-Meteo)"},
                    {"id": "fog_surge", "label": "Replay: Dec 12 Fog Surge (90m vis)"},
                    {"id": "rain_spike", "label": "Replay: Heavy BLR Rain (14 mm/hr)"},
                ],
            },
        )

    if method == "GET" and path.endswith("/plan"):
        origin_id = qs.get("origin", "koramangala")
        flight_time = qs.get("flightTime") or ""
        flight_type = qs.get("flightType", "domestic")
        checked_bag = qs.get("checkedBag", "true").lower() != "false"
        mode = qs.get("mode", "live")
        snap = _load_snapshot(mode)
        plan = compute_trip_plan(
            snap,
            origin_id=origin_id,
            flight_time_iso=flight_time,
            flight_type=flight_type if flight_type in ("domestic", "international") else "domestic",
            checked_bag=checked_bag,
        )
        plan["mode"] = mode
        return _resp(200, plan)

    if method == "POST" and path.endswith("/alerts"):
        body = _parse_body(event)
        email = str(body.get("email", "")).strip().lower()
        if not EMAIL_RE.match(email):
            return _resp(400, {"error": "Enter a valid email address for SNS alerts."})

        origin_id = str(body.get("origin_id", "koramangala"))
        flight_time_iso = str(body.get("flight_time_iso", ""))
        flight_type = str(body.get("flight_type", "domestic"))
        mode = str(body.get("mode", "live"))
        threshold = max(20, min(95, int(body.get("risk_threshold", 55))))
        send_test = bool(body.get("send_test", True))

        sub_id = str(uuid.uuid4())[:8]
        table = _get_table()
        if table is not None:
            table.put_item(
                Item=_to_ddb(
                    {
                        "pk": "ALERT#SUB",
                        "sk": f"{now_ist().strftime('%Y%m%d%H%M%S')}#{sub_id}",
                        "id": sub_id,
                        "email": email,
                        "origin_id": origin_id,
                        "flight_time_iso": flight_time_iso,
                        "flight_type": flight_type,
                        "risk_threshold": threshold,
                        "active": True,
                        "created_at": now_ist().isoformat(),
                    }
                )
            )

        sns_status = "not_configured"
        if SNS_TOPIC_ARN:
            import boto3

            sns = boto3.client("sns")
            try:
                sns.subscribe(TopicArn=SNS_TOPIC_ARN, Protocol="email", Endpoint=email)
                sns_status = "confirmation_sent"
                if send_test:
                    plan = compute_trip_plan(
                        _load_snapshot(mode),
                        origin_id=origin_id,
                        flight_time_iso=flight_time_iso,
                        flight_type=flight_type,
                    )
                    sns.publish(
                        TopicArn=SNS_TOPIC_ARN,
                        Subject=f"BLR FogToFlight Alert Active ({plan['overall']['risk_level'].upper()} {plan['overall']['risk_score']}/100)",
                        Message=(
                            f"Alert subscribed for {email} (ref {sub_id}).\n"
                            f"{plan['overall']['headline']}\n"
                            f"Recommended Corridor: {plan['recommended_corridor']['name']}\n"
                            f"Leave By: {plan['recommended_corridor']['leave_by_display']} ({plan['recommended_corridor']['leave_by_date']})\n"
                            f"Mode: {mode}"
                        ),
                    )
            except Exception as exc:
                sns_status = f"error: {exc}"

        return _resp(
            201,
            {
                "ok": True,
                "id": sub_id,
                "email": email,
                "risk_threshold": threshold,
                "sns_status": sns_status,
                "message": (
                    "Saved to DynamoDB and sent AWS SNS email confirmation. Check your inbox (and spam) to confirm."
                    if sns_status == "confirmation_sent"
                    else "Alert preference saved locally (connect AWS SNS topic for live email delivery)."
                ),
            },
        )

    return _resp(404, {"error": f"Route not found: {method} {path}"})
