# BLR FogToFlight

> **Winter Hacks 2026** (WeMakeDevs × AWS Builder Center · Bharat Builds Tour Event 03)
> Bengaluru winter fog, unseasonal rain & airport-corridor commute guard for **Kempegowda International Airport (KIA)**.

---

## Why We Built This

In **mid-December 2026** (Dec 10–12), dense winter radiation fog around Devanahalli (`12.4–13°C`, visibility dropping to **50–125m**) delayed **58–75+ flights for three straight days** at KIA — compounding **18-month Ballari Rd / Hebbal elevated corridor & tunnel construction curbs** started in November 2026.

For students flying home for winter break and daily Bengaluru airport commuters, a static maps ETA fails when **airport fog delays**, **unseasonal rain waterlogging**, and **road construction bottlenecks** collide.

**BLR FogToFlight** answers one question clearly:

> **When should I actually leave my neighborhood, which corridor avoids the worst delay, and should I check airline Fog Care waivers?**

---

## Architecture (Serverless AWS)

```mermaid
flowchart LR
    EB["Amazon EventBridge<br/>(rate: 15 minutes)"] --> ING["AWS Lambda (Python 3.12)<br/>ingest_lambda.py"]
    OM["Open-Meteo API<br/>(Devanahalli, Hebbal, East BLR)"] --> ING
    ING --> DDB["Amazon DynamoDB<br/>(WEATHER#LATEST, WEATHER#LOG, ALERT#SUB)"]
    ING -->|"risk >= threshold"| SNS["Amazon SNS<br/>(Email Alerts)"]

    USER["Commuter Browser<br/>(React + Vite + TS)"] --> S3["Amazon S3<br/>(Static Website Hosting)"]
    USER --> APIGW["Amazon API Gateway<br/>(HTTP API)"]
    APIGW --> API["AWS Lambda (Python 3.12)<br/>api_lambda.py"]
    API --> DDB
    API -->|"POST /alerts"| SNS
```

### AWS Services Used
- **Amazon EventBridge** — scheduled 15-minute weather polling rule (`rate(15 minutes)`)
- **AWS Lambda (Python 3.12, zero pip dependencies)** — `ingest_lambda.py` and `api_lambda.py`
- **Amazon DynamoDB** — on-demand single-table storage (`WEATHER#LATEST`, 48h TTL `WEATHER#LOG`, `ALERT#SUB`)
- **Amazon API Gateway (HTTP API v2)** — CORS-enabled `/health`, `/meta`, `/plan`, `/alerts`
- **Amazon SNS** — real email confirmation + threshold-breach departure alerts
- **Amazon S3** — static frontend hosting + Lambda release artifact storage
- **AWS CloudFormation** — reproducible Infrastructure-as-Code (`infra/template.yaml`)

---

## Core Features
- **Live Open-Meteo Telemetry (No API Key)** — pulls hourly visibility, temperature, dew-point spread, precipitation/rain, wind & gusts for **Devanahalli (KIA)**, **Hebbal/Ballari Rd**, and **Budigere/Whitefield**.
- **Coupled Fog + Rain + Construction Risk Engine (`backend/shared.py`)** — combines KIA CAT-III visibility thresholds (`< 125m` takeoff halt, `< 300m` severe), pre-dawn radiation-fog signature (`temp - dew_point`), corridor rain multipliers, and Nov 2026 Hebbal construction penalties.
- **10 Bengaluru Neighborhoods × 4 Corridors** — compares **Ballari Rd (NH-44)**, **Hennur–Thanisandra–Begur**, **Budigere Cross**, and **BMTC Vayu Vajra (KIAS fixed-fare bus)** with stacked ETA breakdowns.
- **24-Hour Interactive SVG Fog & Rain Curve** — highlights flight hour and CAT-III critical danger zone.
- **Freshness & Confidence Badges** — tracks `staleness_minutes` and reading confidence (`high` / `medium` / `low`).
- **Transparent Replay Modes (for demos & stress tests):**
  - `Replay: Dec 12 Fog (90m)` — mirrors the Dec 10–12, 2026 radiation fog disruption
  - `Replay: Heavy Rain (14mm)` — simulates unseasonal Bengaluru rain & Hebbal slowdown
- **One-Click SNS Wake-Up Alerts** — saves subscription to DynamoDB & triggers real AWS SNS email confirmation.

---

## Run Locally

### 1. Run Backend Unit Tests
```bash
python3 -m unittest discover -s tests -v
```

### 2. Start Local API (wraps `api_lambda.py`)
```bash
python3 backend/local_server.py
# Listening on http://127.0.0.1:8787
```

### 3. Start Frontend Dev Server
```bash
cd app
npm install
npm run dev
# Open http://localhost:5173
```

---

## Deploy Live to AWS

Ensure AWS CLI is configured (`aws configure` + `aws sts get-caller-identity`), then run:

```bash
AWS_REGION=ap-south-1 ./infra/deploy.sh
```

The script automatically:
1. Creates an S3 artifacts bucket
2. Zips & uploads `backend/*.py`
3. Deploys `infra/template.yaml` via CloudFormation
4. Triggers the initial Open-Meteo ingest into DynamoDB
5. Builds `app/` with the live `VITE_API_BASE` URL
6. Syncs `app/dist/` to the S3 website bucket and prints your live URL

### Cleanup After Hackathon
```bash
aws s3 rm s3://<frontend-bucket> --recursive
aws s3 rm s3://<artifacts-bucket> --recursive
aws cloudformation delete-stack --stack-name blr-fogtoflight --region ap-south-1
```

---

## Data Sources & AI Tools Disclosure
- **Weather data:** [Open-Meteo](https://open-meteo.com/) free forecast API (no API key required).
- **Local context:** Publicly reported Bengaluru Nov–Dec 2026 news (KIA radiation fog delays Dec 10–12, 2026; BDA Ballari Rd/Hebbal elevated corridor works Nov 2026). Replay modes are explicitly labeled in the UI.
- **AI coding tools used (disclosed per Winter Hacks rules):** Antigravity (Google DeepMind coding agent) was used to scaffold the CloudFormation template, Python Lambdas, unit tests, React/Vite frontend, and documentation. All logic, architecture, and deployment were verified directly.

## License
MIT
