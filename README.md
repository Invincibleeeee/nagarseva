# NagarSeva — Civic Pulse & Equity-Weighted Grievance Platform

NagarSeva is a full-stack smart civic reporting, triage, and accountability platform built with **React + Vite**, **Node.js + Express**, and **PostgreSQL** (with automatic zero-config persistent **SQLite** fallback via Node's built-in `node:sqlite`).

---

## What Makes NagarSeva Unique (Research-Backed Architecture)

1. **Equity-Weighted Hazard Priority Index (EWHPI)** — [`backend/src/services/civicIntelligence.js`](backend/src/services/civicIntelligence.js)
   - Standard 311 civic portals suffer from socio-economic reporting bias: affluent wards file 3–5× more tickets per capita, starving underserved wards of repairs.
   - EWHPI scores every complaint (`0–100`) using 4 transparent, explainable components:
     - **Hazard & Cascade Risk (`0–35`)**: Category hazard + observed severity + cascading infrastructure triggers (transformers, live wires, flooding, sewage, ambulance corridors).
     - **Sensitive Infrastructure Proximity (`0–25`)**: Exponential distance-decay boost when near schools, hospitals, power substations, transit hubs, or trunk drains.
     - **Crowd Corroboration & SLA Pressure (`0–20`)**: Logarithmic witness boost + SLA deadline urgency.
     - **Ward Equity Bias Correction (`0–20`)**: Inverse reporting-propensity weighting scaled by Social Vulnerability Index (SVI).
   - Compare **Naive FIFO** vs. **EWHPI** queue ordering live on `/civic-pulse`.

2. **Spatial-Temporal Duplicate Clustering**
   - Uses **Haversine distance** (`≤ 350m`), **tokenized Jaccard + bigram text similarity**, and **perceptual image signatures** to detect matching active issues in real time as citizens type.
   - Turns duplicate reports into **+1 Crowd Corroborations** instead of flooding municipal work queues.

3. **Tamper-Evident SHA-256 Civic Ledger & Proof-of-Resolution Loop** — [`backend/src/services/civicLedger.js`](backend/src/services/civicLedger.js)
   - Every submission, corroboration, dispatch, and resolution appends a `SHA-256(prev_hash | payload)` block to `civic_ledger`.
   - Officers attach resolution notes/after-photos; closures remain provisional until citizens **Confirm Physical Resolution (1–5★)** or **Dispute & Reopen** (which escalates priority by `+12`).

---

## Quick Start

### 1. Backend
```bash
cd backend
npm install
npm run dev
```
- Runs on `http://localhost:5050` by default.
- Works out of the box with zero configuration using persistent SQLite (`backend/data/nagarseva.db`) and auto-seeds 8 municipal wards, 12 sensitive POIs, demo accounts, and 8 hash-chained complaints.
- **To connect PostgreSQL**: set `DATABASE_URL` in `backend/.env` (see `backend/.env.example`). The server automatically applies [`backend/src/db/schema.sql`](backend/src/db/schema.sql) and seeds initial data.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Runs on `http://localhost:5173` (with `/api` and `/uploads` proxied to `http://localhost:5050` via `vite.config.js`).

---

## Demo Accounts (1-Click on `/login`)

| Role | Email | Password |
| :--- | :--- | :--- |
| Citizen | `aarav@nagarseva.in` | `Citizen@123` |
| Municipal Officer | `officer@nagarseva.in` | `Officer@123` |
| Commissioner Admin | `admin@nagarseva.in` | `Admin@123` |
