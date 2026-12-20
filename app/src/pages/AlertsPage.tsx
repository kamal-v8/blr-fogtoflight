import { FormEvent, useState } from "react";
import { subscribeAlert } from "../api";
import type { HealthResponse, ModeId, TripPlan } from "../types";

interface Props {
  plan: TripPlan | null;
  health: HealthResponse | null;
  originId: string;
  flightType: "domestic" | "international";
  mode: ModeId;
}

export function AlertsPage({ plan, health, originId, flightType, mode }: Props) {
  const [email, setEmail] = useState("");
  const [threshold, setThreshold] = useState(55);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!plan) return;
    setSubmitting(true);
    setFeedback(null);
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
      setFeedback({ kind: "ok", text: res.message });
      setEmail("");
    } catch (err) {
      setFeedback({ kind: "err", text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="subpage" aria-label="Wake-up alerts and AWS architecture">
      <div className="subpage-head">
        <div>
          <p className="eyebrow-sm">Automation &amp; cloud</p>
          <h1 className="page-title">Alerts &amp; AWS pipeline</h1>
        </div>
      </div>

      <div className="alerts-grid">
        <div className="surface-card">
          <h2 className="card-heading">Get notified before fog traps you</h2>
          <p className="card-desc">
            Amazon EventBridge polls Open-Meteo every 15 minutes. When visibility drops or rain slows your corridor past your threshold, AWS SNS emails your updated leave-by time.
          </p>

          {plan && (
            <div className="trip-chip">
              <span>{plan.origin.name.split(" (")[0]} → KIA</span>
              <span className="mono">{plan.flight.time_display} · {plan.flight.date_display}</span>
            </div>
          )}

          <form className="sns-form" onSubmit={handleSubmit}>
            <div className="lf-field">
              <label htmlFor="sns-email">Email address</label>
              <input
                id="sns-email"
                type="email"
                required
                placeholder="you@college.edu.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="lf-field">
              <label htmlFor="sns-thresh">
                Trigger when risk reaches <strong className="mono">{threshold}/100</strong>
              </label>
              <input
                id="sns-thresh"
                type="range"
                min={25}
                max={90}
                step={5}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="calm-slider"
              />
            </div>

            <button type="submit" className="btn-accent full" disabled={submitting || !plan}>
              {submitting ? "Subscribing via SNS..." : "Activate email alert"}
            </button>

            {feedback && (
              <p className={feedback.kind === "ok" ? "fb ok" : "fb err"} role="status">
                {feedback.text}
              </p>
            )}
          </form>
        </div>

        <div className="surface-card">
          <h2 className="card-heading">How this runs on AWS</h2>
          <p className="card-desc">
            Zero-dependency Python 3.12 Lambdas deployed via CloudFormation (<code className="mono">infra/template.yaml</code>).
          </p>

          <ol className="aws-steps">
            <li>
              <span className="mono as-idx">01</span>
              <div>
                <strong>Amazon EventBridge</strong>
                <span>Scheduled poll every 15 minutes</span>
              </div>
              <span className="as-state">Active</span>
            </li>
            <li>
              <span className="mono as-idx">02</span>
              <div>
                <strong>Ingest Lambda</strong>
                <span>Fetches Open-Meteo (KIA, Hebbal, East BLR)</span>
              </div>
              <span className="as-state">Live</span>
            </li>
            <li>
              <span className="mono as-idx">03</span>
              <div>
                <strong>Amazon DynamoDB</strong>
                <span>Snapshots, 48h TTL logs &amp; alert subs</span>
              </div>
              <span className="as-state">{health?.table_configured ? "Connected" : "Local mode"}</span>
            </li>
            <li>
              <span className="mono as-idx">04</span>
              <div>
                <strong>API Gateway + Risk Lambda</strong>
                <span>Coupled fog, rain &amp; construction engine</span>
              </div>
              <span className="as-state">
                {health?.aws_region && health.aws_region !== "local" ? health.aws_region : "Local mode"}
              </span>
            </li>
            <li>
              <span className="mono as-idx">05</span>
              <div>
                <strong>Amazon SNS</strong>
                <span>Threshold-breach email notifications</span>
              </div>
              <span className="as-state">{health?.sns_configured ? "Armed" : "Local mode"}</span>
            </li>
          </ol>

          <div className="health-strip mono">
            <span>API: {health?.ok ? "Healthy" : "Ready"}</span>
            <span>Source: {health?.weather_source || "open-meteo-live"}</span>
            <span>Age: {health ? `${health.staleness.staleness_minutes}m` : "0m"}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
