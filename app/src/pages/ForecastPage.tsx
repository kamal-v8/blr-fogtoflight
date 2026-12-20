import { ForecastChart } from "../components/ForecastChart";
import type { ModeId, TripPlan } from "../types";
import type { RouteId } from "../components/NavBar";

interface Props {
  plan: TripPlan | null;
  loading: boolean;
  mode: ModeId;
  onModeChange: (m: ModeId) => void;
  onNavigate: (r: RouteId) => void;
}

export function ForecastPage({ plan, loading, mode, onModeChange, onNavigate }: Props) {
  return (
    <section className="subpage" aria-label="24-hour fog and rain forecast">
      <div className="subpage-head">
        <div>
          <p className="eyebrow-sm">Devanahalli · Hebbal corridor</p>
          <h1 className="page-title">24-hour outlook</h1>
        </div>
        <div className="mode-pills" role="group" aria-label="Weather scenario">
          <button type="button" className={mode === "live" ? "active" : ""} onClick={() => onModeChange("live")}>
            Live
          </button>
          <button type="button" className={mode === "fog_surge" ? "active" : ""} onClick={() => onModeChange("fog_surge")}>
            Fog surge
          </button>
          <button type="button" className={mode === "rain_spike" ? "active" : ""} onClick={() => onModeChange("rain_spike")}>
            Heavy rain
          </button>
        </div>
      </div>

      {!plan ? (
        <div className="loading-slab">Loading Devanahalli weather curve…</div>
      ) : (
        <div className={loading ? "forecast-content soft-fade" : "forecast-content"}>
          {/* Expressive light numerals hero (Ref 4 & Ref 7 inspiration) */}
          <div className="forecast-hero">
            <div className="fh-primary">
              <div className="fh-big mono">
                {plan.kia_snapshot.visibility_m >= 1000
                  ? `${(plan.kia_snapshot.visibility_m / 1000).toFixed(1)}`
                  : `${Math.round(plan.kia_snapshot.visibility_m)}`}
                <span>{plan.kia_snapshot.visibility_m >= 1000 ? "km" : "m"}</span>
              </div>
              <div className="fh-desc">
                <strong>
                  {plan.kia_snapshot.visibility_m < 125
                    ? "Dense radiation fog"
                    : plan.kia_snapshot.visibility_m < 500
                    ? "Low visibility fog"
                    : plan.hebbal_snapshot.precipitation_mm >= 4
                    ? "Active rain corridor"
                    : plan.kia_snapshot.weather_label}
                </strong>
                <span>
                  At your {plan.flight.time_display} flight hour ·{" "}
                  {plan.data_source === "open-meteo-live" ? "Live Open-Meteo" : "Replay scenario"}
                </span>
              </div>
            </div>

            <div className="fh-metrics">
              <div>
                <span className="fhm-lbl">Dew spread</span>
                <strong className="mono">{plan.kia_snapshot.dew_spread_c}°C</strong>
                <span className="fhm-sub">{plan.kia_snapshot.dew_spread_c <= 1.5 ? "Fog-prone" : "Stable"}</span>
              </div>
              <div>
                <span className="fhm-lbl">Corridor rain</span>
                <strong className="mono">{plan.hebbal_snapshot.precipitation_mm.toFixed(1)} mm</strong>
                <span className="fhm-sub">per hour</span>
              </div>
              <div>
                <span className="fhm-lbl">Wind speed</span>
                <strong className="mono">{plan.kia_snapshot.wind_kmh} km/h</strong>
                <span className="fhm-sub">{plan.kia_snapshot.wind_kmh <= 6 ? "Calm (traps fog)" : "Clearing breeze"}</span>
              </div>
              <div>
                <span className="fhm-lbl">Temperature</span>
                <strong className="mono">{plan.kia_snapshot.temperature_c}°C</strong>
                <span className="fhm-sub">Humidity {Math.round(plan.kia_snapshot.humidity_pct)}%</span>
              </div>
            </div>
          </div>

          <div className="surface-card">
            <ForecastChart points={plan.timeline} />
          </div>

          <div className="adv-grid">
            {plan.advisories.map((a, idx) => (
              <article key={idx} className="adv-card">
                <span className={`adv-dot ${a.severity}`} aria-hidden="true" />
                <h3>{a.title}</h3>
                <p>{a.body}</p>
              </article>
            ))}
          </div>

          <div className="subpage-footer-cta">
            <button type="button" className="btn-accent" onClick={() => onNavigate("routes")}>
              Compare routes for this window →
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
