"use client";

import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { MarkerClusterGroup } from "leaflet.markercluster";
import { ArrowLeft, LocateFixed } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  DashboardMapChurchSummary,
  DashboardMapCrossZoneSummary,
} from "@/lib/supabase/dashboard-map";

interface LeafletMinistryMapProps {
  churches: DashboardMapChurchSummary[];
  selectedChurch: DashboardMapChurchSummary | null;
  selectedZoneId: string | null;
  onSelectChurch: (churchId: string | null) => void;
  onSelectZone: (zone: DashboardMapCrossZoneSummary) => void;
}

const PHILIPPINES_CENTER: [number, number] = [12.8797, 121.774];
const PHILIPPINES_ZOOM = 6;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function createChurchMarkerIcon(
  church: DashboardMapChurchSummary
): L.DivIcon {
  const shortName = escapeHtml(church.name.replace(/^GGM\s+/i, ""));
  return L.divIcon({
    className: "ggm-map-pin-wrapper",
    html: `<div style="display:inline-flex;align-items:center;gap:6px;background:#1d4ed8;color:#fff;padding:4px 10px;border-radius:9999px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.22);border:2px solid #fff;cursor:pointer;">
      <span>${shortName}</span>
      <span style="background:rgba(255,255,255,0.22);padding:1px 6px;border-radius:9999px;font-size:10px;">${church.totalPeople}</span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createZoneMarkerIcon(
  zone: DashboardMapCrossZoneSummary,
  isSelected: boolean
): L.DivIcon {
  const bg = isSelected ? "#0f766e" : "#059669";
  const ring = isSelected ? "0 0 0 4px rgba(15,118,110,0.3)," : "";
  return L.divIcon({
    className: "ggm-zone-pin-wrapper",
    html: `<div style="display:inline-flex;align-items:center;gap:6px;background:${bg};color:#fff;padding:4px 10px;border-radius:9999px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:${ring}0 4px 12px rgba(0,0,0,0.22);border:2px solid #fff;cursor:pointer;">
      <span>${escapeHtml(zone.name)}</span>
      <span style="background:rgba(255,255,255,0.22);padding:1px 6px;border-radius:9999px;font-size:10px;">${zone.totalPeople}</span>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function LeafletMinistryMap({
  churches,
  selectedChurch,
  selectedZoneId,
  onSelectChurch,
  onSelectZone,
}: LeafletMinistryMapProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const clusterLayerRef = React.useRef<MarkerClusterGroup | null>(null);

  const onSelectChurchRef = React.useRef(onSelectChurch);
  const onSelectZoneRef = React.useRef(onSelectZone);
  React.useEffect(() => {
    onSelectChurchRef.current = onSelectChurch;
    onSelectZoneRef.current = onSelectZone;
  }, [onSelectChurch, onSelectZone]);

  // Initialize Leaflet map once
  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: PHILIPPINES_CENTER,
      zoom: PHILIPPINES_ZOOM,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const clusterGroup = new MarkerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 36,
      spiderfyOnMaxZoom: true,
    });
    map.addLayer(clusterGroup as unknown as L.Layer);

    mapRef.current = map;
    clusterLayerRef.current = clusterGroup;

    return () => {
      clusterGroup.clearLayers();
      map.remove();
      mapRef.current = null;
      clusterLayerRef.current = null;
    };
  }, []);

  // Update markers & camera when switching between Philippines View (Level 1) and Church/Cross Zone View (Level 2)
  React.useEffect(() => {
    const map = mapRef.current;
    const clusterGroup = clusterLayerRef.current;
    if (!map || !clusterGroup) return;

    clusterGroup.clearLayers();

    if (!selectedChurch) {
      // LEVEL 1: Philippines View — show all GGM Churches
      const boundsPoints: L.LatLngExpression[] = [];
      for (const ch of churches) {
        const marker = L.marker([ch.lat, ch.lng], {
          icon: createChurchMarkerIcon(ch),
        });
        marker.on("click", () => {
          onSelectChurchRef.current(ch.id);
        });
        clusterGroup.addLayer(
          marker as unknown as Parameters<typeof clusterGroup.addLayer>[0]
        );
        boundsPoints.push([ch.lat, ch.lng]);
      }

      if (boundsPoints.length > 1) {
        map.fitBounds(L.latLngBounds(boundsPoints), {
          padding: [48, 48],
          maxZoom: 11,
          animate: true,
        });
      } else {
        map.setView(PHILIPPINES_CENTER, PHILIPPINES_ZOOM, { animate: true });
      }
      return;
    }

    // LEVEL 2: Church View — hide unrelated churches & show Cross Zone markers for this church
    const zonePoints: L.LatLngExpression[] = [];
    for (const cz of selectedChurch.crossZones) {
      const marker = L.marker([cz.lat, cz.lng], {
        icon: createZoneMarkerIcon(cz, cz.id === selectedZoneId),
      });
      marker.on("click", () => {
        onSelectZoneRef.current(cz);
      });
      clusterGroup.addLayer(marker);
      zonePoints.push([cz.lat, cz.lng]);
    }

    if (zonePoints.length > 1) {
      map.fitBounds(L.latLngBounds(zonePoints), {
        padding: [64, 64],
        maxZoom: 15,
        animate: true,
      });
    } else {
      map.flyTo([selectedChurch.lat, selectedChurch.lng], 15, {
        duration: 0.65,
      });
    }
  }, [churches, selectedChurch, selectedZoneId]);

  const handleResetPhilippines = () => {
    onSelectChurch(null);
    const map = mapRef.current;
    if (map) {
      map.setView(PHILIPPINES_CENTER, PHILIPPINES_ZOOM, { animate: true });
    }
  };

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-xl border border-border bg-muted/20 sm:h-[480px]">
      {/* Top-Left Level Indicator / Back Control */}
      <div className="absolute left-12 top-3 z-[400] flex flex-wrap items-center gap-2">
        {selectedChurch ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 gap-1.5 border border-border bg-background/95 text-xs shadow-sm backdrop-blur-xs"
            onClick={handleResetPhilippines}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Philippines View
          </Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/95 px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur-xs">
            Philippines View · {churches.length} Churches
          </span>
        )}

        {selectedChurch && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary shadow-sm backdrop-blur-xs">
            {selectedChurch.name} ({selectedChurch.crossZoneCount} Zones)
          </span>
        )}
      </div>

      {/* Top-Right Reset Button */}
      {selectedChurch && (
        <div className="absolute right-3 top-3 z-[400]">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="h-8 w-8 border border-border bg-background/95 shadow-sm"
            onClick={handleResetPhilippines}
            title="Reset to Philippines View"
            aria-label="Reset to Philippines View"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive Leaflet map of GGM churches and Cross Zones"
      />
    </div>
  );
}
