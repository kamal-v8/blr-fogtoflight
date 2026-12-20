import { useState } from "react";
import type { TimelinePoint } from "../types";

interface Props {
  points: TimelinePoint[];
}

function catmullRomPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

export function ForecastChart({ points }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points.length) return null;

  const width = 940;
  const height = 270;
  const pad = { top: 34, right: 20, bottom: 42, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xAt = (i: number) => pad.left + (i / Math.max(1, points.length - 1)) * plotW;
  const yAt = (score: number) => pad.top + plotH - (Math.min(100, Math.max(0, score)) / 100) * plotH;

  const curvePts = points.map((p, i) => ({ x: xAt(i), y: yAt(p.fog_risk) }));
  const smoothPath = catmullRomPath(curvePts);
  const fillPath = `${smoothPath} L${xAt(points.length - 1).toFixed(1)},${(pad.top + plotH).toFixed(1)} L${pad.left},${(
    pad.top + plotH
  ).toFixed(1)} Z`;

  const flightIdx = points.findIndex((p) => p.is_flight_hour);
  const activeIdx = hoverIdx ?? (flightIdx >= 0 ? flightIdx : 0);
  const activePt = points[activeIdx];
  const stepW = plotW / points.length;

  return (
    <div className="fc-wrap">
      <div className="fc-top">
        <div className="fc-readout" aria-live="polite">
          <span className="fc-hour mono">{activePt.hour_label}</span>
          {activePt.is_flight_hour && <span className="fc-pin-pill">Flight hour</span>}
          <span className="fc-metric">
            Visibility <strong className="mono">{activePt.visibility_m >= 1000 ? `${(activePt.visibility_m / 1000).toFixed(1)} km` : `${Math.round(activePt.visibility_m)} m`}</strong>
          </span>
          <span className="fc-metric">
            Rain <strong className="mono">{activePt.rain_mm.toFixed(1)} mm/hr</strong>
          </span>
          <span className="fc-metric">
            Fog risk <strong className="mono">{activePt.fog_risk}</strong>
          </span>
        </div>

        <div className="fc-legend" aria-hidden="true">
          <span><i className="fc-leg-dot amber" />Fog curve</span>
          <span><i className="fc-leg-bar blue" />Rain intensity</span>
          <span><i className="fc-leg-pin" />Flight pin</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="fc-svg"
        role="img"
        aria-label="Smooth 24-hour fog risk curve and rain intensity step bars"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="mistFogGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f2a65a" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#f2a65a" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id="mistRainGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#76a9ce" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#76a9ce" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        {/* Quiet 75+ disruption threshold hairline */}
        <line x1={pad.left} y1={yAt(75)} x2={pad.left + plotW} y2={yAt(75)} className="fc-threshold" />
        <text x={pad.left + plotW} y={yAt(75) - 8} textAnchor="end" className="fc-zone-lbl">
          HIGH RISK THRESHOLD (75)
        </text>

        {/* Minimal horizontal guides */}
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={pad.left} y1={yAt(v)} x2={pad.left + plotW} y2={yAt(v)} className="fc-grid" />
            <text x={pad.left - 12} y={yAt(v) + 4} textAnchor="end" className="fc-axis">
              {v}
            </text>
          </g>
        ))}

        {/* Step rain bars (Ref 8 inspiration) */}
        {points.map((p, i) => {
          const h = (p.rain_risk / 100) * plotH;
          if (h < 3) return null;
          return (
            <rect
              key={`r-${p.time}`}
              x={xAt(i) - stepW * 0.34}
              y={pad.top + plotH - h}
              width={stepW * 0.68}
              height={h}
              rx={4}
              fill="url(#mistRainGrad)"
              opacity={activeIdx === i ? 1 : 0.72}
            />
          );
        })}

        {/* Smooth atmospheric fog curve (Ref 4 inspiration) */}
        <path d={fillPath} fill="url(#mistFogGlow)" />
        <path d={smoothPath} fill="none" className="fc-line" />

        {/* Flight hour vertical marker */}
        {flightIdx >= 0 && (
          <g>
            <line
              x1={xAt(flightIdx)}
              y1={pad.top - 10}
              x2={xAt(flightIdx)}
              y2={pad.top + plotH}
              className="fc-flight-line"
            />
            <circle cx={xAt(flightIdx)} cy={yAt(points[flightIdx].fog_risk)} r={11} className="fc-halo" />
            <circle cx={xAt(flightIdx)} cy={yAt(points[flightIdx].fog_risk)} r={5} className="fc-dot" />
          </g>
        )}

        {/* Active hover indicator */}
        {hoverIdx !== null && hoverIdx !== flightIdx && (
          <g>
            <line x1={xAt(hoverIdx)} y1={pad.top} x2={xAt(hoverIdx)} y2={pad.top + plotH} className="fc-hover-line" />
            <circle cx={xAt(hoverIdx)} cy={yAt(points[hoverIdx].fog_risk)} r={4.5} className="fc-dot-hover" />
          </g>
        )}

        {/* Clean sparse x-axis labels + temperature ticks */}
        {points.map((p, i) => (
          <g
            key={`x-${p.time}`}
            onMouseEnter={() => setHoverIdx(i)}
            style={{ cursor: "crosshair" }}
          >
            <rect x={xAt(i) - stepW / 2} y={pad.top - 10} width={stepW} height={plotH + 38} fill="transparent" />
            {i % 3 === 0 && (
              <text x={xAt(i)} y={height - 12} textAnchor="middle" className="fc-axis">
                {p.hour_label}
              </text>
            )}
            {i % 3 === 0 && (
              <text x={xAt(i)} y={pad.top - 16} textAnchor="middle" className="fc-temp-tick">
                {Math.round(p.temperature_c)}°
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
