import { useEffect, useState } from "react";
import { fetchHealth, fetchMeta, fetchPlan } from "./api";
import { NavBar, type RouteId } from "./components/NavBar";
import { AlertsPage } from "./pages/AlertsPage";
import { ForecastPage } from "./pages/ForecastPage";
import { LandingPage } from "./pages/LandingPage";
import { RoutesPage } from "./pages/RoutesPage";
import type { HealthResponse, ModeId, Neighborhood, TripPlan } from "./types";

function defaultFlightLocalValue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(6, 30, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseHashRoute(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if (raw === "routes") return "routes";
  if (raw === "forecast") return "forecast";
  if (raw === "alerts") return "alerts";
  return "home";
}

export default function App() {
  const [route, setRoute] = useState<RouteId>(parseHashRoute);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [originId, setOriginId] = useState("koramangala");
  const [flightTime, setFlightTime] = useState(defaultFlightLocalValue);
  const [flightType, setFlightType] = useState<"domestic" | "international">("domestic");
  const [checkedBag, setCheckedBag] = useState(true);
  const [mode, setMode] = useState<ModeId>("live");

  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function navigate(next: RouteId) {
    setRoute(next);
    window.location.hash = next === "home" ? "#/" : `#/${next}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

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
        if (!cancelled) setPlan(data);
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

  return (
    <div className={route === "home" ? "shell shell-home" : "shell shell-app"}>
      <NavBar route={route} onNavigate={navigate} overlay={route === "home"} />

      {error && route !== "home" && (
        <div className="global-error" role="alert">
          Could not reach forecast API: {error}
        </div>
      )}

      {route === "home" && (
        <LandingPage
          neighborhoods={neighborhoods}
          originId={originId}
          onOriginChange={setOriginId}
          flightTime={flightTime}
          onFlightTimeChange={setFlightTime}
          flightType={flightType}
          onFlightTypeChange={setFlightType}
          checkedBag={checkedBag}
          onCheckedBagChange={setCheckedBag}
          mode={mode}
          onModeChange={setMode}
          plan={plan}
          loading={loading}
          onNavigate={navigate}
        />
      )}

      {route === "routes" && (
        <main className="app-main">
          <RoutesPage
            plan={plan}
            loading={loading}
            mode={mode}
            onModeChange={setMode}
            onNavigate={navigate}
          />
        </main>
      )}

      {route === "forecast" && (
        <main className="app-main">
          <ForecastPage
            plan={plan}
            loading={loading}
            mode={mode}
            onModeChange={setMode}
            onNavigate={navigate}
          />
        </main>
      )}

      {route === "alerts" && (
        <main className="app-main">
          <AlertsPage
            plan={plan}
            health={health}
            originId={originId}
            flightType={flightType}
            mode={mode}
          />
        </main>
      )}

      {route !== "home" && (
        <footer className="app-footer">
          <span>BLR FogToFlight · Winter Hacks 2026</span>
          <span>Live weather: Open-Meteo · Replay modes are clearly labeled</span>
        </footer>
      )}
    </div>
  );
}
