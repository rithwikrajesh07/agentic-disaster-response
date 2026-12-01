import osmCache from "../data/osm-cache.json" with { type: "json" };
import mockResources from "../data/mock-resources.json" with { type: "json" };
import mockPopulation from "../data/mock-population.json" with { type: "json" };
import { haversineDistanceM, type GeoreferencedDetection } from "./georef.ts";

export interface OsmFacility {
  id: string;
  name: string;
  kind: "hospital" | "shelter";
  lat: number;
  lon: number;
  distance_m?: number;
}

export interface OsmRoad {
  id: string;
  name: string;
  highway: string;
  lat: number;
  lon: number;
}

export interface OsmContext {
  source: "overpass_live" | "cached_fallback";
  attribution: string;
  facilities: OsmFacility[];
  roads: OsmRoad[];
}

export interface RouteResult {
  source: "osrm_live" | "straight_line_fallback";
  distance_m: number;
  duration_s: number;
  coordinates: Array<[number, number]>; // [lat, lon]
  route_blocked: boolean;
  blocked_by_ids: string[];
  alternative_coordinates?: Array<[number, number]>;
}

export interface AssumedResource {
  id: string;
  name: string;
  type: "Ambulance" | "Rescue Boat" | "Rescue Team" | "Supply";
  status: "Standby" | "Assigned";
  capacity_num: number;
  capacity: string;
  base_lat: number;
  base_lon: number;
  simulated_label: "assumed/simulated";
}

export interface AssumedPopulation {
  label: "assumed/simulated";
  density_per_km2: number;
  estimated_exposed_population: number;
  vulnerable_note: string;
}

const EXTERNAL_TIMEOUT_MS = 8000;

export function getAssumedResources(): AssumedResource[] {
  return mockResources.resources.map((r) => ({
    ...r,
    type: r.type as AssumedResource["type"],
    status: r.status as AssumedResource["status"],
    simulated_label: "assumed/simulated" as const,
  }));
}

export function getAssumedPopulation(): AssumedPopulation {
  return {
    label: "assumed/simulated",
    density_per_km2: mockPopulation.density_per_km2,
    estimated_exposed_population: mockPopulation.estimated_exposed_population,
    vulnerable_note: mockPopulation.vulnerable_note,
  };
}

function buildFallbackOsmContext(lat: number, lon: number): OsmContext {
  const distFromCache = haversineDistanceM(
    lat,
    lon,
    osmCache.center.lat,
    osmCache.center.lon
  );
  const dLat = distFromCache > 5000 ? lat - osmCache.center.lat : 0;
  const dLon = distFromCache > 5000 ? lon - osmCache.center.lon : 0;

  const facilities: OsmFacility[] = osmCache.facilities.map((f) => {
    const fLat = Number((f.lat + dLat).toFixed(6));
    const fLon = Number((f.lon + dLon).toFixed(6));
    return {
      id: f.id,
      name: f.name,
      kind: f.kind === "hospital" ? "hospital" : "shelter",
      lat: fLat,
      lon: fLon,
      distance_m: Math.round(haversineDistanceM(lat, lon, fLat, fLon)),
    };
  });

  const roads: OsmRoad[] = osmCache.roads.map((r) => ({
    id: r.id,
    name: r.name,
    highway: r.highway,
    lat: Number((r.lat + dLat).toFixed(6)),
    lon: Number((r.lon + dLon).toFixed(6)),
  }));

  return {
    source: "cached_fallback",
    attribution: osmCache.attribution,
    facilities,
    roads,
  };
}

export async function fetchOsmContext(
  lat: number,
  lon: number,
  radiusM = 1500,
  fetchImpl: typeof fetch = fetch
): Promise<OsmContext> {
  const query = `[out:json][timeout:7];(node["amenity"~"hospital|clinic|shelter|social_facility"](around:${radiusM},${lat},${lon});way["highway"~"primary|secondary|tertiary"](around:${radiusM},${lat},${lon}););out center 25;`;

  try {
    const res = await fetchImpl("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (!res.ok) {
      return buildFallbackOsmContext(lat, lon);
    }

    const data = (await res.json()) as {
      elements?: Array<{
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const elements = Array.isArray(data?.elements) ? data.elements : [];
    const facilities: OsmFacility[] = [];
    const roads: OsmRoad[] = [];

    for (const el of elements) {
      const eLat = el.lat ?? el.center?.lat;
      const eLon = el.lon ?? el.center?.lon;
      if (typeof eLat !== "number" || typeof eLon !== "number") continue;
      const tags = el.tags ?? {};

      if (tags.amenity) {
        const isHosp = tags.amenity === "hospital" || tags.amenity === "clinic";
        facilities.push({
          id: `osm-${el.id}`,
          name: tags.name || (isHosp ? "Nearby Hospital" : "Nearby Shelter"),
          kind: isHosp ? "hospital" : "shelter",
          lat: Number(eLat.toFixed(6)),
          lon: Number(eLon.toFixed(6)),
          distance_m: Math.round(haversineDistanceM(lat, lon, eLat, eLon)),
        });
      } else if (tags.highway) {
        roads.push({
          id: `osm-rd-${el.id}`,
          name: tags.name || `${tags.highway} road`,
          highway: tags.highway,
          lat: Number(eLat.toFixed(6)),
          lon: Number(eLon.toFixed(6)),
        });
      }
    }

    if (facilities.length === 0 && roads.length === 0) {
      return buildFallbackOsmContext(lat, lon);
    }

    facilities.sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0));

    return {
      source: "overpass_live",
      attribution: "© OpenStreetMap contributors",
      facilities: facilities.slice(0, 10),
      roads: roads.slice(0, 10),
    };
  } catch {
    return buildFallbackOsmContext(lat, lon);
  }
}

export function detectBlockedRoute(
  routeCoords: Array<[number, number]>,
  detections: GeoreferencedDetection[],
  thresholdM = 45
): {
  route_blocked: boolean;
  blocked_by_ids: string[];
  alternative_coordinates?: Array<[number, number]>;
} {
  const hazards = detections.filter(
    (d) =>
      d.class === "flooded_area" ||
      d.class === "debris" ||
      (d.class === "road" && d.damage_level !== "none")
  );
  if (hazards.length === 0 || routeCoords.length === 0) {
    return { route_blocked: false, blocked_by_ids: [] };
  }

  const blockedIds = new Set<string>();
  let sumLat = 0;
  let sumLon = 0;
  let hitCount = 0;
  for (const [rLat, rLon] of routeCoords) {
    for (const h of hazards) {
      if (haversineDistanceM(rLat, rLon, h.lat, h.lon) <= thresholdM) {
        blockedIds.add(h.id);
        sumLat += h.lat;
        sumLon += h.lon;
        hitCount += 1;
      }
    }
  }

  let alternative_coordinates: Array<[number, number]> | undefined;
  if (blockedIds.size > 0 && routeCoords.length >= 2) {
    const start = routeCoords[0];
    const end = routeCoords[routeCoords.length - 1];
    const hLat = sumLat / hitCount;
    const hLon = sumLon / hitCount;
    // Offset perpendicular to start->end vector by ~0.0009 deg (~100m) to bypass hazard
    const dLat = end[0] - start[0];
    const dLon = end[1] - start[1];
    const len = Math.hypot(dLat, dLon) || 1;
    const detourLat = Number((hLat + (-dLon / len) * 0.0009).toFixed(6));
    const detourLon = Number((hLon + (dLat / len) * 0.0009).toFixed(6));
    alternative_coordinates = [start, [detourLat, detourLon], end];
  }

  return {
    route_blocked: blockedIds.size > 0,
    blocked_by_ids: Array.from(blockedIds),
    alternative_coordinates,
  };
}

export async function fetchRoute(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
  detections: GeoreferencedDetection[] = [],
  fetchImpl: typeof fetch = fetch
): Promise<RouteResult> {
  const straightDist = Math.round(
    haversineDistanceM(fromLat, fromLon, toLat, toLon)
  );
  const straightCoords: Array<[number, number]> = [
    [fromLat, fromLon],
    [toLat, toLon],
  ];

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=full&geometries=geojson`;
    const res = await fetchImpl(url, {
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });

    if (!res.ok) {
      const blk = detectBlockedRoute(straightCoords, detections);
      return {
        source: "straight_line_fallback",
        distance_m: straightDist,
        duration_s: Math.round(straightDist / 8),
        coordinates: straightCoords,
        ...blk,
      };
    }

    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    const route = data?.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (!route || !Array.isArray(coords) || coords.length < 2) {
      const blk = detectBlockedRoute(straightCoords, detections);
      return {
        source: "straight_line_fallback",
        distance_m: straightDist,
        duration_s: Math.round(straightDist / 8),
        coordinates: straightCoords,
        ...blk,
      };
    }

    // OSRM GeoJSON returns [lon, lat]; convert to [lat, lon] for Leaflet
    const latLngCoords: Array<[number, number]> = coords.map(([lon, lat]) => [
      Number(lat.toFixed(6)),
      Number(lon.toFixed(6)),
    ]);
    const blk = detectBlockedRoute(latLngCoords, detections);

    return {
      source: "osrm_live",
      distance_m: Math.round(route.distance),
      duration_s: Math.round(route.duration),
      coordinates: latLngCoords,
      ...blk,
    };
  } catch {
    const blk = detectBlockedRoute(straightCoords, detections);
    return {
      source: "straight_line_fallback",
      distance_m: straightDist,
      duration_s: Math.round(straightDist / 8),
      coordinates: straightCoords,
      ...blk,
    };
  }
}
