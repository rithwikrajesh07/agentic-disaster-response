"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import type { GeoBounds, GeoreferencedDetection } from "@/lib/georef";
import type { DamageLevel } from "@/lib/types";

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
}

export default function DisasterMap({
  lat,
  lon,
  altitudeM,
  detections = [],
  selectedId,
  onSelectDetection,
  bounds,
}: DisasterMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lon],
      zoom: 17,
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

    // UAV position marker
    const uavIcon = L.divIcon({
      className: "uav-marker",
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#38bdf8;border:3px solid #0f172a;box-shadow:0 0 0 3px rgba(56,189,248,0.4);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    L.marker([lat, lon], { icon: uavIcon })
      .bindPopup(
        `<strong>UAV / Scene Center</strong><br/>Lat: ${lat.toFixed(6)}<br/>Lon: ${lon.toFixed(6)}${
          altitudeM !== undefined ? `<br/>Alt: ${altitudeM} m` : ""
        }`
      )
      .addTo(group);

    // Georeferenced detection markers
    const latLngs: L.LatLngExpression[] = [[lat, lon]];
    detections.forEach((det) => {
      const color = DAMAGE_COLORS[det.damage_level] ?? "#38bdf8";
      const isSelected = selectedId === det.id;
      const marker = L.circleMarker([det.lat, det.lon], {
        radius: isSelected ? 10 : 7,
        color: isSelected ? "#ffffff" : "#0f172a",
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.9,
      });

      marker.bindPopup(
        `<strong>${det.class}</strong> (${det.damage_level})<br/>` +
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
      map.fitBounds(L.latLngBounds(latLngs), { padding: [24, 24], maxZoom: 18 });
    } else {
      map.setView([lat, lon], 17);
    }
  }, [lat, lon, altitudeM, detections, selectedId, onSelectDetection, bounds]);

  return (
    <div
      ref={containerRef}
      style={{ minHeight: "320px", width: "100%" }}
      className="h-[320px] w-full rounded-lg border border-slate-700 bg-slate-900 sm:h-[420px]"
    />
  );
}
