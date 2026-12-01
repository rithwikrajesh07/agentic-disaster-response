# AEGIS UAV COMMAND — Agentic Disaster Assessment & Response

## Problem
Emergency operations coordinators need to know within minutes after a disaster: **what** is damaged, **where** it is located (`lat`/`lon`), **which** areas must be prioritized first, and **where** to deploy rescue teams while accounting for blocked roads and nearby facilities.

## Approach
- **Multisource Geodata (`lib/geodata.ts`)**: Queries OpenStreetMap Overpass API (`8s` timeout) for nearby hospitals, shelters, and primary/secondary/tertiary roads with a bundled offline fallback (`data/osm-cache.json`). Mock response units (`data/mock-resources.json`) and population density (`data/mock-population.json`) are explicitly labeled **assumed/simulated**.
- **Structured Vision Detection (`lib/gemini.ts`)**: Uses Gemini (`GEMINI_MODEL`, default `gemini-2.5-flash`) with `temperature: 0`, structured JSON schema, retry/backoff on transient errors, and `box_2d` `[ymin, xmin, ymax, xmax]` conversion to pixel coordinates with stable IDs (`det-001`, ...).
- **Dual Georeferencing Modes (`lib/georef.ts`)**:
  - **UAV oblique (camera model)**: Pinhole camera model projecting pixel centers through roll, pitch, and yaw rotations onto a flat ground plane at `altitude_m`, then converting East/North metre offsets to WGS84 `lat`/`lon`.
  - **Georeferenced imagery**: Linear interpolation of pixel position between `west`, `south`, `east`, `north` bounds.
- **Validation**:
  - **Synthetic validation**: `evaluateGeoref()` samples 40 synthetic points, applies Gaussian GNSS (`2.0 m`) and attitude (`1.0 deg`) noise, and verifies mean positional error against the `10 m` target (passes `<= 10 m` in unit tests).
  - **Real imagery validation**: Interactive reference-point panel (`validation on real imagery, N points`) comparing clicked image points against user-entered OSM coordinates.
- **5-Agent Coordination (`lib/agents.ts`)**: Deterministic code computes counts, distances, and priority scores; five focused Gemini agents (`ImageInterpreter`, `DamageAnalyst`, `SpatialReasoner`, `Prioritizer`, `ResponsePlanner`) exchange structured JSON, validate every cited detection ID, and fall back safely if an output is incomplete.

## Architecture

```mermaid
flowchart LR
  UI["Command-Centre UI (Next.js + Leaflet)"] -->|JPEG <=1600px + Metadata| API["POST /api/analyze"]
  API -->|Parallel| Vision["Gemini Vision (lib/gemini.ts)"]
  API -->|Parallel 8s timeout| OSM["OSM Overpass / osm-cache.json"]
  Vision -->|Detections| Georef["Georeferencing (lib/georef.ts)"]
  Georef -->|Lat/Lon Detections| Agents["5-Agent Pipeline (lib/agents.ts)"]
  OSM --> Agents
  Agents -->|8s timeout| OSRM["OSRM Routing / Straight-line Fallback"]
  OSRM --> UI
```

## How it works
1. Upload a UAV/satellite image (auto-resized client-side to max `1600px` JPEG) or click **Load sample**.
2. Choose **UAV oblique (camera model)** or **Georeferenced imagery** and enter telemetry or bounds (empty fields use labeled defaults).
3. Click **Analyze Imagery** to run Gemini Vision + Overpass geodata in parallel, georeference detections, run the 5-agent pipeline, and compute OSRM/fallback routes with hazard-blockage checks.
4. Inspect detections on the canvas overlay, dark tactical Leaflet map, Priority Zones, and Resource Plan table (with explainable **Why** rationale), toggle simulated dispatch in the Command Console, or export **GeoJSON** / **CSV**.

## Tech stack
- **Framework**: Next.js 16 (App Router, TypeScript, `--webpack` build)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`) + custom CSS command-centre tokens
- **AI**: `@google/genai` (`gemini-2.5-flash` default, configurable via `GEMINI_MODEL`)
- **Mapping & Geodata**: Leaflet (dynamic import, `ssr: false`), OpenStreetMap Overpass API, OSRM
- **Testing**: Node built-in test runner (`node --test lib/__tests__/*.test.ts`)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set your Gemini API key:
   ```bash
   cp .env.example .env.local
   # Edit .env.local and set GEMINI_API_KEY=...
   ```
3. Run locally:
   ```bash
   npm run dev
   ```
4. Run checks:
   ```bash
   npx tsc --noEmit
   npm run lint
   npm test
   npm run build
   ```

## Live demo
- **Deployment**: Pending Vercel deployment after GitHub push.
- > **Sample data notice:** The bundled sample image (`public/sample-uav.jpg`) is **AI-generated / simulated**, not real disaster footage. Its telemetry (`data/sample-metadata.json`) is **assumed/simulated**.

### Imagery Attribution
- Map data: `&copy; OpenStreetMap contributors`.
- Real OpenAerialMap sample attribution (author, licence, source URL, capture date) can be entered in **Georeferenced imagery** mode or supplied via `public/samples/sample.json`.

## Screenshots
- Verified desktop (`1440x900`) 3-column Command-Centre layout and mobile (`360x780`) single-column layout with dark OSM tiles, pulsing priority zone markers, and readiness ring.

## Limitations
- **Dark theme only:** The command-centre dashboard uses a dark-navy + cyan palette with CSS-inverted OpenStreetMap tiles; light mode is not provided.
- **Simulated operational data:** Bundled sample imagery, response units, capacity figures, and population density are **assumed/simulated**.
- **Flat-ground camera assumption:** Oblique UAV georeferencing assumes a flat ground plane at `altitude_m` below the UAV (no DEM/terrain elevation correction).
- **Gemini free-tier quota:** Live `/api/analyze` calls depend on `GEMINI_API_KEY` quota (20 RPD on `gemini-2.5-flash` Free Tier).

## Future scope
- Real OpenAerialMap sample bundle (`public/samples/`) and ground-truth 10 m validation benchmark.
- Digital Elevation Model (DEM) terrain-aware ray intersection for hilly areas.
- Client-side video keyframe sampling and before/after change detection.

## Deliverables coverage

| Deliverable | Status | Notes |
| :--- | :--- | :--- |
| **Image upload + client resize + metadata defaults** | **MATCH** | Resizes to max 1600px JPEG; labeled defaults in `app/api/analyze/route.ts` |
| **Object & damage detection (`Gemini`)** | **MATCH** | `person`, `vehicle`, `building`, `road`, `flooded_area`, `debris` + damage levels (`temperature: 0`, retry/backoff) |
| **Georeferencing (`lib/georef.ts`) + synthetic validation** | **MATCH** | Pinhole camera model + linear bounds interpolation; synthetic validation `<= 10 m` passes in `georef.test.ts` |
| **GeoJSON & CSV in-memory exports** | **MATCH** | Generated via `toGeoJson()` / `toCsv()` and downloaded via `Blob` |
| **OSM Overpass + OSRM with 8s timeout & fallbacks** | **MATCH** | Implemented in `lib/geodata.ts` with `data/osm-cache.json` and straight-line fallback |
| **5 cooperating AI agents + trace** | **MATCH** | `ImageInterpreter`, `DamageAnalyst`, `SpatialReasoner`, `Prioritizer`, `ResponsePlanner` in `lib/agents.ts` |
| **Command-centre Leaflet UI + accessibility** | **MATCH** | 3-column desktop, 360px mobile, WAI-ARIA tablist, skip link, `prefers-reduced-motion`, 0 console errors |
| **Real OpenAerialMap ground-truth validation** | **PARTIAL** | Interactive validation UI implemented (`validation on real imagery, N points`); awaiting real OAM sample file |
| **Public GitHub repo + Live Vercel deploy** | **NOT DONE** | Local `main` branch ready; awaiting GitHub remote URL and Vercel deployment |
