"use client";

import * as React from "react";
import { ArrowUpDown, Check, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  getCalendarColorStyle,
  getEventAssignedLevels,
  getLevelDisplayLabel,
  type CalendarColorConfig,
} from "@/lib/calendar/colors";
import { cn } from "@/lib/utils";
import {
  CALENDAR_EVENT_TYPES,
  normalizeCalendarEventType,
  type CalendarEvent,
  type CalendarEventType,
  type CalendarProgram,
} from "@/types/calendar";
import {
  LEVELS,
  type Level,
  type SatelliteChurchWithZones,
} from "@/types/people";

export type CalendarSortOption =
  | "time_asc"
  | "time_desc"
  | "title_asc"
  | "title_desc"
  | "program_type";

export interface CalendarFilterSortState {
  churchIds: string[];
  levels: Level[];
  programType: CalendarEventType | "all";
  programNames: string[];
  sort: CalendarSortOption;
}

export const DEFAULT_CALENDAR_FILTER_SORT: CalendarFilterSortState = {
  churchIds: [],
  levels: [],
  programType: "all",
  programNames: [],
  sort: "time_asc",
};

export const CALENDAR_SORT_LABELS: Record<CalendarSortOption, string> = {
  time_asc: "Time: Earliest First",
  time_desc: "Time: Latest First",
  title_asc: "Event Title: A–Z",
  title_desc: "Event Title: Z–A",
  program_type: "Program Type",
};

export function countActiveCalendarFilters(
  state: CalendarFilterSortState
): number {
  return (
    state.churchIds.length +
    state.levels.length +
    (state.programType !== "all" ? 1 : 0) +
    state.programNames.length +
    (state.sort !== "time_asc" ? 1 : 0)
  );
}

export function matchesCalendarFilterSort(
  ev: CalendarEvent,
  state: CalendarFilterSortState
): boolean {
  if (state.churchIds.length > 0) {
    const evChurchIds = new Set<string>(ev.church_ids ?? []);
    if (ev.satellite_church_id) evChurchIds.add(ev.satellite_church_id);
    const hasChurch = state.churchIds.some((id) => evChurchIds.has(id));
    if (!hasChurch) return false;
  }

  if (state.levels.length > 0) {
    const evLevels = getEventAssignedLevels(ev);
    const hasLevel = state.levels.some((lvl) => evLevels.includes(lvl));
    if (!hasLevel) return false;
  }

  if (state.programType !== "all") {
    if (normalizeCalendarEventType(ev.event_type) !== state.programType) {
      return false;
    }
  }

  if (state.programNames.length > 0) {
    const evProg = (ev.program_name ?? "").trim();
    if (!evProg || !state.programNames.includes(evProg)) {
      return false;
    }
  }

  return true;
}

export function sortCalendarDayEvents(
  events: CalendarEvent[],
  sort: CalendarSortOption
): CalendarEvent[] {
  if (events.length <= 1) return events;
  const copy = [...events];
  copy.sort((a, b) => {
    switch (sort) {
      case "time_desc": {
        if (Boolean(a.is_all_day) !== Boolean(b.is_all_day)) {
          return a.is_all_day ? 1 : -1;
        }
        return (
          new Date(b.start_at).getTime() - new Date(a.start_at).getTime() ||
          a.title.localeCompare(b.title)
        );
      }
      case "title_asc":
        return a.title.localeCompare(b.title);
      case "title_desc":
        return b.title.localeCompare(a.title);
      case "program_type": {
        const typeCmp = normalizeCalendarEventType(a.event_type).localeCompare(
          normalizeCalendarEventType(b.event_type)
        );
        if (typeCmp !== 0) return typeCmp;
        return a.title.localeCompare(b.title);
      }
      case "time_asc":
      default: {
        if (Boolean(a.is_all_day) !== Boolean(b.is_all_day)) {
          return a.is_all_day ? 1 : -1;
        }
        return (
          new Date(a.start_at).getTime() - new Date(b.start_at).getTime() ||
          a.title.localeCompare(b.title)
        );
      }
    }
  });
  return copy;
}

function subscribeMobileQuery(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches;
}

interface CalendarFilterSortProps {
  value: CalendarFilterSortState;
  onChange: (next: CalendarFilterSortState) => void;
  churches: SatelliteChurchWithZones[];
  programs: CalendarProgram[];
  colorConfig: CalendarColorConfig;
}

export function CalendarFilterSort({
  value,
  onChange,
  churches,
  programs,
  colorConfig,
}: CalendarFilterSortProps) {
  const isMobile = React.useSyncExternalStore(
    subscribeMobileQuery,
    getMobileSnapshot,
    () => false
  );
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<CalendarFilterSortState>(value);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const activeState = isMobile ? draft : value;
  const activeCount = countActiveCalendarFilters(value);

  React.useEffect(() => {
    if (!open || isMobile) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open, isMobile]);

  function updateState(
    updater: (prev: CalendarFilterSortState) => CalendarFilterSortState
  ) {
    if (isMobile) {
      setDraft(updater);
    } else {
      onChange(updater(value));
    }
  }

  function toggleChurch(id: string) {
    updateState((prev) => ({
      ...prev,
      churchIds: prev.churchIds.includes(id)
        ? prev.churchIds.filter((c) => c !== id)
        : [...prev.churchIds, id],
    }));
  }

  function toggleLevel(lvl: Level) {
    updateState((prev) => ({
      ...prev,
      levels: prev.levels.includes(lvl)
        ? prev.levels.filter((l) => l !== lvl)
        : [...prev.levels, lvl],
    }));
  }

  function toggleProgramName(name: string) {
    updateState((prev) => ({
      ...prev,
      programNames: prev.programNames.includes(name)
        ? prev.programNames.filter((n) => n !== name)
        : [...prev.programNames, name],
    }));
  }

  const availableSubtypes = React.useMemo(() => {
    const activePrograms = programs.filter((p) => p.is_active);
    if (activeState.programType === "all") {
      return Array.from(new Set(activePrograms.map((p) => p.name)));
    }
    return Array.from(
      new Set(
        activePrograms
          .filter((p) => p.event_type === activeState.programType)
          .map((p) => p.name)
      )
    );
  }, [programs, activeState.programType]);

  const panelBody = (
    <div className="space-y-4">
      {/* Churches */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Churches
          </Label>
          {activeState.churchIds.length > 0 && (
            <button
              type="button"
              onClick={() => updateState((p) => ({ ...p, churchIds: [] }))}
              className="text-[11px] text-primary hover:underline cursor-pointer"
            >
              All Churches
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {churches.map((ch) => {
            const selected = activeState.churchIds.includes(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => toggleChurch(ch.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  selected
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-foreground hover:bg-muted/60"
                )}
              >
                {selected && <Check className="h-3 w-3 shrink-0" />}
                <span>{ch.name}</span>
                {ch.is_main && <MainChurchBadge />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Church Levels */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Church Levels
          </Label>
          {activeState.levels.length > 0 && (
            <button
              type="button"
              onClick={() => updateState((p) => ({ ...p, levels: [] }))}
              className="text-[11px] text-primary hover:underline cursor-pointer"
            >
              All Levels
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {LEVELS.map((lvl) => {
            const selected = activeState.levels.includes(lvl);
            const style = getCalendarColorStyle(
              colorConfig.churchLevels[lvl]?.color ?? "blue"
            );
            const label = getLevelDisplayLabel(lvl, colorConfig);
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => toggleLevel(lvl)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  selected
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-foreground hover:bg-muted/60"
                )}
              >
                <span
                  className={cn("h-2 w-2 rounded-full", style.dot)}
                  style={style.dotStyle}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Program Types */}
      <div className="space-y-1.5">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Program Type
        </Label>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              updateState((p) => ({
                ...p,
                programType: "all",
                programNames: [],
              }))
            }
            className={cn(
              "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              activeState.programType === "all"
                ? "border-primary bg-primary/15 text-primary"
                : "border-border bg-background text-foreground hover:bg-muted/60"
            )}
          >
            All Programs
          </button>
          {CALENDAR_EVENT_TYPES.map((t) => {
            const selected = activeState.programType === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() =>
                  updateState((p) => ({
                    ...p,
                    programType: selected ? "all" : t,
                    programNames: [],
                  }))
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  selected
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-foreground hover:bg-muted/60"
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Program Subtypes */}
      {availableSubtypes.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Programs
            </Label>
            {activeState.programNames.length > 0 && (
              <button
                type="button"
                onClick={() => updateState((p) => ({ ...p, programNames: [] }))}
                className="text-[11px] text-primary hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {availableSubtypes.map((name) => {
              const selected = activeState.programNames.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleProgramName(name)}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted/40 text-foreground hover:bg-muted"
                  )}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sort Within Day */}
      <div className="space-y-1.5 border-t border-border pt-3">
        <Label className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <ArrowUpDown className="h-3 w-3" />
          Sort Within Each Day
        </Label>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {(Object.keys(CALENDAR_SORT_LABELS) as CalendarSortOption[]).map(
            (opt) => {
              const selected = activeState.sort === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => updateState((p) => ({ ...p, sort: opt }))}
                  className={cn(
                    "flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer",
                    selected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-foreground hover:bg-muted/50"
                  )}
                >
                  <span>{CALENDAR_SORT_LABELS[opt]}</span>
                  {selected && <Check className="h-3 w-3 shrink-0" />}
                </button>
              );
            }
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant={activeCount > 0 ? "secondary" : "outline"}
        size="sm"
        className={cn(
          "h-8 gap-1.5",
          activeCount > 0 && "border-primary/40 bg-primary/10 text-primary"
        )}
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) setDraft(value);
            return next;
          });
        }}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span>Filter &amp; Sort</span>
        {activeCount > 0 && (
          <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
            {activeCount}
          </span>
        )}
      </Button>

      {open && !isMobile && (
        <div className="absolute right-0 top-10 z-50 flex max-h-[75dvh] w-[360px] flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-xs font-semibold">Filter &amp; Sort</span>
            <div className="flex items-center gap-2">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={() => onChange(DEFAULT_CALENDAR_FILTER_SORT)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear All
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Close filter panel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {panelBody}
          </div>
        </div>
      )}

      {open && isMobile && (
        <div
          className="fixed inset-0 z-[100] flex items-end bg-black/60 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <span className="text-sm font-semibold">Filter &amp; Sort</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraft(DEFAULT_CALENDAR_FILTER_SORT)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Clear All
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {panelBody}
            </div>
            <div className="sticky bottom-0 flex items-center gap-2 border-t border-border bg-card px-4 py-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  onChange(DEFAULT_CALENDAR_FILTER_SORT);
                  setOpen(false);
                }}
              >
                Clear All
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={() => {
                  onChange(draft);
                  setOpen(false);
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
