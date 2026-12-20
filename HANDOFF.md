# Winter Hacks 2026 — Master Handoff & Progress

> **Single Source of Truth.** Use this single file instead of splitting between `progress.md` and `handoff.md`.
> Updated after every meaningful milestone so any new session can resume cleanly at any time.

---

## 1. Current State (Resume Here)

- **Phase:** UI Overhaul COMPLETE & Visually Verified — Ready for Live AWS Deploy + Public Push!
- **Last Updated:** 2026-12-20 20:09 IST
- **Deadline:** **Today — Sunday, December 20, 2026, 23:59 IST** (~3h 50m remaining)
- **Immediate Next Step:**
  1. Deploy live to AWS project `375150810708` (`ap-south-1`):
     ```bash
     PATH="$HOME/.local/bin:$PATH" AWS_PROFILE=winterHacks AWS_REGION=ap-south-1 ./infra/deploy.sh
     ```
  2. Test live S3 website URL + trigger **1 real SNS email confirmation** (confirm inbox!).
  3. Create & push **public GitHub repo** (`gh repo create blr-fogtoflight --public --source=. --push`).
  4. Verify SheerID student status on AWS Builder Center.
  5. Record **<3-min YouTube demo video** (show live app — note real live **80 m fog forecast for 6 AM**! — replay toggles, SNS email, + AWS Console proof), check link in signed-out browser.
  6. Submit on `wemakedevs.org/aws/winter` before **23:00 IST**!

### UI Redesign Summary (v2 — Swiss Airport *Signaletik* / Kempegowda T2 Daylight)
- Replaced dark-neon card soup with a calm warm-stone architectural system (`#F6F4EF` canvas, `#FFFFFF` sheets, `1px` `#E2DDD3` hairlines, locked `#C84B11` signal-vermilion accent, `Instrument Sans` + tabular `IBM Plex Mono`).
- Instant 3-second hierarchy above the fold: single **Leave-By clock** (`02:59 AM`, countdown, plain-English bypass advice) + stacked 4-row flight facts (`Best route`, `Expected flight delay`, `Reach airport by`, `KIA weather`).
- Clean expandable route comparison table (with non-wrapping fares & delay-driver chips), 24h SVG chart starting from current IST hour (so `Your flight` `6 AM` pin renders in **Live** mode too!), and clean AWS pipeline list.
- Verified in real Chromium across desktop (`1440×900`) and mobile (`390×844`) with zero horizontal overflow across `Live` (real **80 m vis** tomorrow `6 AM`!), `Fog surge`, and `Heavy rain`.
- Local preview servers may still be running: API on `127.0.0.1:8787`, Vite on `127.0.0.1:5173`.

### Completed Artifacts
- `backend/shared.py` — Live Open-Meteo integration (verified live for Devanahalli/Hebbal/East BLR), coupled fog + rain + wind + Nov 2026 construction risk engine, 10 BLR neighborhoods, 4 corridors, replay modes (`fog_surge`, `rain_spike`), staleness confidence scoring.
- `backend/ingest_lambda.py` — EventBridge-scheduled (15m) Lambda storing `WEATHER#LATEST` + 48h TTL `WEATHER#LOG` in DynamoDB and dispatching threshold-breach SNS alerts.
- `backend/api_lambda.py` — Zero-dep HTTP API Lambda (`/health`, `/meta`, `/plan`, `/alerts`), lazy `boto3` import so tests run offline.
- `backend/local_server.py` — Local HTTP wrapper (`127.0.0.1:8787`) for instant local testing.
- `infra/template.yaml` + `infra/deploy.sh` — Pure CloudFormation IaC + one-command deploy (no SAM CLI required).
- `app/` — React 19 + Vite 6 + TypeScript frontend (`App.tsx`, `TimelineChart.tsx`, `api.ts`, `types.ts`, `styles.css`).
- `tests/test_engine.py` — 4/4 unit tests passing (`python3 -m unittest discover -s tests -v`).
- `README.md` — Full architecture diagram (Mermaid), local run, AWS deploy, cleanup, and AI tools disclosure.

### Locked Scope (No Scope Creep!)
- **Product:** **BLR FogToFlight** — Winter Weather & KIA Airport Commute Guard for Bengaluru
- **Unified Weather + Corridor Risk Engine** (single Open-Meteo API call, zero API keys):
  1. **Radiation Fog Risk** (Devanahalli visibility < 125m / 500m / 1000m + dew-point spread + calm winds)
  2. **Unseasonal Rain / Waterlogging Risk** (hourly precipitation mm/hr along each BLR corridor)
  3. **Wind / Storm Gust Risk** (wind speed/gusts)
  4. **Corridor Construction Delay** (Ballari Rd/Hebbal elevated corridor & tunnel works vs Hennur/Thanisandra/Old Airport alternatives)
- **Interactive Demo Modes (for judges):** Live Devanahalli/BLR forecast + `"Replay Dec 12 Fog Surge (90m vis)"` + `"Replay Heavy Rain & Hebbal Slowdown"`
- **Real AWS Stack (CloudFormation, no SAM install needed):**
  - `EventBridge` (15-min schedule) → `IngestLambda` (Python 3.12 stdlib) → `DynamoDB`
  - `API Gateway (HTTP API)` → `ApiLambda` (Leave-By engine, routes, alerts, replay)
  - `SNS` (real email alert when fog/rain pushes Leave-By earlier)
  - `S3` + static hosting (or `CloudFront`) for live frontend URL
- **Explicitly OUT of scope:** Auth/login walls, scraping airline sites, ticket OCR, live GPS tracking, chat UI, mobile app.

### Local Toolchain Check (2026-12-20 13:20 IST)
- `aws`: `/usr/bin/aws` (`aws-cli/1.46.1`) — default region `us-east-1`, **`sts get-caller-identity` failed with `InvalidClientTokenId`** (needs fresh credentials)
- `sam`: not installed (not needed — using pure `aws cloudformation package/deploy`)
- `node`: `v26.15.1` | `npm`: `12.2.3` | `python3`: `3.14.10` | `git`: `2.56.1` | `gh`: `2.108.0`

---

## 2. Architecture & Decisions Log

| Decision | Choice | Reason |
|---|---|---|
| Tracking file | Single `HANDOFF.md` (no `progress.md`) | Prevents drift; top section is always ready for instant session resume |
| Hackathon folder | `winter-hacks-2026/` | Dedicated self-contained project workspace |
| Target architecture | Pending idea confirmation | Serverless AWS-first (`EventBridge` + `Lambda` + `DynamoDB` + `API Gateway` + `SNS` + `Amplify`/static hosting + optional `Bedrock`) |

---

## 3. AWS Resources & Config

*(Record non-secret resource names, stack names, region, and live URLs here once deployed. Never paste AWS access keys or secret tokens.)*

- **Region:** TBD
- **Stack Name:** TBD
- **Live Frontend URL:** TBD
- **API Base URL:** TBD
- **Demo Video (YouTube):** TBD

---

## 4. Progress Log (Newest First)

- **2026-12-20 20:09 IST** — Overhauled UI to warm daylight Swiss airport *Signaletik* / Kempegowda T2 system (`Instrument Sans` + tabular `IBM Plex Mono`, single `#C84B11` accent, zero gradients/card soup). Fixed **Live mode 24h timeline bug** (now slices from current IST hour so the `6 AM` `Your flight` pin renders live — catching a **real `80 m` KIA fog forecast**!), visually inspected desktop (`1440×900`) & mobile (`390×844`) screenshots across `Live`, `Fog surge`, and `Heavy rain`, polished wrapping/chevron/pipeline labels, passed 4/4 tests + `vite build` (`681ms`), and committed cleanly to local git repo (`main`).
- **2026-12-20 16:11 IST** — Completed full **AWS Agent Toolkit** setup for profile **`winterHacks`** (project **`375150810708`**, selected Region **`ap-south-1`**): `aws login` succeeded, `sts get-caller-identity` verified, installed 28 default AWS skills, set `AWS_MCP_PROXY_PROFILES=winterHacks` across all 8 MCP configs, verified `list-available-skills`, and wrote `aws-starter-rules.md` into `AGENTS.md`. Ready to deploy **BLR FogToFlight** live!
- **2026-12-20 15:24 IST** — Installed **AWS CLI v2.44.5** to `/home/kamal/.local/bin/aws`, added `~/.local/bin` to `~/.bashrc`, configured profile `winterHacks` (`ap-south-1`). Browser `aws login` link expired after 10 min; ready to re-run when user is back at browser.
- **2026-12-20 14:29 IST** — Verified full local MVP end-to-end: 4/4 Python unit tests pass, CloudFormation YAML validates (14 AWS resources), local HTTP API returns valid plans across all modes, and React/Vite TypeScript production build succeeds in `695ms` (`75 kB` gzipped JS). Tuned `rain_spike` replay to cover `03:00–09:00` + `14:00–21:00` so default 6:30 AM flights immediately trigger heavy-rain alert (`100/100 critical`, recommends Budigere bypass from Whitefield). Ready for `aws configure` + live deploy.
- **2026-12-20 14:27 IST** — Built complete **BLR FogToFlight** MVP (`backend/`, `infra/template.yaml`, `infra/deploy.sh`, `app/`, `tests/`, `README.md`). Verified live Open-Meteo Devanahalli payload (`open-meteo-live`), passed 4/4 backend unit tests, and compiled Python Lambdas cleanly. Installing frontend npm dependencies to run TypeScript + Vite build check.
- **2026-12-20 13:20 IST** — Locked **BLR FogToFlight** with unified weather hazards (fog + rain + wind + Ballari Rd construction, zero extra APIs). Checked local toolchain (`aws-cli/1.46.1`, `node 26`, `npm 12`, `python3 3.14`, `git`, `gh`, no `sam`). Caught invalid AWS token (`InvalidClientTokenId`) early before building.
- **2026-12-20 12:45 IST** — Researched real Nov–Dec 2026 Bengaluru news (KIA radiation fog delays Dec 10–12, Ballari Rd/Hebbal construction curbs, Namma Metro Pink Line 100 km + overstay fines, Christmas/NYE CBD restrictions, rising PM2.5 + 68% two-wheeler registrations, BESCOM outages & road digging). Ranked 5 buildable hackathon ideas tailored to Bengaluru day-to-day users.
- **2026-12-20 12:25 IST** — Fetched & verified official Winter Hacks overview and rules from `wemakedevs.org/aws/winter` and `/aws/winter/rules`. Created `winter-hacks-2026/` workspace, `HANDOFF.md`, and `docs/hackathon-rules.md`. Proposed decisive build plan & timeline for final-day sprint.

---

## 5. Submission Checklist (Strict Deadline: Midnight IST Tonight)

- [ ] Working AWS-backed feature deployed live (and verified end-to-end)
- [ ] Public GitHub/GitLab repo with clean `README.md` (setup, architecture diagram, AWS services used, licenses/credits)
- [ ] Project writeup covering: problem, who it's for, build, **where AWS fits**, and **explicit list of AI coding tools used**
- [ ] Demo video **under 3 minutes**, uploaded to **YouTube** (public or unlisted), showing live app + AWS integration
- [ ] Video link tested in a **signed-out / incognito browser**
- [ ] Submitted once on the official Winter Hacks submission form before **23:59 IST**
- [ ] Student enrollment verified via SheerID on AWS Builder Center (mandatory; profile pic + bio recommended for badges)
