"use client";

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTheme } from "next-themes";
import { ArrowLeft, Check, Pencil, RotateCcw, X } from "lucide-react";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  DashboardMapChurchSummary,
  DashboardMapCrossZoneSummary,
} from "@/lib/supabase/dashboard-map";
import { cn } from "@/lib/utils";

interface ChurchAreaLeafletMapProps {
  church: DashboardMapChurchSummary;
  selectedZoneId: string | null;
  isAdmin?: boolean;
  onBackToPhilippines: () => void;
  onSelectZone: (zone: DashboardMapCrossZoneSummary) => void;
  onSaveZonePin?: (
    zoneId: string,
    mapX: number | null,
    mapY: number | null
  ) => Promise<boolean>;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isValidGeoPin(mapX: number | null, mapY: number | null): boolean {
  if (mapX === null || mapY === null) return false;
  // Philippines longitude ~116..127, latitude ~4..22 (ignores legacy 0..100 values)
  return mapX >= 115 && mapX <= 128 && mapY >= 4 && mapY <= 23;
}

function getZoneLatLng(
  church: DashboardMapChurchSummary,
  zone: DashboardMapCrossZoneSummary,
  idx: number,
  draftPin: { zoneId: string; lat: number; lng: number } | null
): [number, number] {
  if (draftPin && draftPin.zoneId === zone.id) {
    return [draftPin.lat, draftPin.lng];
  }
  const savedLng = zone.map_lng ?? zone.map_x;
  const savedLat = zone.map_lat ?? zone.map_y;
  if (isValidGeoPin(savedLng, savedLat)) {
    return [savedLat!, savedLng!];
  }
  const total = Math.max(church.crossZones.length, 1);
  if (total === 1) {
    return [church.lat + 0.0028, church.lng + 0.0018];
  }
  const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
  const radiusLat = 0.0042;
  const radiusLng = 0.0052;
  return [
    church.lat + Math.sin(angle) * radiusLat,
    church.lng + Math.cos(angle) * radiusLng,
  ];
}

function createChurchHubIcon(church: DashboardMapChurchSummary): L.DivIcon {
  return L.divIcon({
    className: "ggm-church-hub-icon",
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);pointer-events:none;">
      <div style="width:28px;height:28px;border-radius:9999px;background:#2563eb;border:2.5px solid #93c5fd;box-shadow:0 0 18px rgba(59,130,246,0.85);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:700;">
        ${church.totalPeople}
      </div>
      <div style="margin-top:4px;background:rgba(2,6,23,0.88);color:#fff;padding:2px 8px;border-radius:9999px;border:1px solid rgba(147,197,253,0.5);font-size:10.5px;font-weight:700;white-space:nowrap;">
        ${escapeHtml(church.name)}
      </div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createZoneNodeIcon(
  zone: DashboardMapCrossZoneSummary,
  isDark: boolean,
  isSelected: boolean,
  isEditing: boolean,
  isDraft: boolean
): L.DivIcon {
  const blueColor = isDark ? "#3b82f6" : "#2563eb";
  const dotBg = isDraft ? "#f59e0b" : blueColor;
  const ring = isDraft
    ? "0 0 0 4px rgba(245,158,11,0.45), 0 0 14px rgba(245,158,11,0.8)"
    : isSelected || isEditing
      ? "0 0 0 4px rgba(59,130,246,0.45), 0 0 14px rgba(59,130,246,0.9)"
      : isDark
        ? "0 0 12px rgba(59,130,246,0.75)"
        : "0 2px 8px rgba(37,99,235,0.45)";
  const pillBg =
    isSelected || isEditing
      ? "#1d4ed8"
      : isDark
        ? "rgba(15,23,42,0.92)"
        : "rgba(255,255,255,0.95)";
  const pillText =
    isSelected || isEditing || isDark ? "#f8fafc" : "#0f172a";
  const pillBorder =
    isSelected || isEditing
      ? "rgba(147,197,253,0.7)"
      : isDark
        ? "rgba(148,163,184,0.35)"
        : "rgba(148,163,184,0.6)";

  return L.divIcon({
    className: "ggm-zone-node-icon",
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:${isEditing ? "grab" : "pointer"};">
      <div style="width:22px;height:22px;border-radius:9999px;background:${dotBg};border:2px solid #fff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;color:#fff;font-size:9px;font-weight:700;">
        ${zone.totalPeople}
      </div>
      <div style="margin-top:3px;background:${pillBg};color:${pillText};padding:1.5px 7px;border-radius:9999px;border:1px solid ${pillBorder};font-size:9.5px;font-weight:600;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.18);">
        ${escapeHtml(zone.name)}
      </div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function ChurchAreaLeafletMap({
  church,
  selectedZoneId,
  isAdmin = false,
  onBackToPhilippines,
  onSelectZone,
  onSaveZonePin,
}: ChurchAreaLeafletMapProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);

  const [isEditingPins, setIsEditingPins] = React.useState(false);
  const [editingZoneId, setEditingZoneId] = React.useState<string | null>(
    () => church.crossZones[0]?.id ?? null
  );
  const [draftPin, setDraftPin] = React.useState<{
    zoneId: string;
    lat: number;
    lng: number;
  } | null>(null);
  const [isSavingPin, setIsSavingPin] = React.useState(false);

  const activeEditingZoneId = React.useMemo(() => {
    if (
      editingZoneId &&
      church.crossZones.some((z) => z.id === editingZoneId)
    ) {
      return editingZoneId;
    }
    return church.crossZones[0]?.id ?? null;
  }, [church.crossZones, editingZoneId]);

  const onSelectZoneRef = React.useRef(onSelectZone);
  React.useEffect(() => {
    onSelectZoneRef.current = onSelectZone;
  }, [onSelectZone]);

  // Initialize Leaflet Dark Matter (No Labels) map
  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [church.lat, church.lng],
      zoom: 15,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      group.clearLayers();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [church.lat, church.lng]);

  // Map click handler for Admin Pin Placement
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!isEditingPins || !activeEditingZoneId) return;
      setDraftPin({
        zoneId: activeEditingZoneId,
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    };

    map.on("click", handleMapClick);
    return () => {
      map.off("click", handleMapClick);
    };
  }, [isEditingPins, activeEditingZoneId]);

  // Render Church Hub, Territory Circles, Connection Lines, and Cross Zone Nodes
  React.useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Connection lines (for positioned zones) + Cross Zone markers
    church.crossZones.forEach((zone, idx) => {
      const pos = getZoneLatLng(church, zone, idx, draftPin);
      const isSelected = zone.id === selectedZoneId;
      const isBeingEdited = isEditingPins && zone.id === activeEditingZoneId;
      const isDraft = draftPin?.zoneId === zone.id;

      const savedLng = zone.map_lng ?? zone.map_x;
      const savedLat = zone.map_lat ?? zone.map_y;
      const hasSavedOrDraftPosition =
        isDraft || isValidGeoPin(savedLng, savedLat);

      // 1. Subtle low-opacity connection line: Church -> Cross Zone (only after zone has position)
      if (hasSavedOrDraftPosition) {
        const line = L.polyline([[church.lat, church.lng], pos], {
          color: isSelected || isBeingEdited ? "#60a5fa" : "#3b82f6",
          weight: isSelected || isBeingEdited ? 2 : 1.4,
          opacity: isSelected || isBeingEdited ? 0.55 : 0.28,
          dashArray: isSelected || isBeingEdited ? undefined : "5 5",
          interactive: false,
        });
        group.addLayer(line);
      }

      // 3. Cross Zone Marker (draggable in Admin Edit Pins mode)
      const marker = L.marker(pos, {
        icon: createZoneNodeIcon(
          zone,
          isDark,
          isSelected,
          isBeingEdited,
          isDraft
        ),
        draggable: isEditingPins,
      });

      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        if (isEditingPins) {
          setEditingZoneId(zone.id);
          return;
        }
        onSelectZoneRef.current(zone);
      });

      if (isEditingPins) {
        marker.on("dragend", () => {
          const ll = marker.getLatLng();
          setEditingZoneId(zone.id);
          setDraftPin({
            zoneId: zone.id,
            lat: Number(ll.lat.toFixed(6)),
            lng: Number(ll.lng.toFixed(6)),
          });
        });
      }

      group.addLayer(marker);
    });

    // Central Church Hub Marker
    const hubMarker = L.marker([church.lat, church.lng], {
      icon: createChurchHubIcon(church),
      interactive: false,
      zIndexOffset: 500,
    });
    group.addLayer(hubMarker);
  }, [
    church,
    isDark,
    selectedZoneId,
    isEditingPins,
    activeEditingZoneId,
    draftPin,
  ]);

  const handleSaveDraftPin = async () => {
    if (!draftPin || !onSaveZonePin) return;
    setIsSavingPin(true);
    try {
      const ok = await onSaveZonePin(
        draftPin.zoneId,
        draftPin.lng,
        draftPin.lat
      );
      if (ok) {
        setDraftPin(null);
      }
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleResetZonePin = async (zoneId: string) => {
    if (!onSaveZonePin) return;
    setIsSavingPin(true);
    try {
      const ok = await onSaveZonePin(zoneId, null, null);
      if (ok && draftPin?.zoneId === zoneId) {
        setDraftPin(null);
      }
    } finally {
      setIsSavingPin(false);
    }
  };

  return (
    <div className="relative flex h-[440px] w-full flex-col overflow-hidden rounded-xl border border-border bg-slate-950 sm:h-[500px]">
      {/* Top Bar */}
      <div className="z-[450] flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/90 px-3.5 py-2.5 backdrop-blur-xs">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 shrink-0 gap-1.5 border border-slate-700 bg-slate-900 text-xs text-slate-100 hover:bg-slate-800"
            onClick={onBackToPhilippines}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Philippines
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold text-white">
                {church.name}
              </p>
              {church.isMain && <MainChurchBadge />}
            </div>
            {church.location && (
              <p className="truncate text-[10px] text-slate-400">
                {church.location}
              </p>
            )}
          </div>
        </div>

        {isAdmin && church.crossZones.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant={isEditingPins ? "default" : "outline"}
            className={cn(
              "h-8 gap-1.5 text-xs",
              !isEditingPins &&
                "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
            )}
            onClick={() => {
              setIsEditingPins((prev) => !prev);
              setDraftPin(null);
            }}
          >
            {isEditingPins ? (
              <>
                <X className="h-3.5 w-3.5" />
                Done Editing
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" />
                Edit Pins
              </>
            )}
          </Button>
        )}
      </div>

      {/* Admin Edit Pins Toolbar */}
      {isAdmin && isEditingPins && (
        <div className="z-[450] flex flex-wrap items-center justify-between gap-2 border-b border-blue-500/30 bg-blue-950/80 px-3.5 py-2 text-xs text-blue-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-blue-200">Select Zone:</span>
            <Select
              value={activeEditingZoneId ?? ""}
              onValueChange={(val) => {
                setEditingZoneId(val);
                setDraftPin(null);
              }}
            >
              <SelectTrigger className="h-7 w-40 border-blue-500/40 bg-slate-900 text-xs text-white">
                <SelectValue placeholder="Choose zone" />
              </SelectTrigger>
              <SelectContent className="z-[1000]">
                {church.crossZones.map((cz) => (
                  <SelectItem key={cz.id} value={cz.id}>
                    {cz.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-[11px] text-blue-200/80">
              Drag any pin or click the map to place
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {draftPin && (
              <Button
                type="button"
                size="sm"
                className="h-7 gap-1 px-2.5 text-xs"
                disabled={isSavingPin}
                onClick={() => void handleSaveDraftPin()}
              >
                <Check className="h-3.5 w-3.5" />
                Save Position
              </Button>
            )}
            {activeEditingZoneId && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 gap-1 px-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
                disabled={isSavingPin}
                onClick={() => void handleResetZonePin(activeEditingZoneId)}
                title="Reset to automatic radial layout"
              >
                <RotateCcw className="h-3 w-3" />
                Auto
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Leaflet OpenStreetMap Canvas */}
      <div
        ref={containerRef}
        className={cn(
          "min-h-0 flex-1 w-full bg-background",
          isDark &&
            "[&_.leaflet-tile-pane]:[filter:invert(100%)_hue-rotate(180deg)_brightness(95%)_contrast(90%)]",
          isEditingPins && "cursor-crosshair"
        )}
        aria-label={`${church.name} OpenStreetMap area view`}
      />
    </div>
  );
}
