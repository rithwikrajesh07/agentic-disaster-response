"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import type { ResourceAssignment } from "@/lib/agents";
import type { OsmFacility } from "@/lib/geodata";
import type { GeoBounds, GeoreferencedDetection } from "@/lib/georef";
import type { DamageLevel } from "@/lib/types";
import {
  PriorityZone,
  SIMULATED_FACILITIES,
  SimulatedResource,
} from "./dashboard/types";

const DAMAGE_COLORS: Record<DamageLevel, string> = {
  none: "#22c55e",
  minor: "#eab308",
  major: "#f97316",
  destroyed: "#ef4444",
};

interface DisasterMapProps {
  lat: number;
  lon: number;
  altitudeM?: number;
  detections?: GeoreferencedDetection[];
  selectedId?: string | null;
  onSelectDetection?: (id: string | null) => void;
  bounds?: GeoBounds;
  zones?: PriorityZone[];
  resources?: SimulatedResource[];
  osmFacilities?: OsmFacility[];
  resourcePlan?: ResourceAssignment[];
}

export default function DisasterMap({
  lat,
  lon,
  altitudeM,
  detections = [],
  selectedId,
  onSelectDetection,
  bounds,
  zones = [],
  resources = [],
  osmFacilities = [],
  resourcePlan = [],
}: DisasterMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const initialCoordsRef = useRef({ lat, lon });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [initialCoordsRef.current.lat, initialCoordsRef.current.lon],
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const rafId = requestAnimationFrame(() => map.invalidateSize());
    const timer = setTimeout(() => map.invalidateSize(), 150);
    const handleResize = () => map.invalidateSize();
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Dashed analysis-radius circle around incident
    const radiusM = Math.max(180, (altitudeM ?? 120) * 1.8);
    L.circle([lat, lon], {
      radius: radiusM,
      color: "#22d3ee",
      weight: 1.5,
      dashArray: "6 6",
      fillColor: "#22d3ee",
      fillOpacity: 0.05,
    }).addTo(group);

    // Imagery bounds rectangle in georeferenced mode
    if (bounds) {
      L.rectangle(
        [
          [bounds.south, bounds.west],
          [bounds.north, bounds.east],
        ],
        {
          color: "#38bdf8",
          weight: 1.5,
          dashArray: "5 5",
          fillOpacity: 0.04,
        }
      ).addTo(group);
    }

    // UAV / Scene center marker (divIcon, keyboard accessible)
    const uavIcon = L.divIcon({
      className: "",
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#38bdf8;border:3px solid #040b16;box-shadow:0 0 0 3px rgba(56,189,248,0.45);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    L.marker([lat, lon], {
      icon: uavIcon,
      keyboard: true,
      title: `UAV Position (${lat.toFixed(5)}, ${lon.toFixed(5)})`,
      alt: "UAV Position",
    })
      .bindPopup(
        `<strong>UAV / Scene Center</strong><br/>Lat: ${lat.toFixed(6)}<br/>Lon: ${lon.toFixed(6)}${
          altitudeM !== undefined ? `<br/>Alt: ${altitudeM} m` : ""
        }`
      )
      .addTo(group);

    // Real/cached OSM facilities if available, otherwise labeled simulated fallback
    const facilitiesToShow =
      osmFacilities.length > 0
        ? osmFacilities.map((f) => ({
            id: f.id,
            name: f.name,
            kind: f.kind,
            lat: f.lat,
            lon: f.lon,
            isSimulated: false,
          }))
        : SIMULATED_FACILITIES.map((fac) => ({
            id: fac.id,
            name: fac.name,
            kind: fac.kind,
            lat: lat + fac.latOffset,
            lon: lon + fac.lonOffset,
            isSimulated: true,
          }));

    facilitiesToShow.forEach((fac) => {
      const isHosp = fac.kind === "hospital";
      const facIcon = L.divIcon({
        className: "",
        html: `<div style="width:24px;height:24px;border-radius:6px;background:${
          isHosp ? "#0284c7" : "#0d9488"
        };border:2px solid #e2e8f0;color:#ffffff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;">${
          isHosp ? "H" : "S"
        }</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([fac.lat, fac.lon], {
        icon: facIcon,
        keyboard: true,
        title: fac.name,
        alt: fac.name,
      })
        .bindPopup(
          `<strong>${fac.name}</strong><br/>${
            fac.isSimulated ? "Assumed/simulated facility" : "OpenStreetMap facility"
          }`
        )
        .addTo(group);
    });

    // OSRM / fallback routes from ResourcePlan if available, else straight lines to priority zones
    if (resourcePlan.length > 0) {
      resourcePlan.forEach((plan) => {
        const coords = plan.route.coordinates;
        if (coords.length < 2) return;
        const color = plan.route.route_blocked ? "#EF6C4A" : "#2BA8A2";
        L.polyline(coords, {
          color,
          weight: 6,
          opacity: 0.2,
        }).addTo(group);
        L.polyline(coords, {
          color,
          weight: 2.5,
          opacity: 0.95,
          dashArray: "8 6",
          className: "cc-route-line",
        })
          .bindPopup(
            `<strong>${plan.resource_id} → Zone #${plan.zone_rank}</strong><br/>` +
              `${plan.route.distance_m} m (${plan.route.source})<br/>` +
              (plan.route.route_blocked ? "⚠ Route hazard detected (see green detour)" : "Clear corridor")
          )
          .addTo(group);

        if (plan.route.route_blocked && plan.route.alternative_coordinates?.length) {
          L.polyline(plan.route.alternative_coordinates, {
            color: "#10b981",
            weight: 2.5,
            opacity: 0.9,
            dashArray: "4 4",
          })
            .bindPopup(
              `<strong>Alternative Detour: ${plan.resource_id} → Zone #${plan.zone_rank}</strong><br/>Bypasses ${plan.route.blocked_by_ids.join(", ")}`
            )
            .addTo(group);
        }

        const [bLat, bLon] = coords[0];
        const baseIcon = L.divIcon({
          className: "",
          html: `<div style="padding:2px 6px;border-radius:9999px;background:#FFF8E7;border:2px solid ${color};color:#0F172A;font-family:monospace;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.18);">${plan.resource_id}</div>`,
          iconSize: [56, 20],
          iconAnchor: [28, 10],
        });
        L.marker([bLat, bLon], {
          icon: baseIcon,
          keyboard: true,
          title: `${plan.resource_id} ${plan.resource_name}`,
          alt: `${plan.resource_id} base`,
        })
          .bindPopup(`<strong>${plan.resource_id} — ${plan.resource_name}</strong><br/>${plan.why}`)
          .addTo(group);
      });
    } else if (zones.length > 0 && resources.length > 0) {
      resources.forEach((unit, idx) => {
        const targetZone = zones[idx % zones.length];
        const baseLat = lat + unit.baseLatOffset;
        const baseLon = lon + unit.baseLonOffset;

        L.polyline(
          [
            [baseLat, baseLon],
            [targetZone.lat, targetZone.lon],
          ],
          { color: "#22d3ee", weight: 6, opacity: 0.22 }
        ).addTo(group);

        L.polyline(
          [
            [baseLat, baseLon],
            [targetZone.lat, targetZone.lon],
          ],
          {
            color: "#22d3ee",
            weight: 2.5,
            opacity: unit.status === "Assigned" ? 0.95 : 0.55,
            dashArray: "8 6",
            className: "cc-route-line",
          }
        )
          .bindPopup(
            `<strong>Simulated Route: ${unit.id} → Zone #${targetZone.rank}</strong><br/>Status: ${unit.status}`
          )
          .addTo(group);
      });
    }

    // Ranked pulsing markers for priority zones
    zones.forEach((zone) => {
      const zoneIcon = L.divIcon({
        className: "",
        html: `<div class="cc-zone-pulse" style="width:26px;height:26px;border-radius:9999px;background:${
          zone.rank === 1 ? "#FFD23F" : "#2BA8A2"
        };border:2px solid #0F172A;color:${
          zone.rank === 1 ? "#0F172A" : "#FFFFFF"
        };font-family:monospace;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;">${zone.rank}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker([zone.lat, zone.lon], {
        icon: zoneIcon,
        keyboard: true,
        title: `Priority Zone #${zone.rank}: ${zone.title} (Score ${zone.score})`,
        alt: `Priority Zone ${zone.rank}`,
      })
        .bindPopup(
          `<strong>Priority Zone #${zone.rank}</strong><br/>${zone.title}<br/>Score: ${zone.score}<br/>Evidence: ${zone.evidenceIds.join(", ")}`
        )
        .addTo(group);
    });

    // Georeferenced detection markers
    const latLngs: L.LatLngExpression[] = [[lat, lon]];
    detections.forEach((det) => {
      const color = DAMAGE_COLORS[det.damage_level] ?? "#38bdf8";
      const isSelected = selectedId === det.id;
      const marker = L.circleMarker([det.lat, det.lon], {
        radius: isSelected ? 10 : 6.5,
        color: isSelected ? "#ffffff" : "#040b16",
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      marker.bindPopup(
        `<strong>${det.id}: ${det.class}</strong> (${det.damage_level})<br/>` +
          `Lat: ${det.lat.toFixed(6)}, Lon: ${det.lon.toFixed(6)}<br/>` +
          `Conf: ${Math.round(det.confidence * 100)}%` +
          (det.description ? `<br/>${det.description}` : "")
      );

      if (onSelectDetection) {
        marker.on("click", () => onSelectDetection(det.id));
      }

      marker.addTo(group);
      latLngs.push([det.lat, det.lon]);
    });

    if (bounds) {
      map.fitBounds(
        [
          [bounds.south, bounds.west],
          [bounds.north, bounds.east],
        ],
        { padding: [20, 20], maxZoom: 18 }
      );
    } else if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28], maxZoom: 17 });
    } else {
      map.setView([lat, lon], 16);
    }
  }, [
    lat,
    lon,
    altitudeM,
    detections,
    selectedId,
    onSelectDetection,
    bounds,
    zones,
    resources,
    osmFacilities,
    resourcePlan,
  ]);

  return (
    <div className="relative w-full">
      <div
        ref={containerRef}
        style={{ minHeight: "340px", width: "100%" }}
        className="h-[340px] w-full rounded-xl border-2 border-[#2BA8A2]/35 bg-[#E8F6F5] lg:h-[540px]"
      />

      {/* Map Legend */}
      <div
        role="region"
        aria-label="Map legend"
        className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2BA8A2]/25 bg-[#FFF8E7] px-3 py-2 text-[11px] font-medium text-[#0F172A]"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-extrabold text-[#136F6A]">Legend:</span>
          <span>● Destroyed (red)</span>
          <span>● Major (orange)</span>
          <span>● Minor (yellow)</span>
          <span>● None (green)</span>
          <span>◎ Zone #</span>
          <span>H / S Facilities</span>
          <span>--- Routes</span>
        </div>
        <span className="text-[#475569]">&copy; OpenStreetMap contributors</span>
      </div>
    </div>
  );
}
