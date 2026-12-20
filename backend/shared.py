"""Shared Bengaluru weather ingestion & coupled fog/rain/corridor risk engine.

Pure Python stdlib (no third-party packages) so Lambda zips stay tiny and fast.
"""

from __future__ import annotations

import datetime as dt
import json
import math
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

IST = dt.timezone(dt.timedelta(hours=5, minutes=30), name="IST")

# Core monitoring points: Devanahalli (KIA) + Hebbal/Central BLR corridor
POINTS: dict[str, dict[str, Any]] = {
    "kia": {
        "name": "Kempegowda Int'l Airport (Devanahalli)",
        "lat": 13.1986,
        "lon": 77.7066,
    },
    "hebbal": {
        "name": "Hebbal / Ballari Rd Corridor",
        "lat": 13.0358,
        "lon": 77.5970,
    },
    "east_blr": {
        "name": "Whitefield / Budigere Cross",
        "lat": 13.0056,
        "lon": 77.7460,
    },
}

NEIGHBORHOODS: list[dict[str, Any]] = [
    {
        "id": "koramangala",
        "name": "Koramangala (Sony Signal / Christ)",
        "zone": "South-East",
        "distance_km": 42,
        "base_minutes": 68,
        "vayu_vajra_route": "KIAS-7A",
        "vayu_vajra_fare_inr": 330,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "old_airport_budigere", "vayu_vajra_express"],
    },
    {
        "id": "indiranagar",
        "name": "Indiranagar (100ft Rd / Metro)",
        "zone": "East-Central",
        "distance_km": 36,
        "base_minutes": 56,
        "vayu_vajra_route": "KIAS-4",
        "vayu_vajra_fare_inr": 290,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "old_airport_budigere", "vayu_vajra_express"],
    },
    {
        "id": "jayanagar",
        "name": "Jayanagar / BTM (Pink Line Hub)",
        "zone": "South",
        "distance_km": 44,
        "base_minutes": 72,
        "vayu_vajra_route": "KIAS-5",
        "vayu_vajra_fare_inr": 340,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "vayu_vajra_express"],
    },
    {
        "id": "mg_road",
        "name": "MG Road / Shivajinagar (CBD)",
        "zone": "Central",
        "distance_km": 35,
        "base_minutes": 52,
        "vayu_vajra_route": "KIAS-9",
        "vayu_vajra_fare_inr": 280,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "vayu_vajra_express"],
    },
    {
        "id": "whitefield",
        "name": "Whitefield / ITPL",
        "zone": "East",
        "distance_km": 41,
        "base_minutes": 66,
        "vayu_vajra_route": "KIAS-15",
        "vayu_vajra_fare_inr": 350,
        "preferred_corridors": ["old_airport_budigere", "ballari_rd", "hennur_thanisandra", "vayu_vajra_express"],
    },
    {
        "id": "electronic_city",
        "name": "Electronic City (Phase 1)",
        "zone": "South",
        "distance_km": 55,
        "base_minutes": 88,
        "vayu_vajra_route": "KIAS-8",
        "vayu_vajra_fare_inr": 400,
        "preferred_corridors": ["ballari_rd", "old_airport_budigere", "hennur_thanisandra", "vayu_vajra_express"],
    },
    {
        "id": "hebbal",
        "name": "Hebbal / Manyata Tech Park",
        "zone": "North",
        "distance_km": 27,
        "base_minutes": 34,
        "vayu_vajra_route": "KIAS-9",
        "vayu_vajra_fare_inr": 210,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "vayu_vajra_express"],
    },
    {
        "id": "yelahanka",
        "name": "Yelahanka New Town",
        "zone": "North",
        "distance_km": 17,
        "base_minutes": 24,
        "vayu_vajra_route": "KIAS-9",
        "vayu_vajra_fare_inr": 150,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "vayu_vajra_express"],
    },
    {
        "id": "hsr_layout",
        "name": "HSR Layout (Sector 2 / Agara)",
        "zone": "South-East",
        "distance_km": 46,
        "base_minutes": 75,
        "vayu_vajra_route": "KIAS-7A",
        "vayu_vajra_fare_inr": 350,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "old_airport_budigere", "vayu_vajra_express"],
    },
    {
        "id": "malleshwaram",
        "name": "Malleshwaram / IISc",
        "zone": "North-West",
        "distance_km": 32,
        "base_minutes": 48,
        "vayu_vajra_route": "KIAS-10",
        "vayu_vajra_fare_inr": 260,
        "preferred_corridors": ["ballari_rd", "hennur_thanisandra", "vayu_vajra_express"],
    },
]

NEIGHBORHOOD_MAP = {n["id"]: n for n in NEIGHBORHOODS}

CORRIDORS: dict[str, dict[str, Any]] = {
    "ballari_rd": {
        "id": "ballari_rd",
        "name": "Ballari Rd (NH-44) via Hebbal",
        "mode": "Cab / Car",
        "construction_penalty_min": 14,
        "construction_note": "Active Nov 2026 BDA elevated corridor & Hebbal/Mehkri Circle curbs (18-mo works).",
        "rain_multiplier": 1.35,
        "fog_multiplier": 1.22,
        "cost_hint": "₹950–₹1,450",
        "weather_point": "hebbal",
        "waterlogging_risk": "High near Hebbal underpass & Mehkri Circle",
    },
    "hennur_thanisandra": {
        "id": "hennur_thanisandra",
        "name": "Hennur – Thanisandra – Begur Back Rd",
        "mode": "Cab / Car",
        "construction_penalty_min": 4,
        "construction_note": "Bypasses Hebbal tunnel works; narrower two-lane stretches after 10 PM.",
        "rain_multiplier": 1.15,
        "fog_multiplier": 1.18,
        "cost_hint": "₹900–₹1,350",
        "weather_point": "hebbal",
        "waterlogging_risk": "Moderate near Thanisandra railway stretch",
    },
    "old_airport_budigere": {
        "id": "old_airport_budigere",
        "name": "Budigere Cross – Devanahalli Bypass",
        "mode": "Cab / Car",
        "construction_penalty_min": 5,
        "construction_note": "Best bypass for Whitefield / East BLR; avoids central Hebbal bottleneck completely.",
        "rain_multiplier": 1.18,
        "fog_multiplier": 1.26,
        "cost_hint": "₹1,050–₹1,600",
        "weather_point": "east_blr",
        "waterlogging_risk": "Low–moderate; watch open-field radiation fog",
    },
    "vayu_vajra_express": {
        "id": "vayu_vajra_express",
        "name": "BMTC Vayu Vajra (AC Airport Bus)",
        "mode": "Public Transit",
        "construction_penalty_min": 18,
        "construction_note": "Uses NH-44; predictable fixed fare & skips cab surge pricing during fog/rain.",
        "rain_multiplier": 1.28,
        "fog_multiplier": 1.16,
        "cost_hint": "Fixed ₹150–₹400",
        "weather_point": "hebbal",
        "waterlogging_risk": "Subject to Hebbal delays; depart one bus cycle earlier",
    },
}

WMO_LABELS: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    80: "Rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm w/ hail",
    99: "Severe thunderstorm",
}


def now_ist() -> dt.datetime:
    return dt.datetime.now(IST)


def fetch_open_meteo(point_key: str, timeout_sec: float = 6.0) -> list[dict[str, Any]]:
    """Fetch 48 hours of hourly weather for a BLR coordinate from Open-Meteo (no API key)."""
    pt = POINTS[point_key]
    params = urllib.parse.urlencode(
        {
            "latitude": pt["lat"],
            "longitude": pt["lon"],
            "hourly": ",".join(
                [
                    "temperature_2m",
                    "relative_humidity_2m",
                    "dew_point_2m",
                    "precipitation",
                    "rain",
                    "weather_code",
                    "visibility",
                    "wind_speed_10m",
                    "wind_gusts_10m",
                ]
            ),
            "timezone": "Asia/Kolkata",
            "forecast_days": 2,
        }
    )
    url = f"https://api.open-meteo.com/v1/forecast?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "BLR-FogToFlight/1.0 (WinterHacks2026)"})
    with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    hourly = payload.get("hourly", {})
    times = hourly.get("time", [])
    rows: list[dict[str, Any]] = []
    for i, t_str in enumerate(times):
        temp = _num(hourly, "temperature_2m", i, 20.0)
        dew = _num(hourly, "dew_point_2m", i, 15.0)
        rows.append(
            {
                "time": t_str,
                "temperature_c": round(temp, 1),
                "humidity_pct": round(_num(hourly, "relative_humidity_2m", i, 65.0), 0),
                "dew_point_c": round(dew, 1),
                "dew_spread_c": round(max(0.0, temp - dew), 1),
                "precipitation_mm": round(_num(hourly, "precipitation", i, 0.0), 2),
                "rain_mm": round(_num(hourly, "rain", i, 0.0), 2),
                "weather_code": int(_num(hourly, "weather_code", i, 0)),
                "weather_label": WMO_LABELS.get(int(_num(hourly, "weather_code", i, 0)), "Mist / Haze"),
                "visibility_m": round(_num(hourly, "visibility", i, 8000.0), 0),
                "wind_kmh": round(_num(hourly, "wind_speed_10m", i, 8.0), 1),
                "wind_gusts_kmh": round(_num(hourly, "wind_gusts_10m", i, 12.0), 1),
            }
        )
    return rows


def _num(hourly: dict[str, Any], key: str, idx: int, default: float) -> float:
    arr = hourly.get(key) or []
    val = arr[idx] if idx < len(arr) else None
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return default
    return float(val)


def fetch_all_points(timeout_sec: float = 6.0) -> dict[str, Any]:
    """Fetch live forecasts for all monitoring points."""
    points_data: dict[str, list[dict[str, Any]]] = {}
    for key in POINTS:
        points_data[key] = fetch_open_meteo(key, timeout_sec=timeout_sec)
    return {
        "fetched_at": now_ist().isoformat(),
        "source": "open-meteo-live",
        "points": points_data,
    }


def build_replay_snapshot(mode: str, base_snapshot: dict[str, Any] | None = None) -> dict[str, Any]:
    """Construct clearly labeled historical/stress-test replay snapshots for judges."""
    start_day = now_ist().replace(minute=0, second=0, microsecond=0)
    base_points = base_snapshot.get("points") if base_snapshot else None

    if mode == "fog_surge":
        # Mirrors the real Dec 10–12, 2026 KIA radiation fog disruption (50–125m vis, 12.6°C)
        label = "Replay · Dec 12, 2026 KIA Radiation Fog Surge (90m vis)"
        points_data: dict[str, list[dict[str, Any]]] = {}
        for key in POINTS:
            rows = []
            for h in range(48):
                ts = start_day + dt.timedelta(hours=h)
                hr = ts.hour
                if key == "kia":
                    if 4 <= hr <= 7:
                        vis, temp, dew, wind, code = 85 + abs(hr - 5) * 18, 12.6, 12.4, 2.8, 45
                    elif hr in (3, 8):
                        vis, temp, dew, wind, code = 260, 13.8, 13.1, 4.2, 45
                    elif hr in (2, 9):
                        vis, temp, dew, wind, code = 780, 15.6, 14.0, 5.5, 45
                    else:
                        vis, temp, dew, wind, code = 7200, 23.5 - abs(hr - 14) * 0.6, 13.8, 9.5, 1
                else:
                    if 4 <= hr <= 8:
                        vis, temp, dew, wind, code = 420 if key == "hebbal" else 220, 14.1, 13.5, 4.0, 45
                    else:
                        vis, temp, dew, wind, code = 6800, 24.0 - abs(hr - 14) * 0.55, 14.2, 10.2, 2
                rows.append(
                    {
                        "time": ts.strftime("%Y-%m-%dT%H:00"),
                        "temperature_c": round(temp, 1),
                        "humidity_pct": 96 if code == 45 else 62,
                        "dew_point_c": round(dew, 1),
                        "dew_spread_c": round(max(0.0, temp - dew), 1),
                        "precipitation_mm": 0.0,
                        "rain_mm": 0.0,
                        "weather_code": code,
                        "weather_label": WMO_LABELS.get(code, "Fog"),
                        "visibility_m": vis,
                        "wind_kmh": round(wind, 1),
                        "wind_gusts_kmh": round(wind * 1.4, 1),
                    }
                )
            points_data[key] = rows
        return {
            "fetched_at": now_ist().isoformat(),
            "source": "replay-fog-surge",
            "source_label": label,
            "points": points_data,
        }

    if mode == "rain_spike":
        # Unseasonal Bengaluru winter downpour + Hebbal waterlogging slowdown
        label = "Replay · Unseasonal BLR Rain & Hebbal Slowdown (14 mm/hr)"
        points_data = {}
        for key in POINTS:
            rows = []
            for h in range(48):
                ts = start_day + dt.timedelta(hours=h)
                hr = ts.hour
                peak = 14 <= hr <= 21 or 3 <= hr <= 9
                rain = (14.2 if key == "hebbal" else 9.6 if key == "east_blr" else 7.4) if peak else 1.2
                vis = 1400 if peak else 4200
                code = 65 if rain >= 10 else 63 if rain >= 4 else 51
                wind = 24.5 if peak else 11.0
                rows.append(
                    {
                        "time": ts.strftime("%Y-%m-%dT%H:00"),
                        "temperature_c": 19.2 if peak else 22.8,
                        "humidity_pct": 94 if peak else 78,
                        "dew_point_c": 18.2 if peak else 18.6,
                        "dew_spread_c": 1.0 if peak else 4.2,
                        "precipitation_mm": round(rain, 1),
                        "rain_mm": round(rain, 1),
                        "weather_code": code,
                        "weather_label": WMO_LABELS.get(code, "Rain"),
                        "visibility_m": vis,
                        "wind_kmh": round(wind, 1),
                        "wind_gusts_kmh": round(wind * 1.55, 1),
                    }
                )
            points_data[key] = rows
        return {
            "fetched_at": now_ist().isoformat(),
            "source": "replay-heavy-rain",
            "source_label": label,
            "points": points_data,
        }

    if base_points:
        return base_snapshot  # type: ignore[return-value]

    return build_synthetic_baseline()


def build_synthetic_baseline() -> dict[str, Any]:
    """Safe offline fallback clearly tagged as cached/estimated if Open-Meteo is unreachable."""
    start_day = now_ist().replace(minute=0, second=0, microsecond=0)
    points_data: dict[str, list[dict[str, Any]]] = {}
    for key in POINTS:
        rows = []
        for h in range(48):
            ts = start_day + dt.timedelta(hours=h)
            hr = ts.hour
            morning_mist = 5 <= hr <= 7
            vis = (950 if key == "kia" else 1800) if morning_mist else 8500
            temp = 15.2 if morning_mist else 24.5 - abs(hr - 14) * 0.5
            dew = 14.1 if morning_mist else 14.8
            rows.append(
                {
                    "time": ts.strftime("%Y-%m-%dT%H:00"),
                    "temperature_c": round(temp, 1),
                    "humidity_pct": 88 if morning_mist else 55,
                    "dew_point_c": round(dew, 1),
                    "dew_spread_c": round(max(0.0, temp - dew), 1),
                    "precipitation_mm": 0.0,
                    "rain_mm": 0.0,
                    "weather_code": 45 if (morning_mist and key == "kia") else 1,
                    "weather_label": "Mist / Shallow fog" if morning_mist else "Mainly clear",
                    "visibility_m": vis,
                    "wind_kmh": 4.2 if morning_mist else 9.8,
                    "wind_gusts_kmh": 6.5 if morning_mist else 14.0,
                }
            )
        points_data[key] = rows
    return {
        "fetched_at": now_ist().isoformat(),
        "source": "offline-fallback",
        "source_label": "Estimated Bengaluru winter baseline (Open-Meteo unreachable)",
        "points": points_data,
    }


def _find_hour_row(rows: list[dict[str, Any]], target_dt: dt.datetime) -> dict[str, Any]:
    target_key = target_dt.strftime("%Y-%m-%dT%H:00")
    for r in rows:
        if r["time"] == target_key:
            return r
    # Closest hour fallback
    best = rows[0]
    best_diff = float("inf")
    for r in rows:
        try:
            rdt = dt.datetime.strptime(r["time"], "%Y-%m-%dT%H:%M").replace(tzinfo=IST)
            diff = abs((rdt - target_dt).total_seconds())
            if diff < best_diff:
                best_diff = diff
                best = r
        except ValueError:
            continue
    return best


def score_fog_risk(row: dict[str, Any], hour_ist: int) -> tuple[int, list[str]]:
    """Aviation radiation-fog risk (0–100) grounded in KIA CAT-IIIB thresholds."""
    vis = float(row.get("visibility_m", 8000))
    spread = float(row.get("dew_spread_c", 5.0))
    wind = float(row.get("wind_kmh", 8.0))
    code = int(row.get("weather_code", 0))
    reasons: list[str] = []

    if vis < 125:
        score = 92
        reasons.append(f"Visibility {int(vis)}m (< 125m KIA takeoff threshold — severe delays/diversions likely)")
    elif vis < 300:
        score = 78
        reasons.append(f"Dense fog ({int(vis)}m visibility — rolling CAT-III delays likely)")
    elif vis < 800:
        score = 56
        reasons.append(f"Moderate fog ({int(vis)}m visibility — spacing delays possible)")
    elif vis < 2000:
        score = 32
        reasons.append(f"Morning mist / haze ({int(vis)}m visibility)")
    else:
        score = 8

    # Radiation-fog formation booster (Devanahalli pre-dawn cooling signature)
    if 3 <= hour_ist <= 9 and spread <= 1.2 and wind <= 5.5:
        score = min(100, score + 16)
        reasons.append(f"Radiation-fog signature: {spread:.1f}°C dew spread & calm {wind:.1f} km/h wind")
    elif 3 <= hour_ist <= 9 and spread <= 2.5 and wind <= 8.0:
        score = min(100, score + 8)
        reasons.append(f"Low dew-point spread ({spread:.1f}°C) favors patchy dawn fog")

    if code in (45, 48) and score < 55:
        score = 55
        reasons.append("WMO fog code reported at Devanahalli")

    return min(100, score), reasons


def score_rain_risk(row: dict[str, Any]) -> tuple[int, list[str]]:
    """Corridor rain & waterlogging slowdown risk (0–100)."""
    rain = max(float(row.get("precipitation_mm", 0.0)), float(row.get("rain_mm", 0.0)))
    wind = float(row.get("wind_kmh", 8.0))
    gust = float(row.get("wind_gusts_kmh", wind))
    code = int(row.get("weather_code", 0))
    reasons: list[str] = []

    if rain >= 10.0:
        score = 88
        reasons.append(f"Heavy rain ({rain:.1f} mm/hr — high waterlogging & brake-speed slowdown)")
    elif rain >= 4.0:
        score = 62
        reasons.append(f"Moderate rain ({rain:.1f} mm/hr — junction bottlenecks expected)")
    elif rain >= 0.8:
        score = 36
        reasons.append(f"Light rain/drizzle ({rain:.1f} mm/hr — wet roads & cab surge risk)")
    elif code >= 51:
        score = 26
        reasons.append(f"Active drizzle ({row.get('weather_label', 'drizzle')})")
    else:
        score = 4

    if gust >= 30.0:
        score = min(100, score + 14)
        reasons.append(f"Strong wind gusts ({gust:.0f} km/h)")
    elif gust >= 22.0:
        score = min(100, score + 6)
        reasons.append(f"Breezy approach gusts ({gust:.0f} km/h)")

    return min(100, score), reasons


def risk_level(score: int) -> str:
    if score >= 75:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 28:
        return "moderate"
    return "low"


def compute_staleness(fetched_at_iso: str) -> dict[str, Any]:
    try:
        fetched = dt.datetime.fromisoformat(fetched_at_iso)
        if fetched.tzinfo is None:
            fetched = fetched.replace(tzinfo=IST)
        age_min = max(0, int((now_ist() - fetched).total_seconds() // 60))
    except ValueError:
        age_min = 999

    if age_min <= 20:
        confidence = "high"
    elif age_min <= 60:
        confidence = "medium"
    else:
        confidence = "low"
    return {"staleness_minutes": age_min, "confidence": confidence}


def compute_trip_plan(
    snapshot: dict[str, Any],
    origin_id: str,
    flight_time_iso: str,
    flight_type: str = "domestic",
    checked_bag: bool = True,
) -> dict[str, Any]:
    """Compute coupled road + fog + rain Leave-By plan and corridor ranking."""
    origin = NEIGHBORHOOD_MAP.get(origin_id, NEIGHBORHOOD_MAP["koramangala"])
    points = snapshot["points"]

    try:
        flight_dt = dt.datetime.fromisoformat(flight_time_iso)
        if flight_dt.tzinfo is None:
            flight_dt = flight_dt.replace(tzinfo=IST)
        else:
            flight_dt = flight_dt.astimezone(IST)
    except ValueError:
        flight_dt = (now_ist() + dt.timedelta(hours=14)).replace(hour=6, minute=30, second=0, microsecond=0)

    # Check-in cutoff before departure (BLR T1/T2 standard buffer)
    checkin_min = (150 if flight_type == "international" else 105) + (15 if checked_bag else 0)
    airport_arrival_dt = flight_dt - dt.timedelta(minutes=checkin_min)

    kia_row = _find_hour_row(points["kia"], flight_dt)
    fog_score, fog_reasons = score_fog_risk(kia_row, flight_dt.hour)

    # Commute hour is ~1h earlier than airport arrival
    commute_dt = airport_arrival_dt - dt.timedelta(minutes=45)
    hebbal_row_for_rain = _find_hour_row(points["hebbal"], commute_dt)
    rain_score_city, rain_reasons_city = score_rain_risk(hebbal_row_for_rain)

    # Estimate flight delay band from KIA fog/weather
    if fog_score >= 85:
        delay_low, delay_high = 45, 135
    elif fog_score >= 65:
        delay_low, delay_high = 20, 75
    elif fog_score >= 40:
        delay_low, delay_high = 10, 35
    else:
        delay_low, delay_high = 0, 15

    if rain_score_city >= 75:
        delay_low += 10
        delay_high += 30

    corridor_results: list[dict[str, Any]] = []
    for cid in origin["preferred_corridors"]:
        c = CORRIDORS[cid]
        w_row = _find_hour_row(points[c["weather_point"]], commute_dt)
        c_rain_score, c_rain_reasons = score_rain_risk(w_row)
        c_fog_score, _ = score_fog_risk(w_row, commute_dt.hour)

        base = origin["base_minutes"]
        const_add = c["construction_penalty_min"]
        fog_add = round((c_fog_score / 100.0) * 18 * c["fog_multiplier"])
        rain_add = round((c_rain_score / 100.0) * 32 * c["rain_multiplier"])
        # Peak BLR traffic hour penalty (08:00-11:00 and 17:30-21:00 IST)
        ch = commute_dt.hour
        peak_add = 18 if (8 <= ch <= 11 or 17 <= ch <= 21) else (6 if 6 <= ch <= 7 else 0)
        # Small extra reliability buffer on worst weather
        buffer_add = 15 if max(c_rain_score, fog_score) >= 70 else (10 if max(c_rain_score, fog_score) >= 40 else 5)

        total_eta = base + const_add + fog_add + rain_add + peak_add
        leave_by = airport_arrival_dt - dt.timedelta(minutes=total_eta + buffer_add)

        compound_score = min(100, round(0.45 * fog_score + 0.40 * c_rain_score + 0.15 * min(100, (const_add + peak_add) * 2.4)))

        cost_label = f"₹{origin['vayu_vajra_fare_inr']} ({origin['vayu_vajra_route']})" if cid == "vayu_vajra_express" else c["cost_hint"]

        corridor_results.append(
            {
                "id": cid,
                "name": c["name"],
                "mode": c["mode"],
                "cost_label": cost_label,
                "total_eta_min": total_eta,
                "extra_buffer_min": buffer_add,
                "leave_by_iso": leave_by.isoformat(),
                "leave_by_display": leave_by.strftime("%I:%M %p"),
                "leave_by_date": leave_by.strftime("%a, %d %b"),
                "compound_risk_score": compound_score,
                "compound_risk_level": risk_level(compound_score),
                "breakdown": {
                    "base_min": base,
                    "construction_min": const_add,
                    "fog_min": fog_add,
                    "rain_min": rain_add,
                    "traffic_peak_min": peak_add,
                    "safety_buffer_min": buffer_add,
                },
                "corridor_weather": {
                    "visibility_m": w_row["visibility_m"],
                    "precipitation_mm": w_row["precipitation_mm"],
                    "weather_label": w_row["weather_label"],
                    "wind_kmh": w_row["wind_kmh"],
                },
                "notes": [c["construction_note"], c["waterlogging_risk"]] + c_rain_reasons[:1],
            }
        )

    # Sort best cab/road option first by compound risk then total ETA
    corridor_results.sort(key=lambda x: (x["total_eta_min"] + x["extra_buffer_min"] + x["compound_risk_score"] * 0.25))
    best = corridor_results[0]
    for idx, item in enumerate(corridor_results):
        item["recommended"] = idx == 0

    overall_risk = min(100, max(fog_score, rain_score_city, best["compound_risk_score"]))
    overall_level = risk_level(overall_risk)

    # Build next 24h timeline starting from the current IST hour so live flights
    # (e.g. tomorrow 06:30 AM) always appear with their vertical flight-hour pin.
    kia_all = points["kia"]
    hebbal_all = points["hebbal"]
    now_key = now_ist().strftime("%Y-%m-%dT%H:00")
    start_idx = next((i for i, r in enumerate(kia_all) if r["time"] >= now_key), 0)
    if start_idx + 24 > len(kia_all):
        start_idx = max(0, len(kia_all) - 24)
    kia_rows = kia_all[start_idx : start_idx + 24]
    hebbal_rows = hebbal_all[start_idx : start_idx + 24]
    timeline: list[dict[str, Any]] = []
    for i in range(min(len(kia_rows), len(hebbal_rows))):
        kr = kia_rows[i]
        hr_row = hebbal_rows[i]
        try:
            t_dt = dt.datetime.strptime(kr["time"], "%Y-%m-%dT%H:%M").replace(tzinfo=IST)
            hr_int = t_dt.hour
            label = t_dt.strftime("%I %p").lstrip("0")
        except ValueError:
            hr_int = i % 24
            label = kr["time"][11:16]
        f_sc, _ = score_fog_risk(kr, hr_int)
        r_sc, _ = score_rain_risk(hr_row)
        timeline.append(
            {
                "time": kr["time"],
                "hour_label": label,
                "visibility_m": kr["visibility_m"],
                "rain_mm": hr_row["precipitation_mm"],
                "temperature_c": kr["temperature_c"],
                "dew_spread_c": kr["dew_spread_c"],
                "wind_kmh": kr["wind_kmh"],
                "fog_risk": f_sc,
                "rain_risk": r_sc,
                "combined_risk": max(f_sc, r_sc),
                "is_flight_hour": kr["time"] == kia_row["time"],
            }
        )

    advisories: list[dict[str, str]] = []
    if fog_score >= 70:
        advisories.append(
            {
                "severity": "critical",
                "title": "Check Airline Fog Care Waiver",
                "body": "Visibility near KIA may drop below safe takeoff thresholds. Check IndiGo / Air India / Akasa advisories before leaving — free rescheduling waivers may apply.",
            }
        )
    if rain_score_city >= 55:
        advisories.append(
            {
                "severity": "high",
                "title": "Hebbal & ORR Waterlogging Risk",
                "body": "Heavy rain slows Ballari Rd sharply around active Nov 2026 construction barricades. Prefer the recommended bypass or book Vayu Vajra to dodge cab surge.",
            }
        )
    if best["id"] != "ballari_rd":
        advisories.append(
            {
                "severity": "info",
                "title": f"Bypass Recommended: {best['name']}",
                "body": "Saves delay risk compared to Ballari Rd (NH-44) during current weather & Hebbal elevated corridor works.",
            }
        )
    if not advisories:
        advisories.append(
            {
                "severity": "low",
                "title": "Smooth Departure Window",
                "body": "No severe fog or rain detected at your flight hour. Factor in the standard Nov 2026 Hebbal construction buffer and you're set.",
            }
        )

    staleness = compute_staleness(snapshot["fetched_at"])

    return {
        "generated_at": now_ist().isoformat(),
        "data_source": snapshot["source"],
        "data_source_label": snapshot.get("source_label", "Live Open-Meteo Forecast (Devanahalli + BLR Corridors)"),
        "fetched_at": snapshot["fetched_at"],
        "staleness": staleness,
        "origin": origin,
        "flight": {
            "time_iso": flight_dt.isoformat(),
            "time_display": flight_dt.strftime("%I:%M %p"),
            "date_display": flight_dt.strftime("%a, %d %b"),
            "type": flight_type,
            "checked_bag": checked_bag,
            "checkin_cutoff_min": checkin_min,
            "arrive_by_iso": airport_arrival_dt.isoformat(),
            "arrive_by_display": airport_arrival_dt.strftime("%I:%M %p"),
            "delay_est_low_min": delay_low,
            "delay_est_high_min": delay_high,
        },
        "overall": {
            "risk_score": overall_risk,
            "risk_level": overall_level,
            "fog_score": fog_score,
            "fog_level": risk_level(fog_score),
            "rain_score": rain_score_city,
            "rain_level": risk_level(rain_score_city),
            "headline": _headline_for(fog_score, rain_score_city, kia_row, hebbal_row_for_rain),
            "reasons": (fog_reasons + rain_reasons_city)[:4] or ["Visibility and precipitation look favorable for departure."],
        },
        "kia_snapshot": kia_row,
        "hebbal_snapshot": hebbal_row_for_rain,
        "recommended_corridor": best,
        "corridors": corridor_results,
        "advisories": advisories,
        "timeline": timeline,
    }


def _headline_for(fog_score: int, rain_score: int, kia_row: dict[str, Any], hebbal_row: dict[str, Any]) -> str:
    if fog_score >= 75 and rain_score >= 55:
        return f"Compound Alert: Dense KIA fog ({int(kia_row['visibility_m'])}m) + BLR rain ({hebbal_row['precipitation_mm']} mm/hr)"
    if fog_score >= 75:
        return f"High Fog Delay Risk at KIA ({int(kia_row['visibility_m'])}m visibility)"
    if rain_score >= 70:
        return f"Heavy Rain Slowdown on BLR Airport Corridors ({hebbal_row['precipitation_mm']} mm/hr)"
    if fog_score >= 45:
        return f"Watch Morning Mist at Devanahalli ({int(kia_row['visibility_m'])}m visibility)"
    if rain_score >= 40:
        return f"Wet-Road Caution ({hebbal_row['precipitation_mm']} mm/hr rain)"
    return f"Clear Winter Corridor ({int(kia_row['visibility_m'])}m vis · {kia_row['temperature_c']}°C)"
