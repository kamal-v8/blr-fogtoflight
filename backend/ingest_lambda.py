"""EventBridge-scheduled AWS Lambda: ingests Open-Meteo weather into DynamoDB and triggers SNS alerts."""

from __future__ import annotations

import decimal
import json
import os
from typing import Any

import boto3

from shared import (
    build_synthetic_baseline,
    compute_trip_plan,
    fetch_all_points,
    now_ist,
)

TABLE_NAME = os.environ.get("TABLE_NAME", "")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")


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


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    ddb = boto3.resource("dynamodb")
    table = ddb.Table(TABLE_NAME)
    sns = boto3.client("sns") if SNS_TOPIC_ARN else None

    try:
        snapshot = fetch_all_points(timeout_sec=7.0)
        status = "live"
    except Exception as exc:
        print(f"Open-Meteo fetch failed, falling back to baseline: {exc}")
        snapshot = build_synthetic_baseline()
        status = "fallback"

    now_iso = now_ist().isoformat()
    # Store latest weather snapshot for fast reads + staleness audit
    table.put_item(
        Item=_to_ddb(
            {
                "pk": "WEATHER#LATEST",
                "sk": "SNAPSHOT",
                "snapshot": snapshot,
                "updated_at": now_iso,
                "status": status,
            }
        )
    )

    # Also keep compact hourly audit history (TTL 48h)
    table.put_item(
        Item=_to_ddb(
            {
                "pk": "WEATHER#LOG",
                "sk": now_iso,
                "source": snapshot["source"],
                "kia_current": snapshot["points"]["kia"][0] if snapshot["points"].get("kia") else {},
                "hebbal_current": snapshot["points"]["hebbal"][0] if snapshot["points"].get("hebbal") else {},
                "ttl": int(now_ist().timestamp()) + 172800,
            }
        )
    )

    # Evaluate active alert subscriptions & dispatch SNS notification on threshold breach
    alerts_sent = 0
    if sns:
        resp = table.query(
            KeyConditionExpression="pk = :pk",
            ExpressionAttributeValues={":pk": "ALERT#SUB"},
        )
        for item in resp.get("Items", []):
            sub = _from_ddb(item)
            if not sub.get("active", True):
                continue
            plan = compute_trip_plan(
                snapshot,
                origin_id=sub.get("origin_id", "koramangala"),
                flight_time_iso=sub.get("flight_time_iso", ""),
                flight_type=sub.get("flight_type", "domestic"),
            )
            threshold = int(sub.get("risk_threshold", 55))
            if plan["overall"]["risk_score"] >= threshold:
                msg = (
                    f"[BLR FogToFlight Alert]\n"
                    f"{plan['overall']['headline']}\n"
                    f"Risk Score: {plan['overall']['risk_score']}/100 ({plan['overall']['risk_level'].upper()})\n"
                    f"From: {plan['origin']['name']}\n"
                    f"Recommended Corridor: {plan['recommended_corridor']['name']}\n"
                    f"Leave By: {plan['recommended_corridor']['leave_by_display']} ({plan['recommended_corridor']['leave_by_date']})\n"
                    f"Est. Flight Delay Band: {plan['flight']['delay_est_low_min']}-{plan['flight']['delay_est_high_min']} min\n"
                    f"Data Source: {plan['data_source_label']}"
                )
                sns.publish(
                    TopicArn=SNS_TOPIC_ARN,
                    Subject=f"BLR FogToFlight: {plan['overall']['risk_level'].upper()} Airport Risk ({plan['overall']['risk_score']}/100)",
                    Message=msg,
                )
                alerts_sent += 1

    return {
        "statusCode": 200,
        "body": json.dumps(
            {
                "status": status,
                "source": snapshot["source"],
                "updated_at": now_iso,
                "alerts_sent": alerts_sent,
            }
        ),
    }
