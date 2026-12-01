import type { GeoreferencedDetection } from "@/lib/georef";
import type { DamageLevel } from "@/lib/types";

export type DashboardTab = "forces" | "surroundings" | "response" | "imagery";

export type ResourceType = "Ambulance" | "Rescue Boat" | "Rescue Team" | "Supply";

export interface SimulatedResource {
  id: string;
  name: string;
  type: ResourceType;
  status: "Standby" | "Assigned";
  capacity: string;
  baseLatOffset: number;
  baseLonOffset: number;
  assignedZoneId?: string;
}

export interface SimulatedFacility {
  id: string;
  name: string;
  kind: "hospital" | "shelter";
  latOffset: number;
  lonOffset: number;
}

export interface PriorityZone {
  id: string;
  rank: number;
  title: string;
  score: number;
  topDamage: DamageLevel;
  lat: number;
  lon: number;
  evidenceIds: string[];
}

export const INITIAL_SIMULATED_RESOURCES: SimulatedResource[] = [
  {
    id: "AMB-01",
    name: "ALS Unit Alpha",
    type: "Ambulance",
    status: "Standby",
    capacity: "2 patients",
    baseLatOffset: 0.0024,
    baseLonOffset: -0.0022,
  },
  {
    id: "AMB-02",
    name: "ALS Unit Bravo",
    type: "Ambulance",
    status: "Standby",
    capacity: "2 patients",
    baseLatOffset: -0.0019,
    baseLonOffset: 0.0026,
  },
  {
    id: "BOT-01",
    name: "Swiftwater Skiff 1",
    type: "Rescue Boat",
    status: "Standby",
    capacity: "6 evacuees",
    baseLatOffset: 0.0018,
    baseLonOffset: 0.0021,
  },
  {
    id: "SAR-01",
    name: "USAR Squad North",
    type: "Rescue Team",
    status: "Standby",
    capacity: "8 responders",
    baseLatOffset: -0.0023,
    baseLonOffset: -0.0018,
  },
  {
    id: "SUP-01",
    name: "Relief Convoy 4",
    type: "Supply",
    status: "Standby",
    capacity: "250 kits",
    baseLatOffset: 0.0027,
    baseLonOffset: 0.0006,
  },
];

export const SIMULATED_FACILITIES: SimulatedFacility[] = [
  {
    id: "FAC-H1",
    name: "District General Hospital (simulated)",
    kind: "hospital",
    latOffset: 0.0029,
    lonOffset: -0.0024,
  },
  {
    id: "FAC-S1",
    name: "Civic High School Shelter (simulated)",
    kind: "shelter",
    latOffset: -0.0025,
    lonOffset: 0.0025,
  },
];

const DAMAGE_WEIGHT: Record<DamageLevel, number> = {
  destroyed: 40,
  major: 25,
  minor: 10,
  none: 2,
};

/**
 * Derive ranked priority zones client-side from georeferenced detections for display.
 * Does not modify lib/ or API outputs.
 */
export function derivePriorityZones(
  detections: GeoreferencedDetection[]
): PriorityZone[] {
  if (!detections.length) return [];

  const buckets: Array<{
    key: string;
    title: string;
    items: GeoreferencedDetection[];
  }> = [
    {
      key: "life-safety",
      title: "Life-Safety & Stranded Persons",
      items: detections.filter((d) => d.class === "person"),
    },
    {
      key: "structural",
      title: "Structural Collapse Sector",
      items: detections.filter(
        (d) =>
          d.class === "building" &&
          (d.damage_level === "destroyed" || d.damage_level === "major")
      ),
    },
    {
      key: "access",
      title: "Flood & Road Blockage Corridor",
      items: detections.filter(
        (d) =>
          d.class === "flooded_area" ||
          d.class === "debris" ||
          (d.class === "road" && d.damage_level !== "none")
      ),
    },
    {
      key: "vehicles",
      title: "Stranded Vehicles & Minor Impact",
      items: detections.filter(
        (d) =>
          d.class === "vehicle" ||
          (d.class === "building" && d.damage_level === "minor")
      ),
    },
  ];

  const nonEmpty = buckets.filter((b) => b.items.length > 0);
  const scored = nonEmpty.map((b) => {
    const score = Math.min(
      100,
      b.items.reduce(
        (sum, d) =>
          sum + DAMAGE_WEIGHT[d.damage_level] + (d.class === "person" ? 30 : 0),
        0
      )
    );
    const lat = b.items.reduce((s, d) => s + d.lat, 0) / b.items.length;
    const lon = b.items.reduce((s, d) => s + d.lon, 0) / b.items.length;
    const order: DamageLevel[] = ["destroyed", "major", "minor", "none"];
    const topDamage =
      order.find((lvl) => b.items.some((i) => i.damage_level === lvl)) ?? "none";

    return {
      id: `ZONE-${b.key.toUpperCase()}`,
      title: b.title,
      score,
      topDamage,
      lat,
      lon,
      evidenceIds: b.items.map((i) => i.id),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((z, idx) => ({ ...z, rank: idx + 1 }));
}
