"use client";

import * as React from "react";
import { toast } from "sonner";
import { updateCrossZoneMapPositionAction } from "@/app/(dashboard)/cross-zones/actions";
import { PhilippinesMinistryMap } from "@/components/dashboard/philippines-ministry-map";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  HeartHandshake,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  personalLevelToAttendanceBucket,
  type AttendanceLevelBucket,
} from "@/types/attendance";
import { ROLE_LABELS, type UserRole } from "@/types/auth";
import type {
  DashboardMapChurchSummary,
  DashboardMapCrossZoneSummary,
  DashboardMapMinister,
  DashboardMapPerson,
  DashboardMinistryMapData,
} from "@/lib/supabase/dashboard-map";
import { cn } from "@/lib/utils";

interface DashboardMapWorkspaceProps {
  data: DashboardMinistryMapData;
  userRole?: UserRole;
  onZoneFocusChange?: (isFocused: boolean) => void;
}

type DrawerDrillView =
  | { kind: "overview" }
  | {
      kind: "level";
      level: AttendanceLevelBucket;
      people: DashboardMapPerson[];
    }
  | {
      kind: "persons_of_peace";
      people: DashboardMapPerson[];
    }
  | {
      kind: "all_people";
      people: DashboardMapPerson[];
    }
  | {
      kind: "ministers";
      ministers: DashboardMapMinister[];
    };

export function DashboardMapWorkspace({
  data,
  userRole = "member",
  onZoneFocusChange,
}: DashboardMapWorkspaceProps) {
  const [pinOverrides, setPinOverrides] = React.useState<
    Record<
      string,
      {
        map_x: number | null;
        map_y: number | null;
        map_lat: number | null;
        map_lng: number | null;
      }
    >
  >({});

  const churchesState = React.useMemo(
    () =>
      data.churches.map((ch) => ({
        ...ch,
        crossZones: ch.crossZones.map((cz) =>
          pinOverrides[cz.id] ? { ...cz, ...pinOverrides[cz.id] } : cz
        ),
      })),
    [data.churches, pinOverrides]
  );

  const [selectedChurchId, setSelectedChurchId] = React.useState<string | null>(
    null
  );
  const [zoomingChurchId, setZoomingChurchId] = React.useState<string | null>(
    null
  );
  const zoomTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedZone, setSelectedZone] =
    React.useState<DashboardMapCrossZoneSummary | null>(null);
  const [drawerView, setDrawerView] = React.useState<DrawerDrillView>({
    kind: "overview",
  });
  const [drawerSearch, setDrawerSearch] = React.useState("");
  const [ministersOpen, setMinistersOpen] = React.useState(false);
  const [popOpen, setPopOpen] = React.useState(false);
  const [levelsOpen, setLevelsOpen] = React.useState(true);

  // Body Scroll Lock when the Cross Zone Drawer is open
  React.useEffect(() => {
    if (!selectedZone) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedZone]);

  const selectedChurch: DashboardMapChurchSummary | null = React.useMemo(() => {
    if (!selectedChurchId) return null;
    return churchesState.find((c) => c.id === selectedChurchId) ?? null;
  }, [churchesState, selectedChurchId]);

  const handleSaveZonePin = React.useCallback(
    async (zoneId: string, mapX: number | null, mapY: number | null) => {
      const res = await updateCrossZoneMapPositionAction({
        zoneId,
        mapX,
        mapY,
      });
      if (!res.success) {
        toast.error(res.error ?? "Failed to save pin position.");
        return false;
      }
      setPinOverrides((prev) => ({
        ...prev,
        [zoneId]: {
          map_x: mapX,
          map_y: mapY,
          map_lat: mapY,
          map_lng: mapX,
        },
      }));
      toast.success(
        mapX === null
          ? "Pin reset to automatic layout."
          : "Cross Zone pin position saved."
      );
      return true;
    },
    []
  );

  const handleSelectChurch = React.useCallback((churchId: string | null) => {
    if (zoomTimerRef.current) {
      clearTimeout(zoomTimerRef.current);
      zoomTimerRef.current = null;
    }

    if (!churchId) {
      setZoomingChurchId(null);
      setSelectedChurchId(null);
      setSelectedZone(null);
      setDrawerView({ kind: "overview" });
      setDrawerSearch("");
      return;
    }

    // Preload MapLibre chunk while the Philippines SVG smoothly zooms into the church
    void import("@/components/dashboard/church-area-maplibre-map");
    setSelectedZone(null);
    setDrawerView({ kind: "overview" });
    setDrawerSearch("");
    setZoomingChurchId(churchId);

    zoomTimerRef.current = setTimeout(() => {
      setSelectedChurchId(churchId);
      setZoomingChurchId(null);
      zoomTimerRef.current = null;
    }, 880);
  }, []);

  React.useEffect(() => {
    return () => {
      if (zoomTimerRef.current) {
        clearTimeout(zoomTimerRef.current);
      }
    };
  }, []);

  const handleSelectZone = React.useCallback(
    (zone: DashboardMapCrossZoneSummary) => {
      setSelectedZone(zone);
      setDrawerView({ kind: "overview" });
      setDrawerSearch("");
      setMinistersOpen(false);
      setPopOpen(false);
      setLevelsOpen(true);
    },
    []
  );

  const filteredDrawerPeople = React.useMemo(() => {
    if (
      drawerView.kind !== "level" &&
      drawerView.kind !== "persons_of_peace" &&
      drawerView.kind !== "all_people"
    ) {
      return [];
    }
    const q = drawerSearch.trim().toLowerCase();
    if (!q) return drawerView.people;
    return drawerView.people.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.level.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q)
    );
  }, [drawerView, drawerSearch]);

  const filteredDrawerMinisters = React.useMemo(() => {
    if (drawerView.kind !== "ministers") return [];
    const q = drawerSearch.trim().toLowerCase();
    if (!q) return drawerView.ministers;
    return drawerView.ministers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q)
    );
  }, [drawerView, drawerSearch]);

  React.useEffect(() => {
    const focused = Boolean(selectedZone);
    document.body.dataset.mapFocus = focused ? "true" : "false";
    onZoneFocusChange?.(focused);
    return () => {
      document.body.dataset.mapFocus = "false";
      onZoneFocusChange?.(false);
    };
  }, [selectedZone, onZoneFocusChange]);

  if (data.churches.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* Breadcrumb: Philippines > Church > Cross Zone */}
      <nav
        aria-label="Ministry Map Breadcrumb"
        className={cn(
          "flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground transition-opacity duration-200",
          selectedZone && "opacity-40"
        )}
      >
        <button
          type="button"
          onClick={() => handleSelectChurch(null)}
          className={cn(
            "cursor-pointer rounded px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground",
            !selectedChurch && "font-semibold text-foreground"
          )}
        >
          Philippines
        </button>

        {selectedChurch && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <button
              type="button"
              onClick={() => {
                setSelectedZone(null);
                setDrawerView({ kind: "overview" });
              }}
              className={cn(
                "cursor-pointer rounded px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground",
                !selectedZone && "font-semibold text-foreground"
              )}
            >
              {selectedChurch.name}
            </button>
          </>
        )}

        {selectedZone && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <span className="rounded px-1.5 py-0.5 font-semibold text-foreground">
              {selectedZone.name}
            </span>
          </>
        )}
      </nav>

      {/* Map + Right Sidebar */}
      <div
        data-tour="dash-map"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <div className="lg:col-span-8">
          <PhilippinesMinistryMap
            churches={churchesState}
            selectedChurch={selectedChurch}
            zoomingChurchId={zoomingChurchId}
            selectedZoneId={selectedZone?.id ?? null}
            isAdmin={userRole === "admin"}
            onSelectChurch={handleSelectChurch}
            onSelectZone={handleSelectZone}
            onSaveZonePin={handleSaveZonePin}
          />
        </div>

        {/* Right Sidebar: Level 1 = Churches List | Level 2 = Cross Zones in Selected Church */}
        <Card
          className={cn(
            "flex flex-col transition-opacity duration-200 lg:col-span-4",
            selectedZone && "opacity-40"
          )}
        >
          <CardHeader className="pb-3">
            {selectedChurch ? (
              <div className="space-y-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="-ml-2 h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => handleSelectChurch(null)}
                >
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                  All Churches
                </Button>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                    <MapPin className="h-4 w-4 shrink-0 text-primary" />
                    <span className="truncate">{selectedChurch.name}</span>
                    {selectedChurch.isMain && <MainChurchBadge />}
                  </CardTitle>
                  <Badge variant="outline" className="shrink-0 text-[11px] tabular-nums">
                    {selectedChurch.crossZoneCount} Zones
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Select a Cross Zone marker or item below to inspect people.
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Building2 className="h-4 w-4 text-primary" />
                  GGM Churches ({data.totalChurches})
                </CardTitle>
                <Badge variant="outline" className="text-[11px] tabular-nums">
                  {data.totalPeople.toLocaleString()} People
                </Badge>
              </div>
            )}
          </CardHeader>

          <CardContent className="flex-1 space-y-2 overflow-y-auto pt-0 lg:max-h-[395px]">
            {selectedChurch ? (
              selectedChurch.crossZones.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No Cross Zones assigned to this church.
                </p>
              ) : (
                selectedChurch.crossZones.map((cz) => {
                  const isZoneSelected = selectedZone?.id === cz.id;
                  return (
                    <button
                      key={cz.id}
                      type="button"
                      onClick={() => handleSelectZone(cz)}
                      className={cn(
                        "flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-all duration-150",
                        isZoneSelected
                          ? "border-primary bg-blue-50/80 shadow-[0_0_0_1px_rgba(37,99,235,0.25),0_4px_14px_rgba(37,99,235,0.14)] dark:bg-primary/10 dark:shadow-none"
                          : "border-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:-translate-y-[1px] hover:border-blue-500/50 hover:shadow-[0_4px_12px_rgba(37,99,235,0.10)] dark:bg-muted/20 dark:shadow-none dark:hover:bg-muted/40"
                      )}
                    >
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "truncate text-sm font-semibold",
                            isZoneSelected && "text-primary"
                          )}
                        >
                          {cz.name}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {cz.leaderNames.length > 0
                            ? `Leader: ${cz.leaderNames.join(", ")}`
                            : "No leader assigned"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right">
                          <p className="text-sm font-bold tabular-nums">
                            {cz.totalPeople.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            People
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </button>
                  );
                })
              )
            ) : (
              churchesState.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChurch(ch.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-white px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-[1px] hover:border-blue-500/50 hover:shadow-[0_4px_12px_rgba(37,99,235,0.10)] dark:bg-muted/20 dark:shadow-none dark:hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold">{ch.name}</p>
                      {ch.isMain && <MainChurchBadge />}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {ch.crossZoneCount} Cross Zone
                      {ch.crossZoneCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums">
                        {ch.totalPeople.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        People
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Floating Zone Drawer (non-blocking so map remains interactive without dimming) */}
      {selectedZone && (
        <aside
          className="fixed inset-y-0 right-0 z-[1200] flex h-full w-full max-w-md flex-col border-l border-border bg-white/95 shadow-[-8px_0_28px_rgba(15,23,42,0.10)] backdrop-blur-md dark:bg-background/95 dark:shadow-2xl"
          aria-label={`${selectedZone.name} Cross Zone Details`}
        >
            {/* Drawer Header */}
            <div className="space-y-3 border-b border-border px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="inline-flex items-center gap-1.5 text-[11px]">
                      <span>{selectedZone.churchName}</span>
                      {churchesState.find((c) => c.id === selectedZone.churchId)
                        ?.isMain && <MainChurchBadge />}
                    </Badge>
                  </div>
                  <h2 className="mt-1.5 truncate text-lg font-bold">
                    {selectedZone.name}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Cross Zone Leader:{" "}
                    <span className="font-medium text-foreground">
                      {selectedZone.leaderNames.length > 0
                        ? selectedZone.leaderNames.join(", ")
                        : "Unassigned"}
                    </span>
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  onClick={() => setSelectedZone(null)}
                  aria-label="Close drawer"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {selectedChurch && selectedChurch.crossZones.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                    Switch Zone:
                  </span>
                  <Select
                    value={selectedZone.id}
                    onValueChange={(zoneId) => {
                      const next = selectedChurch.crossZones.find(
                        (z) => z.id === zoneId
                      );
                      if (next) handleSelectZone(next);
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[1300]">
                      {selectedChurch.crossZones.map((cz) => (
                        <SelectItem key={cz.id} value={cz.id}>
                          {cz.name} ({cz.totalPeople})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {drawerView.kind === "overview" ? (
                <>
                  {/* Counts Summary */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerSearch("");
                        setDrawerView({
                          kind: "all_people",
                          people: selectedZone.people,
                        });
                      }}
                      className="cursor-pointer rounded-lg border border-border bg-muted/20 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        Total People
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums">
                        {selectedZone.totalPeople}
                      </p>
                    </button>

                    <div className="rounded-lg border border-border bg-muted/20 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        Members
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-primary">
                        {selectedZone.memberCount}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDrawerSearch("");
                        setDrawerView({
                          kind: "persons_of_peace",
                          people: selectedZone.personsOfPeace,
                        });
                      }}
                      className="cursor-pointer rounded-lg border border-border bg-muted/20 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        Persons of Peace
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        {selectedZone.personOfPeaceCount}
                      </p>
                    </button>
                  </div>

                  {/* Ministers Preview (Collapsible, collapsed by default) */}
                  <div className="rounded-lg border border-border">
                    <button
                      type="button"
                      onClick={() => setMinistersOpen((prev) => !prev)}
                      className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {ministersOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                        Ministers ({selectedZone.ministers.length})
                      </span>
                    </button>
                    {ministersOpen && (
                      <div className="border-t border-border p-3 pt-2.5">
                        {selectedZone.ministers.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No active ministers assigned.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {selectedZone.ministers.slice(0, 3).map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-sm"
                              >
                                <span className="truncate font-medium">
                                  {m.name}
                                </span>
                                <span className="shrink-0 text-[11px] text-muted-foreground">
                                  {ROLE_LABELS[m.role]}
                                </span>
                              </div>
                            ))}
                            {selectedZone.ministers.length > 3 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDrawerSearch("");
                                  setDrawerView({
                                    kind: "ministers",
                                    ministers: selectedZone.ministers,
                                  });
                                }}
                                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                              >
                                +{selectedZone.ministers.length - 3} More
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Persons of Peace Preview (Collapsible, collapsed by default) */}
                  <div className="rounded-lg border border-border">
                    <button
                      type="button"
                      onClick={() => setPopOpen((prev) => !prev)}
                      className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {popOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <HeartHandshake className="h-3.5 w-3.5 text-amber-500" />
                        Persons of Peace ({selectedZone.personsOfPeace.length})
                      </span>
                    </button>
                    {popOpen && (
                      <div className="border-t border-border p-3 pt-2.5">
                        {selectedZone.personsOfPeace.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No Persons of Peace recorded yet.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {selectedZone.personsOfPeace.slice(0, 3).map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-sm"
                              >
                                <span className="truncate font-medium">
                                  {p.full_name}
                                </span>
                                <span className="shrink-0 text-[11px] text-muted-foreground">
                                  {p.level}
                                </span>
                              </div>
                            ))}
                            {selectedZone.personsOfPeace.length > 3 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDrawerSearch("");
                                  setDrawerView({
                                    kind: "persons_of_peace",
                                    people: selectedZone.personsOfPeace,
                                  });
                                }}
                                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
                              >
                                +{selectedZone.personsOfPeace.length - 3} More
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Level Breakdown (Collapsible, expanded by default) */}
                  <div className="rounded-lg border border-border">
                    <button
                      type="button"
                      onClick={() => setLevelsOpen((prev) => !prev)}
                      className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {levelsOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <Users className="h-3.5 w-3.5 text-primary" />
                        Level Breakdown
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Click level for names
                      </span>
                    </button>
                    {levelsOpen && (
                      <div className="space-y-2 border-t border-border p-3">
                        {selectedZone.byLevel.map((lvl) => (
                          <button
                            key={lvl.level}
                            type="button"
                            onClick={() => {
                              const matches = selectedZone.people.filter(
                                (p) =>
                                  personalLevelToAttendanceBucket(p.level) ===
                                  lvl.level
                              );
                              setDrawerSearch("");
                              setDrawerView({
                                kind: "level",
                                level: lvl.level,
                                people: matches,
                              });
                            }}
                            className="w-full cursor-pointer rounded-lg border border-border bg-muted/15 p-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium">{lvl.level}</span>
                              <span className="font-semibold tabular-nums">
                                {lvl.count}{" "}
                                <span className="font-normal text-muted-foreground">
                                  ({lvl.pct}%)
                                </span>
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${lvl.pct}%` }}
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Drill-Down Names View inside Drawer */
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="-ml-2 h-7 px-2 text-xs"
                      onClick={() => setDrawerView({ kind: "overview" })}
                    >
                      <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                      Back to Zone
                    </Button>
                    <Badge variant="secondary" className="text-xs tabular-nums">
                      {drawerView.kind === "ministers"
                        ? `${filteredDrawerMinisters.length} Ministers`
                        : `${filteredDrawerPeople.length} People`}
                    </Badge>
                  </div>

                  <h3 className="text-sm font-semibold">
                    {drawerView.kind === "level"
                      ? `${drawerView.level} — Names`
                      : drawerView.kind === "persons_of_peace"
                        ? "Persons of Peace"
                        : drawerView.kind === "ministers"
                          ? "Ministers"
                          : "All People"}
                  </h3>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={drawerSearch}
                      onChange={(e) => setDrawerSearch(e.target.value)}
                      placeholder="Search names..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>

                  <div className="divide-y divide-border rounded-lg border border-border">
                    {drawerView.kind === "ministers" ? (
                      filteredDrawerMinisters.length === 0 ? (
                        <p className="py-8 text-center text-xs text-muted-foreground">
                          No matching ministers.
                        </p>
                      ) : (
                        filteredDrawerMinisters.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium">{m.name}</p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                @{m.username}
                                {m.position_title
                                  ? ` · ${m.position_title}`
                                  : ""}
                              </p>
                            </div>
                            <Badge variant="outline" className="text-[11px]">
                              {ROLE_LABELS[m.role]}
                            </Badge>
                          </div>
                        ))
                      )
                    ) : filteredDrawerPeople.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        No matching people.
                      </p>
                    ) : (
                      filteredDrawerPeople.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {p.full_name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {[p.current_action_step, p.mobile_number]
                                .filter(Boolean)
                                .join(" · ") || p.status}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Badge variant="outline" className="text-[11px]">
                              {p.level}
                            </Badge>
                            <Badge variant="secondary" className="text-[11px]">
                              {p.status}
                            </Badge>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="border-t border-border px-5 py-3">
              <Button variant="outline" size="sm" className="w-full" asChild>
                <Link
                  href={`/cross-zones?zone=${encodeURIComponent(selectedZone.name)}`}
                >
                  Open {selectedZone.name} in Cross Zones
                  <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </aside>
      )}
    </div>
  );
}
