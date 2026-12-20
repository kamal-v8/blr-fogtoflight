# BLR FogToFlight — Demo Script (ElevenLabs) & Submission Writeup

## 1. Copy-Paste ElevenLabs Voiceover Script (~2 min 30 sec)

> **Recording tip:** Open `http://127.0.0.1:5173/` (or your live S3 URL once AWS activation completes) at `1440×900`, zoom 100%, hide bookmarks bar. Record screen silently in OBS while playing the ElevenLabs audio track (or drop both into CapCut/DaVinci).

---

### [0:00 – 0:22] Screen: `#/` Overview (Landing Hero)
Last week in Bengaluru, dense winter radiation fog around Devanahalli dropped visibility to 80 meters — delaying more than 58 to 75 flights a day for three straight days at Kempegowda International Airport. On top of that, 18 months of Ballari Road and Hebbal construction works turned early-morning airport runs into guesswork.

### [0:22 – 0:45] Screen: Interact with launcher (`Koramangala` → `06:30 AM` → `See routes & plan`)
This is BLR FogToFlight. Instead of a static maps ETA, it combines live Devanahalli fog, unseasonal Bengaluru rain, and Hebbal construction delays into one calm departure time. Pick your neighborhood, your flight time, and whether you're checking a bag — and you immediately get your recommended leave-by time.

### [0:45 – 1:15] Screen: `#/routes` — expand top route card, then toggle `Heavy rain`
On the Routes page, the left rail shows your exact leave-by clock, countdown, expected flight delay band, and KIA visibility. Notice how for tomorrow's 6:30 AM flight, live Open-Meteo data is already forecasting 80-meter fog at Devanahalli — so FogToFlight recommends bypassing Ballari Road via Hennur and Thanisandra, saving 12 minutes. Click any route to see road works, drainage risk, and corridor weather. Toggle Heavy rain, and the entire recommendation shifts instantly to Budigere Cross Bypass to dodge Hebbal waterlogging.

### [1:15 – 1:45] Screen: `#/forecast` — show `Live` 6 AM pin, hover curve, toggle `Fog surge`
On the 24-hour Forecast page, we visualize the exact window when visibility collapses. That amber curve tracks KIA fog risk using CAT-III takeoff thresholds and pre-dawn dew-point spread — peaking right on our 6 AM flight pin with a 0.1-degree dew spread and calm winds. Below it, concise advisories remind flyers to check airline Fog Care waivers before leaving home.

### [1:45 – 2:18] Screen: `#/alerts` — show SNS form + AWS pipeline (and quick AWS Console / CloudFormation tab!)
Finally, under the hood, BLR FogToFlight is built on serverless AWS. An Amazon EventBridge schedule triggers a zero-dependency Python 3.12 ingestion Lambda every 15 minutes to poll Open-Meteo and store snapshots and 48-hour TTL logs in Amazon DynamoDB. API Gateway invokes our risk engine Lambda to score fog, rain, and corridor delays on demand, and Amazon SNS sends threshold-breach wake-up emails when departure risk spikes. The entire 14-resource stack is defined cleanly in CloudFormation.

### [2:18 – 2:32] Screen: Return briefly to `#/` hero
One calm leave-by time, four Bengaluru corridors, live winter weather, and automated AWS alerts. That's BLR FogToFlight — built for Winter Hacks 2026.

---

## 2. Copy-Paste Hackathon Submission Writeup

**Project Name:** BLR FogToFlight  
**Tagline:** Live winter fog, unseasonal rain, and Hebbal construction commute guard for Bengaluru's Kempegowda International Airport (KIA).

**Problem & Who It's For:**  
In mid-December 2026 (Dec 10–12), dense early-morning radiation fog around Devanahalli pushed visibility down to 50–125 m and delayed 58–75+ flights daily at KIA — compounding active 18-month Ballari Rd / Hebbal elevated corridor construction curbs (Nov 2026). Students flying home for winter break and daily airport commuters need one clear answer: *when should I actually leave, which route avoids the worst delay, and should I check airline Fog Care waivers?*

**What We Built:**  
A calm, 4-page web application (`Overview`, `Routes`, `Forecast`, `Alerts`) backed by a coupled fog + rain + construction risk engine:
- **Live Open-Meteo telemetry** (no API key) for Devanahalli (KIA), Hebbal/Ballari Rd, and Whitefield/Budigere Cross.
- **CAT-III fog & radiation-fog modeling** using visibility thresholds (`<125 m`, `<300 m`, `<800 m`), dew-point spread, and wind calm.
- **Coupled rain & construction penalties** across 10 Bengaluru neighborhoods × 4 corridors (Ballari Rd, Hennur–Thanisandra, Budigere Cross, and BMTC Vayu Vajra).
- **24-hour interactive SVG curve** starting from the current IST hour with flight-hour pin, temperature ticks, and rain intensity bars.
- **Transparent replay toggles** (`Fog surge` mirroring Dec 12, 2026 and `Heavy rain` stress test) and reading staleness/confidence badges.

**Where AWS Fits:**  
The complete serverless stack is authored as Infrastructure-as-Code in `infra/template.yaml` (AWS CloudFormation, 14 resources, `ap-south-1`):
- **Amazon EventBridge** (`rate(15 minutes)`) triggers scheduled weather ingestion.
- **AWS Lambda (Python 3.12, zero pip dependencies)** runs `ingest_lambda.py` (weather ingest + SNS threshold checks) and `api_lambda.py` (`/health`, `/meta`, `/plan`, `/alerts`).
- **Amazon DynamoDB** stores `WEATHER#LATEST`, 48h TTL `WEATHER#LOG`, and `ALERT#SUB`.
- **Amazon API Gateway (HTTP API v2)** exposes CORS-enabled routes.
- **Amazon SNS** handles email alert confirmation and threshold-breach departure warnings.
- **Amazon S3** hosts the static React/Vite frontend and Lambda release package.

**AI Coding Tools Disclosed:**  
- **Antigravity** (Google DeepMind coding agent) — used to scaffold backend Lambdas, CloudFormation IaC, unit tests, React/Vite multi-page UI, and documentation.
- **ElevenLabs** — used for demo video voiceover narration.
- All code, architecture, weather data integration, and UI states were reviewed and tested directly.
