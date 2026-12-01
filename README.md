# AEGIS UAV COMMAND

An agentic AI-assisted disaster assessment and emergency response coordination system built with Next.js, TypeScript, Leaflet, and Gemini Vision.

## Overview

In the immediate aftermath of a flood or storm, emergency operations coordinators need to turn raw aerial imagery into actionable decisions: **what** is damaged, **where** it is located in real-world coordinates, **which** areas require attention first, and **where** to route response teams around blocked roads.

AEGIS UAV COMMAND combines structured vision detection, camera/bounds georeferencing, OpenStreetMap road and facility context, and a 5-agent reasoning pipeline in a single tactical interface.

## Key Capabilities

- **Structured Vision Detection (`lib/gemini.ts`)**: Analyzes uploaded UAV or satellite imagery (resized client-side to `<= 1600px` JPEG) to detect `person`, `vehicle`, `building`, `road`, `flooded_area`, and `debris` with severity (`none`, `minor`, `major`, `destroyed`), confidence scores, and stable `det-001` IDs.
- **Dual Georeferencing (`lib/georef.ts`)**:
  - **UAV Oblique (Camera Model)**: Projects pixel detections through roll, pitch, and yaw rotations onto a flat ground plane at `altitude_m`, converting East/North metre offsets to WGS84 `lat`/`lon`.
  - **Georeferenced Imagery**: Linearly interpolates pixel coordinates within supplied `west`, `south`, `east`, `north` bounds (pre-configured with `public/samples/sample.json` CC BY 4.0 metadata).
- **Georeferencing Validation**: Includes both **synthetic validation** (Monte Carlo GNSS + attitude noise benchmark against a `10 m` target) and an interactive **real-imagery validation** tool for comparing clicked image landmarks against known OSM coordinates.
- **Multisource Geodata & Routing (`lib/geodata.ts`)**: Fetches nearby hospitals, shelters, and primary/secondary/tertiary roads via the OpenStreetMap Overpass API (`8s` timeout) with a bundled offline fallback (`data/osm-cache.json`). Computes driving routes via OSRM (`8s` timeout, straight-line fallback) and flags corridors intersecting detected flood or debris hazards with alternative detour waypoints.
- **5-Agent Coordination (`lib/agents/`)**: Deterministic code (`computeSceneMetrics`) computes object counts, facility distances, and zone priority scores. Five modular agents (`ImageInterpreter`, `DamageAnalyst`, `SpatialReasoner`, `Prioritizer`, `ResponsePlanner`) exchange structured JSON, validate every cited detection ID, and fall back safely if model output is incomplete.
- **Tactical Interface & Exports**: Light Flip7-inspired interface (`#EFF8F7` surface, `#FFF8E7` cream inputs, teal/coral/gold accents) with a Leaflet map, simulated unit dispatch console, explainable resource assignment table, and client-side **GeoJSON** / **CSV** downloads.

## Architecture

```mermaid
flowchart LR
  UI["Tactical UI (Next.js + Leaflet)"] -->|JPEG <=1600px + Telemetry| VAL["Payload & Range Validation (lib/analyze-validation.ts)"]
  VAL -->|Parallel| Vision["Gemini Vision (lib/gemini.ts)"]
  VAL -->|Parallel 8s timeout| OSM["OSM Overpass / osm-cache.json (lib/geodata.ts)"]
  Vision -->|Detections det-001...| Georef["Georeferencing (lib/georef.ts)"]
  Georef -->|WGS84 Lat/Lon| Orch["5-Agent Orchestrator (lib/agents/orchestrator.ts)"]
  OSM --> Orch
  Orch -->|8s timeout + Detour| OSRM["OSRM Routing / Straight-Line Fallback"]
  OSRM --> UI
```

## Tech Stack

- **Framework**: Next.js 16 (App Router, TypeScript, `--webpack` build)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`)
- **AI**: `@google/genai` (`gemini-2.5-flash` default, configurable via `GEMINI_MODEL`)
- **Mapping & Geodata**: Leaflet (dynamic client import, `ssr: false`), OpenStreetMap Overpass API, OSRM
- **Testing**: Node built-in test runner (`node --test lib/__tests__/*.test.ts`)

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Set `GEMINI_API_KEY` in `.env.local` (never committed to git). Optionally override `GEMINI_MODEL` (defaults to `gemini-2.5-flash`).

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Run verification checks**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm test
   npm run build
   ```

## Usage

1. Upload a UAV/satellite image (JPEG, PNG, or WebP) or click **Load sample**.
2. Select **UAV oblique (camera model)** or **Georeferenced imagery** and adjust telemetry or WGS84 bounds if needed.
3. Click **Analyze Imagery** to run live Gemini Vision + Overpass geodata + 5-agent planning, or click **Simulate Demo** to run the full georeferencing, OSM fallback, and routing pipeline offline without consuming API quota.
4. Inspect detections on the canvas and Leaflet map, review the **Response plan** and **Agent Execution Trace**, or export **GeoJSON** / **CSV**.

## Data & Simulation Notice

- **Live vs. Simulated Data**: Gemini Vision detections and live Overpass/OSRM queries use real external APIs when reachable. The bundled sample image (`public/sample-uav.jpg`), response unit roster/capacities (`data/mock-resources.json`), and exposed population figures (`data/mock-population.json`) are **assumed/simulated** and labeled as such in the UI.
- **Attribution**: Map tiles © OpenStreetMap contributors. Sample georeferencing metadata (`public/samples/sample.json`) uses CC BY 4.0 attribution fields (`https://openaerialmap.org/`).

## Limitations

- **Light theme only**: The interface uses a light teal/coral/gold theme (`#EFF8F7` surface, `#FFF8E7` inputs) with standard OpenStreetMap tiles.
- **Flat-ground assumption**: Oblique UAV georeferencing intersects a flat ground plane at `altitude_m` below the UAV without Digital Elevation Model (DEM) terrain correction.
- **API quota**: Live Gemini inference depends on `GEMINI_API_KEY` rate/daily limits; **Simulate Demo** provides an offline demonstration path when quota is unavailable.

## Deliverables Coverage

| Deliverable | Status | Notes |
| :--- | :--- | :--- |
| Image upload, client resize, and telemetry defaults | **MATCH** | Resizes to max 1600px JPEG; range-validated in `lib/analyze-validation.ts` |
| Object and damage detection (`Gemini`) | **MATCH** | `person`, `vehicle`, `building`, `road`, `flooded_area`, `debris` (`temperature: 0`, retry/backoff) |
| Georeferencing (`lib/georef.ts`) and synthetic validation | **MATCH** | Pinhole camera model + linear bounds interpolation; synthetic validation `<= 10 m` passes |
| Real-imagery validation and OpenAerialMap metadata | **MATCH** | `public/samples/sample.json` wired into Georeferenced imagery & validation panel |
| GeoJSON and CSV exports | **MATCH** | Generated in memory via `toGeoJson()` / `toCsv()` and downloaded via `Blob` |
| OSM Overpass and OSRM with 8s timeout and fallbacks | **MATCH** | Implemented in `lib/geodata.ts` with `data/osm-cache.json` and straight-line/detour fallback |
| 5 cooperating AI agents (`lib/agents/`) | **MATCH** | Modular `ImageInterpreter`, `DamageAnalyst`, `SpatialReasoner`, `Prioritizer`, `ResponsePlanner` + `orchestrator.ts` |
| Accessible Leaflet UI | **MATCH** | 3-column desktop, 360px mobile, WAI-ARIA tablist, skip link, `prefers-reduced-motion` |
| Public GitHub repository and Vercel deployment | **PARTIAL** | Pushed to GitHub (`main`); live Vercel deployment pending |
