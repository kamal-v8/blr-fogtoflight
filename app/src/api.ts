import type { HealthResponse, MetaResponse, ModeId, TripPlan } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/+$/, "") || "/api";

export async function fetchMeta(): Promise<MetaResponse> {
  const res = await fetch(`${API_BASE}/meta`);
  if (!res.ok) throw new Error(`Failed to load meta (${res.status})`);
  return res.json();
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error(`Failed to load health (${res.status})`);
  return res.json();
}

export async function fetchPlan(params: {
  origin: string;
  flightTime: string;
  flightType: "domestic" | "international";
  checkedBag: boolean;
  mode: ModeId;
}): Promise<TripPlan> {
  const qs = new URLSearchParams({
    origin: params.origin,
    flightTime: params.flightTime,
    flightType: params.flightType,
    checkedBag: String(params.checkedBag),
    mode: params.mode,
  });
  const res = await fetch(`${API_BASE}/plan?${qs.toString()}`);
  if (!res.ok) throw new Error(`Failed to load trip plan (${res.status})`);
  return res.json();
}

export async function subscribeAlert(payload: {
  email: string;
  origin_id: string;
  flight_time_iso: string;
  flight_type: "domestic" | "international";
  mode: ModeId;
  risk_threshold: number;
  send_test: boolean;
}): Promise<{ ok: boolean; id: string; sns_status: string; message: string }> {
  const res = await fetch(`${API_BASE}/alerts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Subscription failed (${res.status})`);
  return data;
}
