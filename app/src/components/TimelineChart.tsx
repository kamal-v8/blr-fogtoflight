import { useState } from "react";
import type { TimelinePoint } from "../types";

interface Props {
  points: TimelinePoint[];
}

export function TimelineChart({ points }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points.length) return null;

  const width = 920;
  const height = 230;
  const pad = { top: 24, right: 18, bottom: 34, left: 40 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xAt = (i: number) => pad.left + (i / Math.max(1, points.length - 1)) * plotW;
  const yAt = (score: number) => pad.top + plotH - (Math.min(100, Math.max(0, score)) / 100) * plotH;

  const fogPath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(p.fog_risk).toFixed(1)}`)
    .join(" ");

  const fogArea = `${fogPath} L${xAt(points.length - 1).toFixed(1)},${(pad.top + plotH).toFixed(1)} L${pad.left},${(
    pad.top + plotH
  ).toFixed(1)} Z`;

  const flightIdx = points.findIndex((p) => p.is_flight_hour);
  const activeIdx = hoverIdx ?? (flightIdx >= 0 ? flightIdx : 0);
  const activePt = points[activeIdx];

  const barW = Math.max(5, Math.min(18, plotW / points.length - 10));

  return (
    <div className="chart-shell">
      <div className="chart-top">
        <div>
          <h2 className="section-title">Next 24 hours</h2>
          <p className="section-sub">
            Fog risk at Devanahalli (KIA) and rain risk along Hebbal. Hover any hour to inspect visibility.
          </p>
        </div>

        <div className="chart-legend" aria-hidden="true">
          <span><i className="leg-line fog" /> Fog risk</span>
          <span><i className="leg-bar rain" /> Rain risk</span>
          <span><i className="leg-pin" /> Your flight</span>
        </div>
      </div>

      <div className="chart-readout" aria-live="polite">
        <span className="readout-time mono">{activePt.hour_label}</span>
        <span className="readout-sep" aria-hidden="true">/</span>
        <span>Visibility <strong className="mono">{Math.round(activePt.visibility_m)} m</strong></span>
        <span>Rain <strong className="mono">{activePt.rain_mm.toFixed(1)} mm/hr</strong></span>
        <span>Temp <strong className="mono">{activePt.temperature_c}°C</strong></span>
        <span>Dew spread <strong className="mono">{activePt.dew_spread_c}°C</strong></span>
        <span>Wind <strong className="mono">{activePt.wind_kmh} km/h</strong></span>
        {activePt.is_flight_hour && <span className="readout-tag">Flight hour</span>}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="timeline-svg"
        role="img"
        aria-label="24-hour fog risk and rain risk forecast for Kempegowda International Airport and Hebbal corridor"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Subtle critical threshold band */}
        <rect
          x={pad.left}
          y={yAt(100)}
          width={plotW}
          height={yAt(75) - yAt(100)}
          className="svg-danger-band"
        />
        <text x={pad.left + 8} y={yAt(90)} className="svg-zone-label">
          HIGH DISRUPTION ZONE (75–100 RISK)
        </text>

        {/* Hairline Y grid */}
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={pad.left} y1={yAt(v)} x2={pad.left + plotW} y2={yAt(v)} className="svg-grid" />
            <text x={pad.left - 10} y={yAt(v) + 4} textAnchor="end" className="svg-axis">
              {v}
            </text>
          </g>
        ))}

        {/* Rain risk bars */}
        {points.map((p, i) => {
          const h = (p.rain_risk / 100) * plotH;
          if (h < 2) return null;
          return (
            <rect
              key={`r-${p.time}`}
              x={xAt(i) - barW / 2}
              y={pad.top + plotH - h}
              width={barW}
              height={h}
              rx={2}
              className="svg-rain-bar"
              opacity={activeIdx === i ? 0.92 : 0.45}
            />
          );
        })}

        {/* Fog risk subtle tint + crisp line */}
        <path d={fogArea} className="svg-fog-area" />
        <path d={fogPath} fill="none" className="svg-fog-line" />

        {/* Flight hour vertical pin */}
        {flightIdx >= 0 && (
          <g>
            <line
              x1={xAt(flightIdx)}
              y1={pad.top - 4}
              x2={xAt(flightIdx)}
              y2={pad.top + plotH}
              className="svg-flight-line"
            />
            <circle
              cx={xAt(flightIdx)}
              cy={yAt(points[flightIdx].fog_risk)}
              r={5.5}
              className="svg-flight-dot"
            />
          </g>
        )}

        {/* Active hover hairline */}
        {hoverIdx !== null && hoverIdx !== flightIdx && (
          <g>
            <line
              x1={xAt(hoverIdx)}
              y1={pad.top}
              x2={xAt(hoverIdx)}
              y2={pad.top + plotH}
              className="svg-hover-line"
            />
            <circle
              cx={xAt(hoverIdx)}
              cy={yAt(points[hoverIdx].fog_risk)}
              r={4.5}
              className="svg-hover-dot"
            />
          </g>
        )}

        {/* X ticks + accessible hover targets */}
        {points.map((p, i) => (
          <g
            key={`x-${p.time}`}
            onMouseEnter={() => setHoverIdx(i)}
            onFocus={() => setHoverIdx(i)}
            style={{ cursor: "crosshair" }}
          >
            <rect
              x={xAt(i) - plotW / points.length / 2}
              y={pad.top}
              width={plotW / points.length}
              height={plotH + 24}
              fill="transparent"
            />
            {i % 3 === 0 && (
              <text x={xAt(i)} y={height - 9} textAnchor="middle" className="svg-axis">
                {p.hour_label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
