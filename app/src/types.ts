export type RiskLevel = "low" | "moderate" | "high" | "critical";
export type ModeId = "live" | "fog_surge" | "rain_spike";

export interface Neighborhood {
  id: string;
  name: string;
  zone: string;
  distance_km: number;
  base_minutes: number;
  vayu_vajra_route: string;
  vayu_vajra_fare_inr: number;
}

export interface MetaResponse {
  neighborhoods: Neighborhood[];
  modes: { id: ModeId; label: string }[];
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  aws_region: string;
  table_configured: boolean;
  sns_configured: boolean;
  weather_source: string;
  fetched_at: string;
  staleness: {
    staleness_minutes: number;
    confidence: "high" | "medium" | "low";
  };
  server_time_ist: string;
}

export interface WeatherSnapshot {
  time: string;
  temperature_c: number;
  humidity_pct: number;
  dew_point_c: number;
  dew_spread_c: number;
  precipitation_mm: number;
  rain_mm: number;
  weather_code: number;
  weather_label: string;
  visibility_m: number;
  wind_kmh: number;
  wind_gusts_kmh: number;
}

export interface CorridorResult {
  id: string;
  name: string;
  mode: string;
  cost_label: string;
  total_eta_min: number;
  extra_buffer_min: number;
  leave_by_iso: string;
  leave_by_display: string;
  leave_by_date: string;
  compound_risk_score: number;
  compound_risk_level: RiskLevel;
  recommended: boolean;
  breakdown: {
    base_min: number;
    construction_min: number;
    fog_min: number;
    rain_min: number;
    traffic_peak_min: number;
    safety_buffer_min: number;
  };
  corridor_weather: {
    visibility_m: number;
    precipitation_mm: number;
    weather_label: string;
    wind_kmh: number;
  };
  notes: string[];
}

export interface TimelinePoint {
  time: string;
  hour_label: string;
  visibility_m: number;
  rain_mm: number;
  temperature_c: number;
  dew_spread_c: number;
  wind_kmh: number;
  fog_risk: number;
  rain_risk: number;
  combined_risk: number;
  is_flight_hour: boolean;
}

export interface Advisory {
  severity: RiskLevel | "info";
  title: string;
  body: string;
}

export interface TripPlan {
  generated_at: string;
  mode: ModeId;
  data_source: string;
  data_source_label: string;
  fetched_at: string;
  staleness: {
    staleness_minutes: number;
    confidence: "high" | "medium" | "low";
  };
  origin: Neighborhood;
  flight: {
    time_iso: string;
    time_display: string;
    date_display: string;
    type: "domestic" | "international";
    checked_bag: boolean;
    checkin_cutoff_min: number;
    arrive_by_iso: string;
    arrive_by_display: string;
    delay_est_low_min: number;
    delay_est_high_min: number;
  };
  overall: {
    risk_score: number;
    risk_level: RiskLevel;
    fog_score: number;
    fog_level: RiskLevel;
    rain_score: number;
    rain_level: RiskLevel;
    headline: string;
    reasons: string[];
  };
  kia_snapshot: WeatherSnapshot;
  hebbal_snapshot: WeatherSnapshot;
  recommended_corridor: CorridorResult;
  corridors: CorridorResult[];
  advisories: Advisory[];
  timeline: TimelinePoint[];
}
