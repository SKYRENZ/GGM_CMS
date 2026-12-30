"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { LocateFixed, Users, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PHILIPPINES_OUTLINE_PATH,
  PHL_SVG_HEIGHT,
  PHL_SVG_WIDTH,
  projectPhilippinesLatLng,
} from "@/lib/geo/philippines-svg-data";
import type {
  DashboardMapChurchSummary,
  DashboardMapCrossZoneSummary,
} from "@/lib/supabase/dashboard-map";

const ChurchAreaMapLibreMap = dynamic(
  () =>
    import("@/components/dashboard/church-area-maplibre-map").then(
      (mod) => mod.ChurchAreaMapLibreMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[440px] w-full rounded-xl bg-[#eef3f9] blur-[3px] dark:bg-slate-950 sm:h-[500px]" />
    ),
  }
);

interface PhilippinesMinistryMapProps {
  churches: DashboardMapChurchSummary[];
  selectedChurch: DashboardMapChurchSummary | null;
  zoomingChurchId?: string | null;
  selectedZoneId: string | null;
  isAdmin?: boolean;
  onSelectChurch: (churchId: string | null) => void;
  onSelectZone: (zone: DashboardMapCrossZoneSummary) => void;
  onSaveZonePin?: (
    zoneId: string,
    mapX: number | null,
    mapY: number | null
  ) => Promise<boolean>;
}

export function PhilippinesMinistryMap({
  churches,
  selectedChurch,
  zoomingChurchId = null,
  selectedZoneId,
  isAdmin = false,
  onSelectChurch,
  onSelectZone,
  onSaveZonePin,
}: PhilippinesMinistryMapProps) {
  const [manualZoom, setManualZoom] = React.useState(1);

  // Level 1: Project churches onto the real Philippines Mercator coordinates
  const projectedChurches = React.useMemo(() => {
    const raw = churches.map((c) => {
      const { x, y } = projectPhilippinesLatLng(c.lat, c.lng);
      return { church: c, pinX: x, pinY: y };
    });

    const placed: Array<{
      church: DashboardMapChurchSummary;
      pinX: number;
      pinY: number;
      labelX: number;
      labelY: number;
    }> = [];

    for (let i = 0; i < raw.length; i++) {
      const item = raw[i]!;
      let lx = item.pinX;
      let ly = item.pinY - 18;

      for (let attempt = 0; attempt < 12; attempt++) {
        const overlaps = placed.some(
          (p) => Math.abs(p.labelX - lx) < 92 && Math.abs(p.labelY - ly) < 24
        );
        if (!overlaps) break;
        const angle = (attempt * 0.85 + i * 1.1) % (Math.PI * 2);
        const dist = 26 + attempt * 11;
        lx = item.pinX + Math.cos(angle) * dist * 1.4;
        ly = item.pinY + Math.sin(angle) * dist;
      }

      placed.push({
        church: item.church,
        pinX: item.pinX,
        pinY: item.pinY,
        labelX: Math.max(58, Math.min(PHL_SVG_WIDTH - 58, lx)),
        labelY: Math.max(22, Math.min(PHL_SVG_HEIGHT - 22, ly)),
      });
    }
    return placed;
  }, [churches]);

  // Level 2: Minimalist dark/light city map (OpenFreeMap + MapLibre, zero labels)
  if (selectedChurch) {
    return (
      <ChurchAreaMapLibreMap
        key={selectedChurch.id}
        church={selectedChurch}
        selectedZoneId={selectedZoneId}
        isAdmin={isAdmin}
        onBackToPhilippines={() => onSelectChurch(null)}
        onSelectZone={onSelectZone}
        onSaveZonePin={onSaveZonePin}
      />
    );
  }

  // Level 1: Philippines Geography SVG
  const zoomingTarget = zoomingChurchId
    ? projectedChurches.find((p) => p.church.id === zoomingChurchId) ?? null
    : null;
  const activeZoom = zoomingTarget ? 7.5 : manualZoom;
  const scaleInv = 1 / Math.sqrt(activeZoom);
  const originX = zoomingTarget
    ? (zoomingTarget.pinX / PHL_SVG_WIDTH) * 100
    : 50;
  const originY = zoomingTarget
    ? (zoomingTarget.pinY / PHL_SVG_HEIGHT) * 100
    : 44;

  return (
    <div className="relative flex h-[440px] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-[#eef3f9] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.04)] dark:bg-slate-950 dark:shadow-none sm:h-[500px]">
      <div className="pointer-events-none absolute left-3 top-3 z-20">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/90 px-2.5 py-1 text-xs font-semibold shadow-xs backdrop-blur-xs">
          <Users className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          Philippines · {churches.length} GGM Churches
        </span>
      </div>

      <div className="absolute right-3 top-3 z-20 flex flex-col gap-1.5">
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="h-8 w-8 border border-border bg-background/95 shadow-xs"
          onClick={() => setManualZoom((z) => Math.min(z + 0.6, 4))}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="h-8 w-8 border border-border bg-background/95 shadow-xs"
          onClick={() => setManualZoom((z) => Math.max(z - 0.6, 1))}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="secondary"
          className="h-8 w-8 border border-border bg-background/95 shadow-xs"
          onClick={() => setManualZoom(1)}
          title="Reset view"
          aria-label="Reset view"
        >
          <LocateFixed className="h-3.5 w-3.5" />
        </Button>
      </div>

      <svg
        viewBox={`0 0 ${PHL_SVG_WIDTH} ${PHL_SVG_HEIGHT}`}
        className="h-full w-full select-none"
        style={{
          transform: `scale(${activeZoom})`,
          transformOrigin: `${originX.toFixed(2)}% ${originY.toFixed(2)}%`,
          filter: zoomingTarget ? "blur(3.5px)" : "blur(0px)",
          transition: zoomingTarget
            ? "transform 880ms cubic-bezier(0.32, 0, 0.2, 1), filter 500ms ease-in 320ms"
            : "transform 700ms cubic-bezier(0.22, 1, 0.36, 1), filter 300ms ease-out",
        }}
        role="img"
        aria-label="Map of the Philippines showing GGM churches"
      >
        <defs>
          <filter id="blue-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <path
          d={PHILIPPINES_OUTLINE_PATH}
          className="fill-white stroke-slate-300 drop-shadow-[0_2px_6px_rgba(15,23,42,0.08)] dark:fill-slate-800 dark:stroke-slate-700 dark:drop-shadow-none"
          strokeWidth={1 * scaleInv}
          strokeLinejoin="round"
        />

        <g className="pointer-events-none fill-slate-500/80 text-[10px] font-semibold uppercase tracking-widest dark:fill-slate-500/80">
          <text x={140} y={175}>
            Luzon
          </text>
          <text x={205} y={355}>
            Visayas
          </text>
          <text x={245} y={485}>
            Mindanao
          </text>
        </g>

        {projectedChurches.map(({ church, pinX, pinY, labelX, labelY }) => {
          const shortName = church.name;
          const mainSuffix = church.isMain ? " [MAIN]" : "";
          const countStr = String(church.totalPeople);
          const pillW = Math.max(
            ((shortName.length + mainSuffix.length) * 5.6 +
              countStr.length * 5.8 +
              20) *
              scaleInv,
            66 * scaleInv
          );
          const pillH = 20 * scaleInv;

          return (
            <g
              key={church.id}
              className="cursor-pointer"
              onClick={() => onSelectChurch(church.id)}
            >
              <line
                x1={pinX}
                y1={pinY}
                x2={labelX}
                y2={labelY}
                className="stroke-blue-500/60 dark:stroke-blue-400/60"
                strokeWidth={1 * scaleInv}
              />
              <circle
                cx={pinX}
                cy={pinY}
                r={3.2 * scaleInv}
                className="fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-slate-950"
                strokeWidth={1 * scaleInv}
              />
              <g
                transform={`translate(${labelX.toFixed(1)}, ${labelY.toFixed(1)})`}
              >
                <rect
                  x={-pillW / 2}
                  y={-pillH / 2}
                  width={pillW}
                  height={pillH}
                  rx={pillH / 2}
                  className="fill-blue-600 stroke-white/90 transition-colors hover:fill-blue-500 dark:fill-blue-500 dark:stroke-blue-300/70 dark:[filter:url(#blue-glow)]"
                  strokeWidth={1.1 * scaleInv}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontSize: `${9.2 * scaleInv}px` }}
                  className="pointer-events-none fill-white font-semibold"
                >
                  {shortName}
                  {mainSuffix} · {countStr}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
