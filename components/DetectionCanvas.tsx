"use client";

import React, { useEffect, useRef } from "react";
import { DamageLevel, Detection } from "@/lib/types";

const DAMAGE_COLORS: Record<DamageLevel, string> = {
  none: "#22c55e",
  minor: "#eab308",
  major: "#f97316",
  destroyed: "#ef4444",
};

export interface CanvasPin {
  id: string;
  px: number;
  py: number;
  label: string;
}

interface DetectionCanvasProps {
  imageSrc: string;
  imageWidth: number;
  imageHeight: number;
  detections: Detection[];
  selectedId?: string | null;
  onSelectDetection?: (id: string | null) => void;
  pickPointMode?: boolean;
  onPickPoint?: (px: number, py: number) => void;
  validationPins?: CanvasPin[];
}

export default function DetectionCanvas({
  imageSrc,
  imageWidth,
  imageHeight,
  detections,
  selectedId,
  onSelectDetection,
  pickPointMode = false,
  onPickPoint,
  validationPins = [],
}: DetectionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageSrc) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const w = imageWidth || img.naturalWidth;
      const h = imageHeight || img.naturalHeight;
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      detections.forEach((det) => {
        const [x1, y1, x2, y2] = det.bbox;
        const boxW = Math.max(4, x2 - x1);
        const boxH = Math.max(4, y2 - y1);
        const color = DAMAGE_COLORS[det.damage_level] ?? "#38bdf8";
        const isSelected = selectedId === det.id;

        ctx.lineWidth = isSelected ? 4 : 2.5;
        ctx.strokeStyle = color;
        ctx.strokeRect(x1, y1, boxW, boxH);

        if (isSelected) {
          ctx.fillStyle = `${color}33`;
          ctx.fillRect(x1, y1, boxW, boxH);
        }

        const label = `${det.class} (${det.damage_level}) ${Math.round(det.confidence * 100)}%`;
        ctx.font = "600 13px ui-sans-serif, system-ui, sans-serif";
        const textWidth = ctx.measureText(label).width;
        const badgeW = textWidth + 10;
        const badgeH = 20;
        const badgeY = y1 >= badgeH ? y1 - badgeH : y1;

        ctx.fillStyle = color;
        ctx.fillRect(x1, badgeY, badgeW, badgeH);

        ctx.fillStyle = "#09090b";
        ctx.fillText(label, x1 + 5, badgeY + 14);
      });

      // Draw reference validation pins
      validationPins.forEach((pin) => {
        ctx.save();
        ctx.strokeStyle = "#22d3ee";
        ctx.fillStyle = "#083344";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pin.px, pin.py, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pin.px - 11, pin.py);
        ctx.lineTo(pin.px + 11, pin.py);
        ctx.moveTo(pin.px, pin.py - 11);
        ctx.lineTo(pin.px, pin.py + 11);
        ctx.stroke();

        ctx.font = "700 12px ui-monospace, monospace";
        ctx.fillStyle = "#22d3ee";
        ctx.fillRect(pin.px + 9, pin.py - 18, ctx.measureText(pin.label).width + 8, 16);
        ctx.fillStyle = "#083344";
        ctx.fillText(pin.label, pin.px + 13, pin.py - 6);
        ctx.restore();
      });
    };
    img.src = imageSrc;
  }, [imageSrc, imageWidth, imageHeight, detections, selectedId, validationPins]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    const px = Math.round((e.clientX - rect.left) * scaleX);
    const py = Math.round((e.clientY - rect.top) * scaleY);

    if (pickPointMode && onPickPoint) {
      onPickPoint(px, py);
      return;
    }

    if (!onSelectDetection) return;
    const hit = detections.find((d) => {
      const [x1, y1, x2, y2] = d.bbox;
      return px >= x1 && px <= x2 && py >= y1 && py <= y2;
    });
    onSelectDetection(hit ? hit.id : null);
  };

  return (
    <div className="relative w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className={`block h-auto w-full ${pickPointMode ? "cursor-cell" : "cursor-crosshair"}`}
      />
    </div>
  );
}
