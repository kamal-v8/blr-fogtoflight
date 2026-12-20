import mistHero from "../assets/mist-hero.jpg";
import type { ModeId, Neighborhood, TripPlan } from "../types";
import type { RouteId } from "../components/NavBar";

interface Props {
  neighborhoods: Neighborhood[];
  originId: string;
  onOriginChange: (id: string) => void;
  flightTime: string;
  onFlightTimeChange: (v: string) => void;
  flightType: "domestic" | "international";
  onFlightTypeChange: (v: "domestic" | "international") => void;
  checkedBag: boolean;
  onCheckedBagChange: (v: boolean) => void;
  mode: ModeId;
  onModeChange: (m: ModeId) => void;
  plan: TripPlan | null;
  loading: boolean;
  onNavigate: (r: RouteId) => void;
}

function statusPillLabel(plan: TripPlan): string {
  if (plan.overall.fog_score >= 70) return "Dense fog risk";
  if (plan.overall.rain_score >= 55) return "Heavy rain risk";
  if (plan.overall.risk_score >= 40) return "Moderate mist";
  return "Clear corridor";
}

export function LandingPage({
  neighborhoods,
  originId,
  onOriginChange,
  flightTime,
  onFlightTimeChange,
  flightType,
  onFlightTypeChange,
  checkedBag,
  onCheckedBagChange,
  plan,
  loading,
  onNavigate,
}: Props) {
  const visLabel = plan
    ? plan.kia_snapshot.visibility_m >= 1000
      ? `${(plan.kia_snapshot.visibility_m / 1000).toFixed(1)} km vis`
      : `${Math.round(plan.kia_snapshot.visibility_m)} m vis`
    : "Live weather";

  return (
    <section
      className="landing"
      style={{ backgroundImage: `url(${mistHero})` }}
      aria-label="Welcome to BLR FogToFlight"
    >
      <div className="landing-scrim" aria-hidden="true" />

      <div className="landing-grid">
        {/* Left: Calm, unmistakable editorial intro (Ref 6 inspiration) */}
        <div className="landing-copy">
          <p className="eyebrow">Kempegowda Int&apos;l Airport · Bengaluru</p>
          <h1 className="hero-display">
            <span className="hd-bright">Beat the</span>
            <span className="hd-mist">Morning</span>
            <span className="hd-bright">Fog</span>
          </h1>
          <p className="landing-lead">
            Know exactly when to leave for your flight. We combine live Devanahalli fog,
            unseasonal rain, and Hebbal construction delays into one calm departure plan.
          </p>

          <div className="landing-meta">
            <div className="meta-stat">
              <span className="meta-val mono">{visLabel}</span>
              <span className="meta-lbl">
                {plan ? `${plan.kia_snapshot.temperature_c}°C at flight hour` : "Devanahalli station"}
              </span>
            </div>
            <div className="meta-sep" aria-hidden="true" />
            <div className="meta-stat">
              <span className="meta-val mono">4 routes</span>
              <span className="meta-lbl">Cabs, bypasses &amp; Vayu Vajra</span>
            </div>
            <div className="meta-sep" aria-hidden="true" />
            <div className="meta-stat">
              <span className="meta-val">Open-Meteo</span>
              <span className="meta-lbl">Live AWS EventBridge poll</span>
            </div>
          </div>
        </div>

        {/* Right: Sleek frosted trip launcher (Ref 6 booking card inspiration) */}
        <aside className="launcher-card" aria-label="Plan your airport run">
          <div className="launcher-head">
            <div>
              <h2>Plan your departure</h2>
              <p>Instant leave-by time &amp; safest route</p>
            </div>
            {plan && (
              <span className={`tone-pill tone-${plan.overall.risk_level}`}>
                {statusPillLabel(plan)}
              </span>
            )}
          </div>

          <div className="launcher-fields">
            <div className="lf-field">
              <label htmlFor="home-origin">Starting from</label>
              <select
                id="home-origin"
                value={originId}
                onChange={(e) => onOriginChange(e.target.value)}
              >
                {(neighborhoods.length
                  ? neighborhoods
                  : [{ id: "koramangala", name: "Koramangala (Sony Signal / Christ)", zone: "South-East", distance_km: 42 }]
                ).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name.split(" (")[0]} · {n.distance_km} km
                  </option>
                ))}
              </select>
            </div>

            <div className="lf-field">
              <label htmlFor="home-time">Flight departure (IST)</label>
              <input
                id="home-time"
                type="datetime-local"
                value={flightTime}
                onChange={(e) => onFlightTimeChange(e.target.value)}
              />
            </div>

            <div className="lf-pair">
              <div className="lf-field">
                <label>Flight type</label>
                <div className="glass-seg">
                  <button
                    type="button"
                    className={flightType === "domestic" ? "active" : ""}
                    onClick={() => onFlightTypeChange("domestic")}
                  >
                    Domestic
                  </button>
                  <button
                    type="button"
                    className={flightType === "international" ? "active" : ""}
                    onClick={() => onFlightTypeChange("international")}
                  >
                    Int&apos;l
                  </button>
                </div>
              </div>

              <div className="lf-field">
                <label>Checked bag</label>
                <button
                  type="button"
                  className={checkedBag ? "glass-toggle active" : "glass-toggle"}
                  onClick={() => onCheckedBagChange(!checkedBag)}
                  aria-pressed={checkedBag}
                >
                  {checkedBag ? "Yes (+15m)" : "Cabin only"}
                </button>
              </div>
            </div>
          </div>

          <div className="launcher-preview">
            <div>
              <span className="lp-label">Recommended leave by</span>
              <strong className="lp-time mono">
                {loading || !plan ? "—" : plan.recommended_corridor.leave_by_display}
              </strong>
            </div>
            <span className="lp-route">
              {plan ? plan.recommended_corridor.name.split(" (")[0].split(" – ")[0] : "Calculating..."}
            </span>
          </div>

          <button type="button" className="launcher-cta" onClick={() => onNavigate("routes")}>
            See routes &amp; plan
            <span aria-hidden="true">→</span>
          </button>

          <button type="button" className="launcher-sub-link" onClick={() => onNavigate("forecast")}>
            Or inspect 24-hour fog &amp; rain chart
          </button>
        </aside>
      </div>
    </section>
  );
}
