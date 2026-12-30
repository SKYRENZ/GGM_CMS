"use client";

import * as React from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "next-themes";
import { ArrowLeft, Check, Loader2, MapPin, Pencil, RotateCcw, Search, X } from "lucide-react";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

interface ChurchAreaMapLibreMapProps {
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

function isValidGeoPin(lng: number | null, lat: number | null): boolean {
  if (lng === null || lat === null) return false;
  return lng >= 115 && lng <= 128 && lat >= 4 && lat <= 23;
}

function getZoneLngLat(
  church: DashboardMapChurchSummary,
  zone: DashboardMapCrossZoneSummary,
  idx: number,
  draftPin: { zoneId: string; lat: number; lng: number } | null
): { lng: number; lat: number; isPositioned: boolean } {
  if (draftPin && draftPin.zoneId === zone.id) {
    return { lng: draftPin.lng, lat: draftPin.lat, isPositioned: true };
  }
  const savedLng = zone.map_lng ?? zone.map_x;
  const savedLat = zone.map_lat ?? zone.map_y;
  if (isValidGeoPin(savedLng, savedLat)) {
    return { lng: savedLng!, lat: savedLat!, isPositioned: true };
  }
  const total = Math.max(church.crossZones.length, 1);
  if (total === 1) {
    return {
      lng: church.lng + 0.0018,
      lat: church.lat + 0.0025,
      isPositioned: false,
    };
  }
  const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
  return {
    lng: church.lng + Math.cos(angle) * 0.0072,
    lat: church.lat + Math.sin(angle) * 0.0056,
    isPositioned: false,
  };
}

/**
 * Minimalist MapLibre Style using free OpenFreeMap vector tiles (no API key, no street/POI/building labels).
 */
function buildMinimalistStyle(
  isDark: boolean
): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      openfreemap: {
        type: "vector",
        url: "https://tiles.openfreemap.org/planet",
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: {
          "background-color": isDark ? "#05070b" : "#f1f5f9",
        },
      },
      {
        id: "landuse-park",
        type: "fill",
        source: "openfreemap",
        "source-layer": "park",
        paint: {
          "fill-color": isDark ? "#0b121b" : "#e2f0e8",
        },
      },
      {
        id: "water",
        type: "fill",
        source: "openfreemap",
        "source-layer": "water",
        paint: {
          "fill-color": isDark ? "#09111e" : "#dbeafe",
        },
      },
      {
        id: "waterway",
        type: "line",
        source: "openfreemap",
        "source-layer": "waterway",
        paint: {
          "line-color": isDark ? "#0f1c2e" : "#93c5fd",
          "line-width": isDark ? 1.2 : 1.6,
        },
      },
      {
        id: "building",
        type: "fill",
        source: "openfreemap",
        "source-layer": "building",
        minzoom: 13,
        paint: {
          "fill-color": isDark ? "#0b1019" : "#e2e8f0",
          "fill-outline-color": isDark ? "#131b29" : "#cbd5e1",
        },
      },
      {
        id: "roads-minor",
        type: "line",
        source: "openfreemap",
        "source-layer": "transportation",
        filter: ["in", "class", "minor", "service", "track", "path"],
        paint: {
          "line-color": isDark ? "#1a2230" : "#cbd5e1",
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 16, 1.4],
        },
      },
      {
        id: "roads-secondary",
        type: "line",
        source: "openfreemap",
        "source-layer": "transportation",
        filter: ["in", "class", "tertiary", "secondary"],
        paint: {
          "line-color": isDark ? "#283548" : "#94a3b8",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 16, 2.2],
        },
      },
      {
        id: "roads-primary",
        type: "line",
        source: "openfreemap",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        paint: {
          "line-color": isDark ? "#3b4c66" : "#64748b",
          "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.1, 16, 3],
        },
      },
    ],
  };
}

export function ChurchAreaMapLibreMap({
  church,
  selectedZoneId,
  isAdmin = false,
  onBackToPhilippines,
  onSelectZone,
  onSaveZonePin,
}: ChurchAreaMapLibreMapProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<maplibregl.Map | null>(null);
  const markersRef = React.useRef<maplibregl.Marker[]>([]);
  const hubMarkerRef = React.useRef<maplibregl.Marker | null>(null);
  const [mapReady, setMapReady] = React.useState(false);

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
  const [locationQuery, setLocationQuery] = React.useState("");
  const [isSearchingLocation, setIsSearchingLocation] = React.useState(false);
  const [locationResults, setLocationResults] = React.useState<
    Array<{ display_name: string; lat: string; lon: string }>
  >([]);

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

  // Helper to add/update the subtle 12% opacity connection lines GeoJSON source
  const syncConnectionLines = React.useCallback(
    (
      map: maplibregl.Map,
      currentDraft: { zoneId: string; lat: number; lng: number } | null
    ) => {
      const features: Array<GeoJSON.Feature<GeoJSON.LineString>> = [];
      church.crossZones.forEach((zone, idx) => {
        const pos = getZoneLngLat(church, zone, idx, currentDraft);
        if (!pos.isPositioned) return;
        const isSel =
          zone.id === selectedZoneId ||
          (isEditingPins && zone.id === activeEditingZoneId);
        features.push({
          type: "Feature",
          properties: { selected: isSel ? 1 : 0 },
          geometry: {
            type: "LineString",
            coordinates: [
              [church.lng, church.lat],
              [pos.lng, pos.lat],
            ],
          },
        });
      });

      const data: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
        type: "FeatureCollection",
        features,
      };

      const existingSource = map.getSource("zone-connections") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (existingSource) {
        existingSource.setData(data);
        return;
      }

      map.addSource("zone-connections", { type: "geojson", data });
      map.addLayer({
        id: "zone-connections-line",
        type: "line",
        source: "zone-connections",
        filter: ["==", ["get", "selected"], 0],
        paint: {
          "line-color": isDark ? "#60a5fa" : "#2563eb",
          "line-opacity": 0.14,
          "line-width": 1.4,
          "line-dasharray": [3, 3],
        },
      });
      map.addLayer({
        id: "zone-connections-line-selected",
        type: "line",
        source: "zone-connections",
        filter: ["==", ["get", "selected"], 1],
        paint: {
          "line-color": isDark ? "#60a5fa" : "#2563eb",
          "line-opacity": 0.9,
          "line-width": 3,
        },
      });
    },
    [church, selectedZoneId, isEditingPins, activeEditingZoneId, isDark]
  );

  // Initialize MapLibre instance
  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMinimalistStyle(isDark),
      center: [church.lng, church.lat],
      zoom: 11.8,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "bottom-right"
    );

    requestAnimationFrame(() => {
      map.flyTo({
        center: [church.lng, church.lat],
        zoom: 15,
        duration: 1500,
        curve: 1.5,
        essential: true,
        easing: (t) => 1 - Math.pow(1 - t, 3),
      });
    });

    map.on("load", () => {
      setMapReady(true);
      map.resize();
    });

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(containerRef.current);

    mapRef.current = map;

    return () => {
      ro.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      hubMarkerRef.current?.remove();
      hubMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [church.lat, church.lng]);

  // Switch between clean Ministry View style and detailed Geographic Edit Mode style
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const nextStyle = isEditingPins
      ? "https://tiles.openfreemap.org/styles/liberty"
      : buildMinimalistStyle(isDark);
    map.setStyle(nextStyle);
    map.once("style.load", () => {
      map.resize();
      syncConnectionLines(map, draftPin);
    });
    const timer = window.setTimeout(() => {
      map.resize();
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDark, isEditingPins]);

  // Map click handler for Admin Pin Placement
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      if (!isEditingPins || !activeEditingZoneId) return;
      setDraftPin({
        zoneId: activeEditingZoneId,
        lat: Number(e.lngLat.lat.toFixed(6)),
        lng: Number(e.lngLat.lng.toFixed(6)),
      });
    };

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [isEditingPins, activeEditingZoneId]);

  // Render Church Hub, Connection Lines, and Minimal Cross Zone Markers
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Clear old markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    hubMarkerRef.current?.remove();

    // Update connection lines if style is loaded
    if (mapReady && map.isStyleLoaded()) {
      syncConnectionLines(map, draftPin);
    }

    // 1. Church Hub Marker
    const hubEl = document.createElement("div");
    hubEl.className = "pointer-events-none flex flex-col items-center";
    hubEl.innerHTML = `
      <div class="flex h-7 w-7 items-center justify-center rounded-full border-2 border-blue-200 bg-blue-600 text-[10px] font-bold text-white shadow-[0_0_16px_rgba(59,130,246,0.85)]">
        ${church.totalPeople}
      </div>
      <div class="mt-1 whitespace-nowrap rounded-full border border-blue-400/40 bg-slate-950/90 px-2 py-0.5 text-[10px] font-semibold text-white">
        ${church.name}
      </div>
    `;
    hubMarkerRef.current = new maplibregl.Marker({
      element: hubEl,
      anchor: "center",
    })
      .setLngLat([church.lng, church.lat])
      .addTo(map);

    // 2. Cross Zone Pill Markers (Name by default; People count on hover / selected / drawer open)
    const hasActiveZoneSelection = Boolean(selectedZoneId) && !isEditingPins;

    church.crossZones.forEach((zone, idx) => {
      const pos = getZoneLngLat(church, zone, idx, draftPin);
      const isSelected = zone.id === selectedZoneId;
      const isBeingEdited = isEditingPins && zone.id === activeEditingZoneId;
      const isDraft = draftPin?.zoneId === zone.id;
      const showCountAlways = isSelected || isBeingEdited;

      const wrapper = document.createElement("div");
      wrapper.style.zIndex = isSelected || isBeingEdited ? "50" : "10";
      wrapper.className = cn(
        "group relative flex flex-col items-center transition-all duration-200",
        hasActiveZoneSelection && !isSelected
          ? "opacity-45 hover:opacity-100"
          : "opacity-100",
        isEditingPins ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
      );

      const pill = document.createElement("div");
      pill.className = cn(
        "whitespace-nowrap rounded-full border transition-all group-hover:scale-105",
        isSelected || isBeingEdited
          ? "scale-110 px-3 py-1.5 text-xs font-bold"
          : "px-2.5 py-1 text-[11px] font-semibold",
        isDraft
          ? "border-amber-300 bg-amber-500 text-white shadow-[0_0_16px_rgba(245,158,11,0.9)]"
          : isSelected || isBeingEdited
            ? "border-blue-200 bg-blue-600 text-white ring-4 ring-blue-400/50 shadow-[0_0_24px_rgba(59,130,246,0.95)]"
            : hasActiveZoneSelection
              ? isDark
                ? "border-slate-700/70 bg-slate-900/80 text-slate-400 shadow-none hover:border-blue-400 hover:bg-blue-600 hover:text-white"
                : "border-slate-300/80 bg-white/85 text-slate-500 shadow-none hover:border-blue-600 hover:bg-blue-600 hover:text-white"
              : isDark
                ? "border-blue-400/45 bg-slate-900/95 text-slate-100 shadow-[0_0_10px_rgba(37,99,235,0.45)] hover:border-blue-400 hover:bg-blue-600 hover:text-white"
                : "border-blue-500/40 bg-white/95 text-slate-900 shadow-sm hover:border-blue-600 hover:bg-blue-600 hover:text-white"
      );
      pill.textContent = zone.name;

      const countBadge = document.createElement("div");
      countBadge.className = cn(
        "pointer-events-none absolute whitespace-nowrap rounded-full border px-2 py-0.5 font-medium shadow-md transition-opacity",
        isSelected || isBeingEdited
          ? "top-9 text-[11px] font-semibold"
          : "top-8 text-[10px]",
        isDark
          ? "border-slate-700 bg-slate-950/95 text-blue-300"
          : "border-slate-200 bg-white/95 text-blue-700",
        showCountAlways
          ? "opacity-100"
          : "opacity-0 group-hover:opacity-100"
      );
      countBadge.textContent = `${zone.totalPeople} People`;

      wrapper.appendChild(pill);
      wrapper.appendChild(countBadge);

      wrapper.addEventListener("click", (e) => {
        e.stopPropagation();
        if (isEditingPins) {
          setEditingZoneId(zone.id);
          return;
        }
        onSelectZoneRef.current(zone);
      });

      const marker = new maplibregl.Marker({
        element: wrapper,
        anchor: "center",
        draggable: isEditingPins,
      })
        .setLngLat([pos.lng, pos.lat])
        .addTo(map);

      if (isEditingPins) {
        marker.on("dragend", () => {
          const ll = marker.getLngLat();
          setEditingZoneId(zone.id);
          setDraftPin({
            zoneId: zone.id,
            lat: Number(ll.lat.toFixed(6)),
            lng: Number(ll.lng.toFixed(6)),
          });
        });
      }

      markersRef.current.push(marker);
    });
  }, [
    church,
    mapReady,
    isDark,
    selectedZoneId,
    isEditingPins,
    activeEditingZoneId,
    draftPin,
    syncConnectionLines,
  ]);

  // Smoothly fly and center map on the selected Cross Zone (or return to church center when deselected)
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || isEditingPins) return;

    if (!selectedZoneId) {
      map.flyTo({
        center: [church.lng, church.lat],
        zoom: 15,
        duration: 1100,
        curve: 1.35,
        essential: true,
        easing: (t) => 1 - Math.pow(1 - t, 3),
      });
      return;
    }

    const idx = church.crossZones.findIndex((z) => z.id === selectedZoneId);
    if (idx === -1) return;
    const zone = church.crossZones[idx]!;
    const pos = getZoneLngLat(church, zone, idx, draftPin);
    map.flyTo({
      center: [pos.lng, pos.lat],
      zoom: 16.2,
      duration: 1100,
      curve: 1.35,
      essential: true,
      easing: (t) => 1 - Math.pow(1 - t, 3),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedZoneId, mapReady, isEditingPins]);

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

  const handleSearchLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = locationQuery.trim();
    if (!q) return;
    setIsSearchingLocation(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=ph&limit=5&q=${encodeURIComponent(q)}`;
      const res = await fetch(url);
      if (!res.ok) {
        setLocationResults([]);
        return;
      }
      const data = (await res.json()) as Array<{
        display_name: string;
        lat: string;
        lon: string;
      }>;
      setLocationResults(data);
    } catch {
      setLocationResults([]);
    } finally {
      setIsSearchingLocation(false);
    }
  };

  const handleSelectLocationResult = (item: {
    display_name: string;
    lat: string;
    lon: string;
  }) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    setLocationResults([]);
    mapRef.current?.flyTo({
      center: [lng, lat],
      zoom: 16.5,
      duration: 1200,
      curve: 1.35,
      essential: true,
      easing: (t) => 1 - Math.pow(1 - t, 3),
    });
  };

  return (
    <div className="relative flex h-[440px] w-full flex-col overflow-hidden rounded-xl border border-border bg-background sm:h-[500px]">
      {/* Top Bar */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background/95 px-3.5 py-2.5 backdrop-blur-xs">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 shrink-0 gap-1.5 text-xs"
            onClick={onBackToPhilippines}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Philippines
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold">{church.name}</p>
              {church.isMain && <MainChurchBadge />}
            </div>
            {church.location && (
              <p className="truncate text-[10px] text-muted-foreground">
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
            className="h-8 gap-1.5 text-xs"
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

      {/* Admin Edit Mode Banner + Location Search */}
      {isAdmin && isEditingPins && (
        <div className="relative z-20 shrink-0 space-y-2 border-b border-blue-500/30 bg-card px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                Edit Mode Active
              </span>
              <span className="font-medium text-muted-foreground">
                Selected Zone:
              </span>
              <Select
                value={activeEditingZoneId ?? ""}
                onValueChange={(val) => {
                  setEditingZoneId(val);
                  setDraftPin(null);
                }}
              >
                <SelectTrigger className="h-7 w-40 text-xs">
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
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                Drag zone or click map to reposition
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
                  className="h-7 gap-1 px-2 text-xs"
                  disabled={isSavingPin}
                  onClick={() => void handleResetZonePin(activeEditingZoneId)}
                  title="Reset to automatic placement"
                >
                  <RotateCcw className="h-3 w-3" />
                  Auto
                </Button>
              )}
            </div>
          </div>

          {/* Location Search */}
          <div className="relative">
            <form
              onSubmit={(e) => void handleSearchLocation(e)}
              className="flex items-center gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="Search street, barangay, or landmark (e.g. Patulo St, Barangay 176)..."
                  className="h-7 pl-8 text-xs"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-xs"
                disabled={isSearchingLocation}
              >
                {isSearchingLocation ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  "Find"
                )}
              </Button>
            </form>

            {locationResults.length > 0 && (
              <div className="absolute left-0 right-0 top-8 z-30 max-h-44 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-lg">
                {locationResults.map((item, idx) => (
                  <button
                    key={`${item.lat}-${item.lon}-${idx}`}
                    type="button"
                    onClick={() => handleSelectLocationResult(item)}
                    className="flex w-full cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="line-clamp-2">{item.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MapLibre Vector Canvas */}
      <div
        ref={containerRef}
        className={cn(
          "relative min-h-0 w-full flex-1 transition-[filter] duration-500 ease-out [&_.maplibregl-canvas-container]:!h-full [&_.maplibregl-canvas-container]:!w-full [&_.maplibregl-canvas]:!h-full [&_.maplibregl-canvas]:!w-full",
          isEditingPins && "cursor-crosshair"
        )}
        style={{ filter: mapReady ? "blur(0px)" : "blur(4px)" }}
        aria-label={`${church.name} area map`}
      />
    </div>
  );
}
