import { useMemo, useState } from "react";
import mistHero from "../assets/mist-hero.jpg";
import type { CorridorResult, ModeId, TripPlan } from "../types";
import type { RouteId } from "../components/NavBar";

interface Props {
  plan: TripPlan | null;
  loading: boolean;
  mode: ModeId;
  onModeChange: (m: ModeId) => void;
  onNavigate: (r: RouteId) => void;
}

function countdown(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(diff)) return "";
  if (diff <= 0) return "Leave now";
  const m = Math.floor(diff / 60000);
  const h = Math.floor(m / 60);
  return h > 0 ? `in ${h}h ${m % 60}m` : `in ${m}m`;
}

function conciseReason(plan: TripPlan): string {
  const best = plan.recommended_corridor;
  const ballari = plan.corridors.find((c) => c.id === "ballari_rd");
  const saved = ballari && best.id !== "ballari_rd" ? ballari.total_eta_min - best.total_eta_min : 0;
  if (plan.overall.fog_score >= 70) {
    return saved > 0
      ? `Dense KIA fog (${Math.round(plan.kia_snapshot.visibility_m)} m vis). ${best.name.split(" (")[0]} saves ~${saved} min vs Ballari Rd.`
      : `Dense fog expected (${Math.round(plan.kia_snapshot.visibility_m)} m vis). Check airline Fog Care waivers.`;
  }
  if (plan.overall.rain_score >= 55) {
    return saved > 0
      ? `Heavy rain (${plan.hebbal_snapshot.precipitation_mm.toFixed(1)} mm/hr). Bypass saves ~${saved} min of Hebbal slowdown.`
      : `Wet corridors expected. Leave on the earlier window for Hebbal traffic.`;
  }
  return saved > 0
    ? `Clear skies ahead. Take ${best.name.split(" (")[0]} to avoid ~${saved} min of Hebbal construction.`
    : `Smooth conditions across Devanahalli with standard road buffer included.`;
}

function RouteCard({
  corridor,
  maxEta,
  expanded,
  onToggle,
}: {
  corridor: CorridorResult;
  maxEta: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const pct = (v: number) => `${(v / maxEta) * 100}%`;
  return (
    <article className={`rcard ${corridor.recommended ? "best" : ""}`}>
      <button type="button" className="rcard-main" onClick={onToggle} aria-expanded={expanded}>
        <div className="rcard-info">
          <div className="rcard-title-row">
            <h3>{corridor.name.replace(" (NH-44) via Hebbal", " · Hebbal").replace(" (AC Airport Bus)", "")}</h3>
            {corridor.recommended && <span className="rec-badge">Best route</span>}
          </div>
          <span className="rcard-sub">{corridor.mode} · {corridor.cost_label}</span>
        </div>

        <div className="rcard-times">
          <div className="rt-block">
            <span className="rt-lbl">Drive</span>
            <strong className="mono">{corridor.total_eta_min} min</strong>
          </div>
          <div className="rt-block">
            <span className="rt-lbl">Leave by</span>
            <strong className="mono">{corridor.leave_by_display}</strong>
          </div>
        </div>

        <span className="rcard-plus" aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>

      <div className="rcard-bar-wrap">
        <div className="rcard-bar">
          <i className="b-base" style={{ width: pct(corridor.breakdown.base_min) }} />
          <i className="b-works" style={{ width: pct(corridor.breakdown.construction_min) }} />
          <i className="b-fog" style={{ width: pct(corridor.breakdown.fog_min) }} />
          <i className="b-rain" style={{ width: pct(corridor.breakdown.rain_min) }} />
          <i className="b-peak" style={{ width: pct(corridor.breakdown.traffic_peak_min) }} />
        </div>
        <div className="rcard-chips mono">
          <span>{corridor.breakdown.base_min} base</span>
          {corridor.breakdown.construction_min > 0 && <span>+{corridor.breakdown.construction_min} works</span>}
          {corridor.breakdown.fog_min > 0 && <span>+{corridor.breakdown.fog_min} fog</span>}
          {corridor.breakdown.rain_min > 0 && <span>+{corridor.breakdown.rain_min} rain</span>}
          {corridor.breakdown.traffic_peak_min > 0 && <span>+{corridor.breakdown.traffic_peak_min} peak</span>}
          <span>+{corridor.extra_buffer_min} buffer</span>
        </div>
      </div>

      {expanded && (
        <div className="rcard-drawer">
          <div>
            <span>Works &amp; advisories</span>
            <p>{corridor.notes[0]}</p>
          </div>
          <div>
            <span>Drainage &amp; visibility</span>
            <p>{corridor.notes[1]}</p>
          </div>
          <div>
            <span>Corridor conditions</span>
            <p className="mono">
              <span className="nowrap">{Math.round(corridor.corridor_weather.visibility_m)} m vis</span>
              {" · "}
              <span className="nowrap">{corridor.corridor_weather.precipitation_mm.toFixed(1)} mm/hr</span>
              {" · "}
              <span className="nowrap">{corridor.corridor_weather.wind_kmh} km/h</span>
            </p>
          </div>
        </div>
      )}
    </article>
  );
}

export function RoutesPage({ plan, loading, mode, onModeChange, onNavigate }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const maxEta = useMemo(() => {
    if (!plan) return 120;
    return Math.max(...plan.corridors.map((c) => c.total_eta_min + c.extra_buffer_min), 90);
  }, [plan]);

  return (
    <section className="subpage" aria-label="Airport route comparison">
      <div className="subpage-head">
        <div>
          <p className="eyebrow-sm">Departure plan</p>
          <h1 className="page-title">Choose your route</h1>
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

      {mode !== "live" && (
        <div className="scenario-strip" role="status">
          <span>
            <strong>{mode === "fog_surge" ? "Dec 12 Fog Replay:" : "Heavy Rain Replay:"}</strong>{" "}
            {mode === "fog_surge"
              ? "Simulating 85–125 m Devanahalli radiation fog."
              : "Simulating 14.2 mm/hr rain across Hebbal & Ballari Rd."}
          </span>
          <button type="button" onClick={() => onModeChange("live")}>Reset to live</button>
        </div>
      )}

      {!plan ? (
        <div className="loading-slab">Loading routes for your trip…</div>
      ) : (
        <div className={loading ? "split-layout soft-fade" : "split-layout"}>
          {/* Atmospheric Left Rail (Ref 1 & Ref 2 inspiration) */}
          <aside className="summary-rail" style={{ backgroundImage: `url(${mistHero})` }}>
            <div className="rail-scrim" aria-hidden="true" />
            <div className="rail-content">
              <div className="rail-top">
                <span className={`tone-pill tone-${plan.overall.risk_level}`}>
                  {plan.overall.risk_level === "critical"
                    ? "Severe risk"
                    : plan.overall.risk_level === "high"
                    ? "High risk"
                    : plan.overall.risk_level === "moderate"
                    ? "Moderate"
                    : "Clear"}
                </span>
                <span className="rail-origin">{plan.origin.name.split(" (")[0]}</span>
              </div>

              <div className="rail-clock-block">
                <span className="rail-kicker">Leave by</span>
                <div className="rail-clock mono">{plan.recommended_corridor.leave_by_display}</div>
                <span className="rail-countdown">
                  {countdown(plan.recommended_corridor.leave_by_iso)} · {plan.recommended_corridor.leave_by_date}
                </span>
              </div>

              <p className="rail-note">{conciseReason(plan)}</p>

              <dl className="rail-stats">
                <div>
                  <dt>Est. flight delay</dt>
                  <dd className="mono">{plan.flight.delay_est_low_min}–{plan.flight.delay_est_high_min} min</dd>
                </div>
                <div>
                  <dt>Reach airport by</dt>
                  <dd className="mono">{plan.flight.arrive_by_display}</dd>
                </div>
                <div>
                  <dt>KIA visibility</dt>
                  <dd className="mono">{Math.round(plan.kia_snapshot.visibility_m)} m</dd>
                </div>
              </dl>

              <div className="rail-actions">
                <button type="button" className="btn-accent" onClick={() => onNavigate("alerts")}>
                  Set wake-up alert
                </button>
                <button type="button" className="btn-ghost" onClick={() => onNavigate("forecast")}>
                  24h forecast →
                </button>
              </div>
            </div>
          </aside>

          {/* Right: Spacious Corridor Stack */}
          <div className="routes-stack">
            <div className="stack-legend" aria-hidden="true">
              <span><i className="b-base" />Base</span>
              <span><i className="b-works" />Works</span>
              <span><i className="b-fog" />Fog</span>
              <span><i className="b-rain" />Rain</span>
              <span><i className="b-peak" />Peak</span>
            </div>

            {plan.corridors.map((c) => (
              <RouteCard
                key={c.id}
                corridor={c}
                maxEta={maxEta}
                expanded={expandedId === c.id}
                onToggle={() => setExpandedId((cur) => (cur === c.id ? null : c.id))}
              />
            ))}

            <button type="button" className="edit-trip-link" onClick={() => onNavigate("home")}>
              ← Change neighborhood or flight time
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
