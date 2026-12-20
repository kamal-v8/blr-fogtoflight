import { FormEvent, useEffect, useMemo, useState } from "react";
import { fetchHealth, fetchMeta, fetchPlan, subscribeAlert } from "./api";
import { TimelineChart } from "./components/TimelineChart";
import type { CorridorResult, HealthResponse, ModeId, Neighborhood, RiskLevel, TripPlan } from "./types";

function defaultFlightLocalValue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(6, 30, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusWord(level: RiskLevel): string {
  if (level === "critical") return "Severe disruption risk";
  if (level === "high") return "High delay risk";
  if (level === "moderate") return "Moderate caution";
  return "Clear to go";
}

function formatCountdown(targetIso: string): string {
  const diffMs = new Date(targetIso).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return "";
  if (diffMs <= 0) return "Leave now";
  const totalMin = Math.floor(diffMs / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
}

function summarySentence(plan: TripPlan): string {
  const best = plan.recommended_corridor;
  const ballari = plan.corridors.find((c) => c.id === "ballari_rd");
  const savedMin = ballari && best.id !== "ballari_rd" ? ballari.total_eta_min - best.total_eta_min : 0;

  if (plan.overall.fog_score >= 70) {
    const bypass = savedMin > 0 ? ` Use ${best.name} to save ~${savedMin} min vs Ballari Rd.` : ` Take ${best.name}.`;
    return `Visibility near KIA drops to ${Math.round(plan.kia_snapshot.visibility_m)} m.${bypass} Check airline Fog Care waivers before leaving.`;
  }
  if (plan.overall.rain_score >= 55) {
    const bypass = savedMin > 0 ? ` ${best.name} avoids ~${savedMin} min of Hebbal slowdown.` : "";
    return `Heavy rain (${plan.hebbal_snapshot.precipitation_mm.toFixed(1)} mm/hr) expected along the airport corridor.${bypass}`;
  }
  if (savedMin > 0) {
    return `${best.name} is ~${savedMin} min quicker than Ballari Rd (NH-44) during active Hebbal construction works.`;
  }
  return `Conditions look steady across Devanahalli and north Bengaluru. Standard construction buffer is already included.`;
}

function splitClock(display: string): [string, string] {
  const parts = display.trim().split(/\s+/);
  return [parts[0] || display, parts[1] || ""];
}

function shortCorridorLabel(name: string): string {
  return name
    .replace(" (NH-44) via Hebbal", " · Hebbal")
    .replace(" (AC Airport Bus)", "")
    .replace(" – Devanahalli Bypass", " Bypass");
}

function CorridorRow({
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
  const total = corridor.total_eta_min + corridor.extra_buffer_min;
  const pct = (v: number) => `${(v / maxEta) * 100}%`;

  return (
    <div className={`route-row ${corridor.recommended ? "is-best" : ""} ${expanded ? "is-open" : ""}`}>
      <button
        type="button"
        className="route-row-btn"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <div className="col-name">
          <div className="route-title-line">
            <span className="route-name">{shortCorridorLabel(corridor.name)}</span>
            {corridor.recommended && <span className="best-tag">Best route</span>}
          </div>
          <span className="route-mode">{corridor.mode}</span>
        </div>

        <div className="col-eta mono">
          <strong>{corridor.total_eta_min} min</strong>
          <span className="cell-sub">+{corridor.extra_buffer_min}m buffer</span>
        </div>

        <div className="col-leave mono">
          <strong>{corridor.leave_by_display}</strong>
          <span className="cell-sub">{corridor.leave_by_date}</span>
        </div>

        <div className="col-bar">
          <div className="eta-bar" aria-label={`Total ${total} minutes`}>
            <i className="seg-base" style={{ width: pct(corridor.breakdown.base_min) }} />
            <i className="seg-const" style={{ width: pct(corridor.breakdown.construction_min) }} />
            <i className="seg-fog" style={{ width: pct(corridor.breakdown.fog_min) }} />
            <i className="seg-rain" style={{ width: pct(corridor.breakdown.rain_min) }} />
            <i className="seg-peak" style={{ width: pct(corridor.breakdown.traffic_peak_min) }} />
          </div>
          <div className="breakdown-chips mono">
            <span>{corridor.breakdown.base_min} base</span>
            {corridor.breakdown.construction_min > 0 && <span>+{corridor.breakdown.construction_min} works</span>}
            {corridor.breakdown.fog_min > 0 && <span>+{corridor.breakdown.fog_min} fog</span>}
            {corridor.breakdown.rain_min > 0 && <span>+{corridor.breakdown.rain_min} rain</span>}
            {corridor.breakdown.traffic_peak_min > 0 && <span>+{corridor.breakdown.traffic_peak_min} peak</span>}
          </div>
        </div>

        <div className="col-fare">
          <span className="mono fare-text">{corridor.cost_label}</span>
          <span className="chevron" aria-hidden="true">{expanded ? "−" : "+"}</span>
        </div>
      </button>

      {expanded && (
        <div className="route-details">
          <div className="detail-grid">
            <div>
              <span className="detail-k">Road &amp; works</span>
              <p>{corridor.notes[0]}</p>
            </div>
            <div>
              <span className="detail-k">Weather &amp; drainage</span>
              <p>{corridor.notes[1]}</p>
            </div>
            <div>
              <span className="detail-k">Corridor weather</span>
              <p className="mono">
                <span className="nowrap">{Math.round(corridor.corridor_weather.visibility_m)} m vis</span>
                {" · "}
                <span className="nowrap">{corridor.corridor_weather.precipitation_mm.toFixed(1)} mm/hr corridor</span>
                {" · "}
                <span className="nowrap">{corridor.corridor_weather.wind_kmh} km/h</span>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [originId, setOriginId] = useState("koramangala");
  const [flightTime, setFlightTime] = useState(defaultFlightLocalValue);
  const [flightType, setFlightType] = useState<"domestic" | "international">("domestic");
  const [checkedBag, setCheckedBag] = useState(true);
  const [mode, setMode] = useState<ModeId>("live");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [threshold, setThreshold] = useState(55);
  const [submitting, setSubmitting] = useState(false);
  const [alertFeedback, setAlertFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetchMeta()
      .then((m) => setNeighborhoods(m.neighborhoods))
      .catch(() => {});
    fetchHealth()
      .then(setHealth)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPlan({
      origin: originId,
      flightTime: `${flightTime}:00+05:30`,
      flightType,
      checkedBag,
      mode,
    })
      .then((data) => {
        if (!cancelled) {
          setPlan(data);
          setExpandedId(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [originId, flightTime, flightType, checkedBag, mode]);

  const maxEta = useMemo(() => {
    if (!plan) return 120;
    return Math.max(...plan.corridors.map((c) => c.total_eta_min + c.extra_buffer_min), 90);
  }, [plan]);

  async function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!plan) return;
    setSubmitting(true);
    setAlertFeedback(null);
    try {
      const res = await subscribeAlert({
        email,
        origin_id: originId,
        flight_time_iso: plan.flight.time_iso,
        flight_type: flightType,
        mode,
        risk_threshold: threshold,
        send_test: true,
      });
      setAlertFeedback({ kind: "ok", text: res.message });
      setEmail("");
    } catch (err) {
      setAlertFeedback({ kind: "err", text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <a href="#main-content" className="skip-link">Skip to departure plan</a>

      {/* Quiet airport-signage top bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="iata-mark mono" aria-hidden="true">BLR</span>
            <span className="brand-name">FogToFlight</span>
            <span className="brand-divider" aria-hidden="true">/</span>
            <span className="brand-dest">Kempegowda Int&apos;l (KIA)</span>
          </div>

          <div className="mode-switch" role="group" aria-label="Forecast scenario">
            <button
              type="button"
              className={mode === "live" ? "mode-btn active" : "mode-btn"}
              onClick={() => setMode("live")}
            >
              Live
            </button>
            <button
              type="button"
              className={mode === "fog_surge" ? "mode-btn active" : "mode-btn"}
              onClick={() => setMode("fog_surge")}
            >
              Fog surge
            </button>
            <button
              type="button"
              className={mode === "rain_spike" ? "mode-btn active" : "mode-btn"}
              onClick={() => setMode("rain_spike")}
            >
              Heavy rain
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="container">
        {mode !== "live" && (
          <div className="replay-notice" role="status">
            <strong>{mode === "fog_surge" ? "Historical replay." : "Weather stress test."}</strong>{" "}
            {mode === "fog_surge"
              ? "Showing the Dec 10–12, 2026 Devanahalli radiation fog surge (85–125 m visibility, 12.6°C) that delayed 58–75+ flights per day."
              : "Showing unseasonal Bengaluru rain (14.2 mm/hr) over Hebbal and active Ballari Rd construction curbs."}
            <button type="button" className="inline-reset" onClick={() => setMode("live")}>
              Return to live forecast
            </button>
          </div>
        )}

        {/* Single-line trip input bar */}
        <section className="trip-bar" aria-label="Trip details">
          <div className="trip-field grow">
            <label htmlFor="origin-select">From</label>
            <select id="origin-select" value={originId} onChange={(e) => setOriginId(e.target.value)}>
              {(neighborhoods.length
                ? neighborhoods
                : [{ id: "koramangala", name: "Koramangala (Sony Signal / Christ)", zone: "South-East", distance_km: 42 }]
              ).map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.distance_km} km)
                </option>
              ))}
            </select>
          </div>

          <div className="trip-field">
            <label htmlFor="flight-time">Flight departure (IST)</label>
            <input
              id="flight-time"
              type="datetime-local"
              value={flightTime}
              onChange={(e) => setFlightTime(e.target.value)}
            />
          </div>

          <div className="trip-field">
            <label>Trip</label>
            <div className="seg" role="group" aria-label="Flight type">
              <button
                type="button"
                className={flightType === "domestic" ? "seg-btn active" : "seg-btn"}
                onClick={() => setFlightType("domestic")}
              >
                Domestic
              </button>
              <button
                type="button"
                className={flightType === "international" ? "seg-btn active" : "seg-btn"}
                onClick={() => setFlightType("international")}
              >
                Int&apos;l
              </button>
            </div>
          </div>

          <div className="trip-field">
            <label>Bag</label>
            <button
              type="button"
              className={checkedBag ? "bag-btn active" : "bag-btn"}
              onClick={() => setCheckedBag((v) => !v)}
              aria-pressed={checkedBag}
            >
              {checkedBag ? "Checked (+15m)" : "Cabin only"}
            </button>
          </div>
        </section>

        {error && (
          <div className="error-notice" role="alert">
            <strong>Unable to reach the forecast API.</strong> {error}
          </div>
        )}

        {/* Loading skeleton matching final hero shape */}
        {!plan && loading && !error && (
          <section className="hero-sheet skeleton-sheet" aria-busy="true" aria-label="Loading departure plan">
            <div className="skel line-sm" />
            <div className="skel line-lg" />
            <div className="skel line-md" />
          </section>
        )}

        {plan && (
          <div className={loading ? "stack updating" : "stack"}>
            {/* HERO: The single answer every user came for */}
            <section className={`hero-sheet status-${plan.overall.risk_level}`} aria-label="Recommended departure time">
              <div className="hero-primary">
                <div className="hero-status-row">
                  <span className={`status-badge ${plan.overall.risk_level}`}>
                    {statusWord(plan.overall.risk_level)}
                  </span>
                  <span className="source-meta mono">
                    {plan.data_source === "open-meteo-live" ? "Live Open-Meteo" : "Replay"}
                    {" · "}
                    {plan.staleness.staleness_minutes === 0 ? "Updated just now" : `${plan.staleness.staleness_minutes}m ago`}
                  </span>
                </div>

                <div className="leave-kicker">LEAVE {plan.origin.name.split(" (")[0].toUpperCase()} BY</div>
                {(() => {
                  const [digits, meridiem] = splitClock(plan.recommended_corridor.leave_by_display);
                  return (
                    <div className="leave-display">
                      <span className="leave-clock mono">
                        {digits}
                        {meridiem && <span className="leave-am">{meridiem}</span>}
                      </span>
                      <div className="leave-side">
                        <span className="leave-countdown">{formatCountdown(plan.recommended_corridor.leave_by_iso)}</span>
                        <span className="leave-date mono">{plan.recommended_corridor.leave_by_date}</span>
                      </div>
                    </div>
                  );
                })()}

                <p className="hero-summary">{summarySentence(plan)}</p>

                <div className="hero-actions">
                  <a href="#alerts-section" className="btn-primary">
                    Set email alert
                  </a>
                  <a href="#routes-section" className="btn-secondary">
                    Compare all {plan.corridors.length} routes
                  </a>
                </div>
              </div>

              <dl className="hero-facts">
                <div className="fact-row">
                  <dt>Best route</dt>
                  <dd>
                    <strong>{shortCorridorLabel(plan.recommended_corridor.name)}</strong>
                    <span className="fact-note mono">{plan.recommended_corridor.total_eta_min} min drive</span>
                  </dd>
                </div>
                <div className="fact-row">
                  <dt>Expected flight delay</dt>
                  <dd>
                    <strong className="mono">
                      {plan.flight.delay_est_low_min}–{plan.flight.delay_est_high_min} min
                    </strong>
                    <span className="fact-note">Based on KIA fog &amp; rain</span>
                  </dd>
                </div>
                <div className="fact-row">
                  <dt>Reach airport by</dt>
                  <dd>
                    <strong className="mono">{plan.flight.arrive_by_display}</strong>
                    <span className="fact-note">{plan.flight.checkin_cutoff_min} min before {plan.flight.time_display}</span>
                  </dd>
                </div>
                <div className="fact-row">
                  <dt>KIA weather (flight hr)</dt>
                  <dd>
                    <strong className="mono">
                      {Math.round(plan.kia_snapshot.visibility_m)} m vis · {plan.kia_snapshot.temperature_c}°C
                    </strong>
                    <span className="fact-note mono">
                      Rain {plan.hebbal_snapshot.precipitation_mm.toFixed(1)} mm/hr · Dew spread {plan.kia_snapshot.dew_spread_c}°C
                    </span>
                  </dd>
                </div>
              </dl>
            </section>

            {/* ROUTE COMPARISON TABLE */}
            <section id="routes-section" className="sheet">
              <div className="sheet-head">
                <div>
                  <h2 className="section-title">Compare airport routes</h2>
                  <p className="section-sub">
                    Includes Nov 2026 Ballari Rd / Hebbal construction delays, fog speed caps, and rain slowdown. Click any route for details.
                  </p>
                </div>
                <div className="bar-legend" aria-hidden="true">
                  <span><i className="sw seg-base" />Base</span>
                  <span><i className="sw seg-const" />Works</span>
                  <span><i className="sw seg-fog" />Fog</span>
                  <span><i className="sw seg-rain" />Rain</span>
                  <span><i className="sw seg-peak" />Peak</span>
                </div>
              </div>

              <div className="route-table" role="region" aria-label="Airport corridor comparison">
                <div className="route-head" aria-hidden="true">
                  <span>Route</span>
                  <span>Drive time</span>
                  <span>Leave by</span>
                  <span>Delay breakdown</span>
                  <span style={{ textAlign: "right" }}>Est. fare</span>
                </div>
                {plan.corridors.map((c) => (
                  <CorridorRow
                    key={c.id}
                    corridor={c}
                    maxEta={maxEta}
                    expanded={expandedId === c.id}
                    onToggle={() => setExpandedId((cur) => (cur === c.id ? null : c.id))}
                  />
                ))}
              </div>
            </section>

            {/* 24-HOUR FORECAST CHART */}
            <section className="sheet">
              <TimelineChart points={plan.timeline} />

              {plan.advisories.length > 0 && (
                <div className="advisory-list">
                  {plan.advisories.map((a, idx) => (
                    <div key={idx} className="advisory-item">
                      <span className={`adv-mark ${a.severity}`} aria-hidden="true" />
                      <div>
                        <strong>{a.title}</strong>
                        <p>{a.body}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* ALERTS & SYSTEM SPEC */}
            <section id="alerts-section" className="bottom-band">
              <div className="sheet">
                <h2 className="section-title">Email me if leave time shifts</h2>
                <p className="section-sub">
                  AWS EventBridge checks Open-Meteo every 15 minutes. You get an Amazon SNS email when risk crosses your threshold.
                </p>

                <form className="alert-form" onSubmit={handleSubscribe}>
                  <div className="alert-input-row">
                    <label htmlFor="alert-email" className="sr-only">Email address</label>
                    <input
                      id="alert-email"
                      type="email"
                      required
                      placeholder="you@college.edu.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <button type="submit" className="btn-primary" disabled={submitting}>
                      {submitting ? "Saving..." : "Notify me"}
                    </button>
                  </div>

                  <div className="threshold-row">
                    <label htmlFor="threshold-range">
                      Alert when risk reaches <strong className="mono">{threshold}/100</strong>
                    </label>
                    <input
                      id="threshold-range"
                      type="range"
                      min={25}
                      max={90}
                      step={5}
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                    />
                  </div>

                  {alertFeedback && (
                    <p className={`form-feedback ${alertFeedback.kind}`} role="status">
                      {alertFeedback.text}
                    </p>
                  )}
                </form>
              </div>

              <div className="sheet aws-sheet">
                <h2 className="section-title">Live AWS pipeline</h2>
                <p className="section-sub">
                  Serverless stack defined in <code className="mono">infra/template.yaml</code>.
                </p>
                <ol className="pipeline-list">
                  <li>
                    <span className="step-k mono">01</span>
                    <strong>EventBridge</strong>
                    <span>Polls every 15 min</span>
                  </li>
                  <li>
                    <span className="step-k mono">02</span>
                    <strong>Ingest Lambda</strong>
                    <span>Open-Meteo live</span>
                  </li>
                  <li>
                    <span className="step-k mono">03</span>
                    <strong>DynamoDB</strong>
                    <span>{health?.table_configured ? "Connected" : "Local mode"}</span>
                  </li>
                  <li>
                    <span className="step-k mono">04</span>
                    <strong>API Gateway + Risk</strong>
                    <span>{health?.aws_region && health.aws_region !== "local" ? health.aws_region : "Local mode"}</span>
                  </li>
                  <li>
                    <span className="step-k mono">05</span>
                    <strong>Amazon SNS</strong>
                    <span>{health?.sns_configured ? "Armed" : "Local mode"}</span>
                  </li>
                </ol>
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="footer">
        <span>BLR FogToFlight · Winter Hacks 2026</span>
        <span>Live weather: Open-Meteo · Corridor advisories: Bengaluru Nov–Dec 2026 · Replay modes are labeled</span>
      </footer>
    </div>
  );
}
