# Agentic Disaster Response

## Problem

## Approach

- **Dual georeferencing modes** (`lib/georef.ts`):
  - **UAV oblique (camera model)**: Pinhole camera model projecting pixel centers through roll, pitch, and yaw rotations onto a flat ground plane at `altitude_m`, then converting East/North metre offsets to WGS84 `lat`/`lon`.
  - **Georeferenced imagery**: Linear interpolation of pixel position between `west`, `south`, `east`, `north` bounds.
- **Validation**:
  - **Synthetic validation**: `evaluateGeoref()` samples 40 synthetic points, applies Gaussian GNSS (`2.0 m`) and attitude (`1.0 deg`) noise, and checks mean positional error against the `10 m` target.
  - **Real imagery validation**: Interactive reference-point panel comparing clicked image points against user-entered OSM coordinates (`validation on real imagery, N points`).

## Architecture

## How it works

## Tech stack

## Setup

## Live demo

> **Sample data notice:** The bundled sample image (`public/sample-uav.jpg`) is **AI-generated / simulated**, not real disaster footage. Its telemetry (`data/sample-metadata.json`) is **assumed/simulated**.

### Imagery Attribution
- Real OpenAerialMap sample attribution (author, licence, source URL, capture date) will be displayed here and in the UI once `public/samples/sample.json` is supplied.

## Screenshots

## Limitations

- **Dark theme only:** The command-centre dashboard uses a dark-navy + cyan palette with CSS-inverted OpenStreetMap tiles; light mode is not provided.

## Future scope

## Deliverables coverage
