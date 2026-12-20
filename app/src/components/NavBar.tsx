export type RouteId = "home" | "routes" | "forecast" | "alerts";

interface Props {
  route: RouteId;
  onNavigate: (r: RouteId) => void;
  overlay?: boolean;
}

const NAV_ITEMS: { id: RouteId; label: string }[] = [
  { id: "home", label: "Overview" },
  { id: "routes", label: "Routes" },
  { id: "forecast", label: "Forecast" },
  { id: "alerts", label: "Alerts" },
];

export function NavBar({ route, onNavigate, overlay = false }: Props) {
  return (
    <header className={overlay ? "nav nav-overlay" : "nav nav-solid"}>
      <div className="nav-inner">
        <a
          href="#/"
          className="nav-brand"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("home");
          }}
        >
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M4 13.5c2.2-2.2 4.8-2.2 7 0s4.8 2.2 7 0" />
              <path d="M6 17.5h12" opacity="0.7" />
              <circle cx="15.5" cy="8.5" r="2.5" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <span className="brand-title">FogToFlight</span>
          <span className="brand-code mono">BLR</span>
        </a>

        <nav className="nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#/${item.id === "home" ? "" : item.id}`}
              className={route === item.id ? "nav-link active" : "nav-link"}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <button
          type="button"
          className="nav-cta"
          onClick={() => onNavigate(route === "home" ? "routes" : "alerts")}
        >
          {route === "home" ? "Plan trip" : "Get alerts"}
        </button>
      </div>
    </header>
  );
}
