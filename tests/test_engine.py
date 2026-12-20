"""Unit tests for the BLR FogToFlight coupled fog/rain/corridor risk engine."""

from __future__ import annotations

import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

import api_lambda  # noqa: E402
import shared  # noqa: E402


class TestFogToFlightEngine(unittest.TestCase):
    def test_fog_surge_triggers_critical_risk_at_dawn(self) -> None:
        snap = shared.build_replay_snapshot("fog_surge")
        tomorrow_dawn = (shared.now_ist() + dt.timedelta(days=1)).replace(hour=6, minute=0, second=0, microsecond=0)
        plan = shared.compute_trip_plan(snap, "koramangala", tomorrow_dawn.isoformat())

        self.assertEqual(plan["data_source"], "replay-fog-surge")
        self.assertGreaterEqual(plan["overall"]["fog_score"], 80)
        self.assertEqual(plan["overall"]["risk_level"], "critical")
        self.assertGreaterEqual(plan["flight"]["delay_est_high_min"], 75)
        self.assertEqual(len(plan["timeline"]), 24)
        self.assertTrue(any("Fog Care" in a["title"] for a in plan["advisories"]))

    def test_rain_spike_escalates_ballari_road_delay(self) -> None:
        snap = shared.build_replay_snapshot("rain_spike")
        peak_evening = shared.now_ist().replace(hour=18, minute=0, second=0, microsecond=0)
        if peak_evening < shared.now_ist():
            peak_evening += dt.timedelta(days=1)
        plan = shared.compute_trip_plan(snap, "whitefield", peak_evening.isoformat())

        by_id = {c["id"]: c for c in plan["corridors"]}
        self.assertIn("ballari_rd", by_id)
        self.assertIn("old_airport_budigere", by_id)
        self.assertGreater(by_id["ballari_rd"]["breakdown"]["rain_min"], 0)
        self.assertGreater(
            by_id["ballari_rd"]["breakdown"]["construction_min"],
            by_id["old_airport_budigere"]["breakdown"]["construction_min"],
        )
        self.assertGreaterEqual(plan["overall"]["rain_score"], 60)

    def test_api_lambda_meta_and_plan_routes(self) -> None:
        meta_resp = api_lambda.handler(
            {"requestContext": {"http": {"method": "GET", "path": "/meta"}}}, None
        )
        self.assertEqual(meta_resp["statusCode"], 200)

        plan_resp = api_lambda.handler(
            {
                "requestContext": {"http": {"method": "GET", "path": "/plan"}},
                "queryStringParameters": {
                    "origin": "indiranagar",
                    "mode": "fog_surge",
                    "flightType": "domestic",
                },
            },
            None,
        )
        self.assertEqual(plan_resp["statusCode"], 200)

    def test_api_lambda_validates_alert_email(self) -> None:
        bad = api_lambda.handler(
            {
                "requestContext": {"http": {"method": "POST", "path": "/alerts"}},
                "body": '{"email":"not-an-email"}',
            },
            None,
        )
        self.assertEqual(bad["statusCode"], 400)

        good = api_lambda.handler(
            {
                "requestContext": {"http": {"method": "POST", "path": "/alerts"}},
                "body": '{"email":"student@blr.edu.in","origin_id":"hebbal","mode":"fog_surge"}',
            },
            None,
        )
        self.assertEqual(good["statusCode"], 201)


if __name__ == "__main__":
    unittest.main()
