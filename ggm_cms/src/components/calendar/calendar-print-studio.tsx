"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Printer,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { fetchCalendarEventsRangeAction } from "@/app/(dashboard)/calendar/actions";
import {
  CALENDAR_SORT_LABELS,
  countActiveCalendarFilters,
  DEFAULT_CALENDAR_FILTER_SORT,
  matchesCalendarFilterSort,
  sortCalendarDayEvents,
  type CalendarFilterSortState,
} from "@/components/calendar/calendar-filter-sort";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  computeAdaptiveMonthLayout,
  expandPrintMonths,
  generateCalendarPdf,
  getOrientedPaperSizeMm,
  type CalendarPrintSettings,
  type PrintOrientation,
  type PrintPaperPreset,
  type PrintRangeMode,
} from "@/lib/calendar/calendar-pdf";
import {
  CALENDAR_COLOR_PALETTE,
  getCalendarColorStyle,
  getEventAssignedLevels,
  getLevelDisplayLabel,
  resolveCalendarEventColor,
  type CalendarColorConfig,
} from "@/lib/calendar/colors";
import { cn } from "@/lib/utils";
import {
  CALENDAR_EVENT_TYPES,
  normalizeCalendarEventType,
  type CalendarEvent,
} from "@/types/calendar";
import {
  LEVELS,
  type SatelliteChurchWithZones,
} from "@/types/people";

const MONTHS_LIST = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
] as const;

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getMonthGridDays(year: number, month: number): Date[] {
  const firstOfMonth = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startDayOfWeek = firstOfMonth.getDay();
  const totalSlots = Math.ceil((startDayOfWeek + daysInMonth) / 7) * 7;

  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(firstOfMonth.getDate() - startDayOfWeek);

  const days: Date[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  return days;
}

interface CalendarPrintStudioProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentYear: number;
  currentMonth: number;
  colorConfig: CalendarColorConfig;
  churches: SatelliteChurchWithZones[];
  activeFilterSort?: CalendarFilterSortState;
  onClearCalendarFilters?: () => void;
}

export function CalendarPrintStudio({
  open,
  onOpenChange,
  currentYear,
  currentMonth,
  colorConfig,
  churches,
  activeFilterSort = DEFAULT_CALENDAR_FILTER_SORT,
  onClearCalendarFilters,
}: CalendarPrintStudioProps) {
  const [mobileTab, setMobileTab] = React.useState<"settings" | "preview">(
    "settings"
  );
  const [pageIdx, setPageIdx] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [progressText, setProgressText] = React.useState<string | null>(null);

  const [settings, setSettings] = React.useState<CalendarPrintSettings>(() => ({
    paperSize: "A4",
    customWidthMm: 210,
    customHeightMm: 297,
    orientation: "landscape",
    rangeMode: "current",
    startYear: currentYear,
    startMonth: currentMonth,
    endYear: currentYear,
    endMonth: Math.min(12, currentMonth + 2),
    showLogo: true,
    showChurchName: true,
    showEventTimes: false,
    showLegend: true,
    colorMode: "color",
    density: "comfortable",
    includeOverflowAppendix: false,
    filterEventType: "all",
    filterChurch: "all",
    filterCrossZone: "all",
    filterLevel: "all",
  }));

  const months = React.useMemo(
    () => expandPrintMonths(settings, currentYear, currentMonth),
    [settings, currentYear, currentMonth]
  );

  const safePageIdx = Math.min(pageIdx, Math.max(0, months.length - 1));
  const activeMonth = months[safePageIdx] ?? {
    year: currentYear,
    month: currentMonth,
  };

  const firstMonth = months[0]!;
  const lastMonth = months[months.length - 1]!;

  const { data: rangeEvents = [], isFetching } = useQuery<CalendarEvent[]>({
    queryKey: [
      "calendar",
      "print-range",
      firstMonth.year,
      firstMonth.month,
      lastMonth.year,
      lastMonth.month,
    ],
    queryFn: async () => {
      const res = await fetchCalendarEventsRangeAction(
        firstMonth.year,
        firstMonth.month,
        lastMonth.year,
        lastMonth.month
      );
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load events for print range.");
      }
      return res.data;
    },
    enabled: open,
    staleTime: 2 * 60 * 1000,
  });

  const churchByZone = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const c of churches) {
      for (const z of c.cross_zones) {
        map.set(z.name, c.name);
      }
    }
    return map;
  }, [churches]);

  const allZones = React.useMemo(
    () => churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
    [churches]
  );

  const [ignoreCalendarFilters, setIgnoreCalendarFilters] =
    React.useState(false);

  const calendarFilterCount = countActiveCalendarFilters(activeFilterSort);
  const effectiveCalendarFilterSort = ignoreCalendarFilters
    ? DEFAULT_CALENDAR_FILTER_SORT
    : activeFilterSort;

  const filteredEvents = React.useMemo(() => {
    return rangeEvents.filter((ev) => {
      if (!matchesCalendarFilterSort(ev, effectiveCalendarFilterSort)) {
        return false;
      }
      if (
        settings.filterEventType !== "all" &&
        normalizeCalendarEventType(ev.event_type) !== settings.filterEventType
      ) {
        return false;
      }
      if (settings.filterChurch !== "all") {
        if (settings.filterChurch && ev.church_names?.includes(settings.filterChurch)) {
          // matched via multi-church assignment
        } else {
          const chName =
            ev.scope === "Satellite Church"
              ? ev.owner_id
              : ev.cross_zone_name
                ? churchByZone.get(ev.cross_zone_name)
                : null;
          if (chName !== settings.filterChurch) return false;
        }
      }
      if (
        settings.filterCrossZone !== "all" &&
        ev.cross_zone_name !== settings.filterCrossZone &&
        ev.owner_id !== settings.filterCrossZone
      ) {
        return false;
      }
      if (settings.filterLevel !== "all") {
        const assignedLevels = getEventAssignedLevels(ev);
        if (!assignedLevels.includes(settings.filterLevel)) return false;
      }
      return true;
    });
  }, [rangeEvents, settings, churchByZone, effectiveCalendarFilterSort]);

  const eventsByDate = React.useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of filteredEvents) {
      const key = toDateKey(new Date(ev.start_at));
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    if (effectiveCalendarFilterSort.sort !== "time_asc") {
      for (const [key, list] of map.entries()) {
        map.set(
          key,
          sortCalendarDayEvents(list, effectiveCalendarFilterSort.sort)
        );
      }
    }
    return map;
  }, [filteredEvents, effectiveCalendarFilterSort.sort]);

  async function handleExportPdf(mode: "download" | "print") {
    setIsGenerating(true);
    setProgressText(`Generating 0/${months.length}...`);
    try {
      const blob = await generateCalendarPdf({
        months,
        events: filteredEvents,
        colorConfig,
        settings,
        onProgress: (done, total) => {
          setProgressText(`Generating ${done}/${total}...`);
        },
      });

      const url = URL.createObjectURL(blob);
      if (mode === "download") {
        const link = document.createElement("a");
        link.href = url;
        const firstLabel = `${firstMonth.year}-${String(firstMonth.month).padStart(2, "0")}`;
        const lastLabel = `${lastMonth.year}-${String(lastMonth.month).padStart(2, "0")}`;
        link.download =
          months.length === 1
            ? `GGM_Calendar_${firstLabel}.pdf`
            : `GGM_Calendar_${firstLabel}_to_${lastLabel}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        toast.success(`Downloaded ${months.length}-month Calendar PDF.`);
      } else {
        const printWin = window.open(url, "_blank");
        if (printWin) {
          printWin.addEventListener("load", () => {
            printWin.focus();
            printWin.print();
          });
        } else {
          toast.info("Popup blocked — downloading PDF instead.");
          const link = document.createElement("a");
          link.href = url;
          link.download = `GGM_Calendar_${firstMonth.year}.pdf`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate Calendar PDF."
      );
    } finally {
      setIsGenerating(false);
      setProgressText(null);
    }
  }

  const { widthMm, heightMm } = getOrientedPaperSizeMm(settings);
  const gridDays = React.useMemo(
    () => getMonthGridDays(activeMonth.year, activeMonth.month),
    [activeMonth.year, activeMonth.month]
  );
  const activeMonthTitle = new Date(
    activeMonth.year,
    activeMonth.month - 1,
    1
  ).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const activeLayout = React.useMemo(() => {
    const headerReserveMm = settings.showLogo || settings.showChurchName ? 13 : 10;
    const gridHeightMm = Math.max(80, heightMm - 20 - headerReserveMm - 6.5);
    return computeAdaptiveMonthLayout({
      gridDays,
      eventsByDate,
      gridHeightMm,
      density: settings.density,
    });
  }, [
    gridDays,
    eventsByDate,
    heightMm,
    settings.showLogo,
    settings.showChurchName,
    settings.density,
  ]);

  if (!open) return null;

  const settingsPanel = (
    <div className="space-y-4 text-xs">
      {/* Paper & Orientation */}
      <div className="space-y-2">
        <p className="font-semibold uppercase tracking-wider text-muted-foreground text-[10px]">
          Paper &amp; Orientation
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[11px]">Paper Size</Label>
            <Select
              value={settings.paperSize}
              onValueChange={(v) =>
                setSettings((s) => ({
                  ...s,
                  paperSize: v as PrintPaperPreset,
                }))
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="A4">A4</SelectItem>
                <SelectItem value="Letter">Letter</SelectItem>
                <SelectItem value="Legal">Legal</SelectItem>
                <SelectItem value="A3">A3</SelectItem>
                <SelectItem value="Custom">Custom (mm)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Orientation</Label>
            <Select
              value={settings.orientation}
              onValueChange={(v) =>
                setSettings((s) => ({
                  ...s,
                  orientation: v as PrintOrientation,
                }))
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="landscape">Landscape</SelectItem>
                <SelectItem value="portrait">Portrait</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {settings.paperSize === "Custom" && (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px]">Width (mm)</Label>
              <Input
                type="number"
                min={100}
                max={600}
                value={settings.customWidthMm}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    customWidthMm: Number(e.target.value) || 210,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Height (mm)</Label>
              <Input
                type="number"
                min={100}
                max={600}
                value={settings.customHeightMm}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    customHeightMm: Number(e.target.value) || 297,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Print Range */}
      <div className="space-y-2 border-t border-border pt-3">
        <p className="font-semibold uppercase tracking-wider text-muted-foreground text-[10px]">
          Print Range (1 Month / Page)
        </p>
        <Select
          value={settings.rangeMode}
          onValueChange={(v) => {
            setPageIdx(0);
            setSettings((s) => ({ ...s, rangeMode: v as PrintRangeMode }));
          }}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="current">Current Month (1 page)</SelectItem>
            <SelectItem value="single">Select Month (1 page)</SelectItem>
            <SelectItem value="range">Month Range (Bulk)</SelectItem>
            <SelectItem value="full_year">Full Year (12 pages)</SelectItem>
          </SelectContent>
        </Select>

        {settings.rangeMode !== "current" && (
          <div className="grid grid-cols-2 gap-2">
            {settings.rangeMode !== "full_year" && (
              <div className="space-y-1">
                <Label className="text-[11px]">
                  {settings.rangeMode === "range" ? "Start Month" : "Month"}
                </Label>
                <Select
                  value={String(settings.startMonth)}
                  onValueChange={(v) =>
                    setSettings((s) => ({ ...s, startMonth: Number(v) }))
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS_LIST.map((m) => (
                      <SelectItem key={m.value} value={String(m.value)}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label className="text-[11px]">
                {settings.rangeMode === "range" ? "Start Year" : "Year"}
              </Label>
              <Input
                type="number"
                min={2020}
                max={2040}
                value={settings.startYear}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    startYear: Number(e.target.value) || currentYear,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
          </div>
        )}

        {settings.rangeMode === "range" && (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[11px]">End Month</Label>
              <Select
                value={String(settings.endMonth)}
                onValueChange={(v) =>
                  setSettings((s) => ({ ...s, endMonth: Number(v) }))
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS_LIST.map((m) => (
                    <SelectItem key={m.value} value={String(m.value)}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">End Year</Label>
              <Input
                type="number"
                min={2020}
                max={2040}
                value={settings.endYear}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    endYear: Number(e.target.value) || currentYear,
                  }))
                }
                className="h-8 text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Layout & Customization */}
      <div className="space-y-2 border-t border-border pt-3">
        <p className="font-semibold uppercase tracking-wider text-muted-foreground text-[10px]">
          Layout &amp; Appearance
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Select
            value={settings.colorMode}
            onValueChange={(v) =>
              setSettings((s) => ({
                ...s,
                colorMode: v as "color" | "bw",
              }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="color">Color</SelectItem>
              <SelectItem value="bw">Black &amp; White</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={settings.density}
            onValueChange={(v) =>
              setSettings((s) => ({
                ...s,
                density: v as "compact" | "comfortable",
              }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="comfortable">Comfortable</SelectItem>
              <SelectItem value="compact">Compact</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5 pt-1">
          {[
            { key: "showLogo", label: "Show Church Logo" },
            { key: "showChurchName", label: "Show Church Name" },
            { key: "showEventTimes", label: "Show Event Times" },
            { key: "showLegend", label: "Show Legend" },
            {
              key: "includeOverflowAppendix",
              label: "Include Overflow Event Appendix",
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={
                  Boolean(settings[item.key as keyof CalendarPrintSettings])
                }
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    [item.key]: e.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 accent-primary cursor-pointer"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Optional Event Filters */}
      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold uppercase tracking-wider text-muted-foreground text-[10px]">
            Event Filters
          </p>
          {calendarFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setIgnoreCalendarFilters(true);
                onClearCalendarFilters?.();
              }}
              className="text-[10px] font-medium text-primary hover:underline cursor-pointer"
            >
              Clear Calendar Filters
            </button>
          )}
        </div>
        {calendarFilterCount > 0 && !ignoreCalendarFilters && (
          <div className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] text-primary">
            Applying {calendarFilterCount} active Calendar filter/sort rule(s).
            {effectiveCalendarFilterSort.sort !== "time_asc" && (
              <span className="block text-[10px] opacity-85">
                Sort: {CALENDAR_SORT_LABELS[effectiveCalendarFilterSort.sort]}
              </span>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Select
            value={settings.filterEventType}
            onValueChange={(v) =>
              setSettings((s) => ({ ...s, filterEventType: v }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Event Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {CALENDAR_EVENT_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={settings.filterChurch}
            onValueChange={(v) =>
              setSettings((s) => ({ ...s, filterChurch: v }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Church" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Churches</SelectItem>
              {churches.map((c) => (
                <SelectItem key={c.id} value={c.name}>
                  {c.is_main ? `${c.name} [MAIN]` : c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={settings.filterCrossZone}
            onValueChange={(v) =>
              setSettings((s) => ({ ...s, filterCrossZone: v }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Cross Zone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Cross Zones</SelectItem>
              {allZones.map((z) => (
                <SelectItem key={z} value={z}>
                  {z}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={settings.filterLevel}
            onValueChange={(v) =>
              setSettings((s) => ({ ...s, filterLevel: v }))
            }
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Church Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              {LEVELS.map((m) => (
                <SelectItem key={m} value={m}>
                  {getLevelDisplayLabel(m, colorConfig)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );

  const previewPanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Preview Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-7 w-7"
            disabled={safePageIdx === 0}
            onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-1 font-medium tabular-nums">
            Page {safePageIdx + 1} of {months.length}
          </span>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-7 w-7"
            disabled={safePageIdx >= months.length - 1}
            onClick={() =>
              setPageIdx((i) => Math.min(months.length - 1, i + 1))
            }
            aria-label="Next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
          {isFetching && (
            <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin text-muted-foreground" />
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-7 w-7"
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <span className="w-11 text-center font-medium tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-7 w-7"
            onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={() => setZoom(1)}
          >
            <Maximize2 className="mr-1 h-3 w-3" />
            Fit
          </Button>
        </div>
      </div>

      {/* Live Scaled Sheet Preview */}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-200/70 p-4 dark:bg-slate-950/70">
        <div
          className="flex flex-col rounded-sm border border-slate-300 bg-white p-4 text-slate-900 shadow-lg transition-transform origin-center"
          style={{
            aspectRatio: `${widthMm} / ${heightMm}`,
            width: settings.orientation === "landscape" ? "min(100%, 760px)" : "min(100%, 520px)",
            transform: `scale(${zoom})`,
          }}
        >
          {/* Paper Header */}
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {settings.showLogo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src="/images/ggm-logo.jpg"
                  alt="GGM Logo"
                  className="h-7 w-7 rounded object-cover"
                />
              )}
              <div>
                {settings.showChurchName && (
                  <p className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
                    Galilean Gospel Mission
                  </p>
                )}
                <h3 className="text-sm font-bold leading-tight text-slate-900">
                  {activeMonthTitle}
                </h3>
              </div>
            </div>

            {settings.showLegend && (
              <div className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
                <span className="inline-flex items-center gap-1 text-[8px] text-slate-600">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      settings.colorMode === "bw"
                        ? "bg-slate-600"
                        : CALENDAR_COLOR_PALETTE.red.dot
                    )}
                  />
                  GGM Bagong Silang (MAIN)
                </span>
                {LEVELS.map((lvl) => {
                  const style = getCalendarColorStyle(
                    colorConfig.churchLevels[lvl]?.color ?? "blue"
                  );
                  const lbl = getLevelDisplayLabel(lvl, colorConfig);
                  return (
                    <span
                      key={lvl}
                      className="inline-flex items-center gap-1 text-[8px] text-slate-600"
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          settings.colorMode === "bw"
                            ? "bg-slate-600"
                            : style.dot
                        )}
                        style={
                          settings.colorMode === "bw"
                            ? undefined
                            : style.dotStyle
                        }
                      />
                      {lbl}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {activeLayout.isTightFit && (
            <div className="mb-1.5 flex items-center justify-between gap-2 rounded border border-amber-500/40 bg-amber-50 px-2 py-1 text-[9px] text-amber-800">
              <span>
                Dense schedule detected ({activeLayout.denseDates.length} day
                {activeLayout.denseDates.length === 1 ? "" : "s"}). Spacing was
                tightened to keep all events on one page.
              </span>
              {!settings.includeOverflowAppendix && (
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, includeOverflowAppendix: true }))
                  }
                  className="shrink-0 font-semibold underline cursor-pointer"
                >
                  Enable Details Appendix
                </button>
              )}
            </div>
          )}

          {/* Weekday Bar */}
          <div className="grid grid-cols-7 border border-slate-300 bg-slate-100 text-center text-[8px] font-bold text-slate-600">
            {WEEKDAYS.map((w) => (
              <div key={w} className="border-r border-slate-300 py-1 last:border-r-0">
                {w}
              </div>
            ))}
          </div>

          {/* Adaptive 4/5/6-week Calendar Grid (Weighted by Event Density, All Events Shown) */}
          <div
            className="grid min-h-0 flex-1 grid-cols-7 border-x border-b border-slate-300"
            style={{
              gridTemplateRows: activeLayout.rowWeights
                .map((w) => `${w}fr`)
                .join(" "),
            }}
          >
            {gridDays.map((dayObj, idx) => {
              const weekIdx = Math.floor(idx / 7);
              const weekMax = activeLayout.weekMaxEvents[weekIdx] ?? 0;
              const inMonth = dayObj.getMonth() + 1 === activeMonth.month;
              const key = toDateKey(dayObj);
              const dayEvents = eventsByDate.get(key) ?? [];
              const isCompactRow = dayEvents.length >= 4 || weekMax >= 4;
              const allowWrap = dayEvents.length <= 2 && weekMax <= 2;

              return (
                <div
                  key={key}
                  className={cn(
                    "flex flex-col overflow-hidden border-r border-b border-slate-200 p-1 last:border-r-0",
                    !inMonth && "bg-slate-50 text-slate-400"
                  )}
                >
                  <span className="text-[8px] font-bold leading-none">
                    {dayObj.getDate()}
                  </span>
                  <div
                    className={cn(
                      "mt-0.5 flex min-h-0 flex-1 flex-col overflow-hidden",
                      isCompactRow ? "gap-[1px]" : "gap-0.5"
                    )}
                  >
                    {dayEvents.map((ev) => {
                      const cStyle = resolveCalendarEventColor(ev, colorConfig);
                      return (
                        <div
                          key={ev.id}
                          className={cn(
                            "rounded border px-1 font-medium leading-tight",
                            isCompactRow
                              ? "py-[1px] text-[6px]"
                              : "py-0.5 text-[7px]",
                            allowWrap ? "line-clamp-2 break-words" : "truncate",
                            settings.colorMode === "bw"
                              ? "border-slate-400 bg-slate-100 text-slate-800"
                              : cStyle.pill
                          )}
                          style={
                            settings.colorMode === "bw"
                              ? undefined
                              : cStyle.pillStyle
                          }
                        >
                          {settings.showEventTimes && !ev.is_all_day && (
                            <span className="mr-0.5 opacity-80">
                              {formatTimeShort(ev.start_at)}
                            </span>
                          )}
                          {ev.title}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs md:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Calendar Print Studio"
        className="flex h-full w-full flex-col overflow-hidden bg-card shadow-2xl md:h-[88vh] md:max-w-6xl md:rounded-xl md:border md:border-border"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold sm:text-base">
              Calendar Print Studio
            </h2>
            <Badge variant="outline" className="hidden text-[10px] sm:inline-flex">
              {settings.paperSize} &bull; {settings.orientation} &bull;{" "}
              {months.length} {months.length === 1 ? "page" : "pages"}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            {progressText && (
              <span className="text-xs text-muted-foreground">
                {progressText}
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isGenerating}
              onClick={() => void handleExportPdf("print")}
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isGenerating}
              onClick={() => void handleExportPdf("download")}
            >
              {isGenerating ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="mr-1.5 h-3.5 w-3.5" />
              )}
              Download PDF
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={() => onOpenChange(false)}
              aria-label="Close Print Studio"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Mobile Settings / Preview Tabs */}
        <div className="grid grid-cols-2 border-b border-border md:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("settings")}
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold cursor-pointer",
              mobileTab === "settings"
                ? "border-b-2 border-primary text-primary"
                : "text-muted-foreground"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("preview")}
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold cursor-pointer",
              mobileTab === "preview"
                ? "border-b-2 border-primary text-primary"
                : "text-muted-foreground"
            )}
          >
            <Printer className="h-3.5 w-3.5" />
            Preview ({months.length}p)
          </button>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Desktop Left Settings / Mobile Settings Tab */}
          <div
            className={cn(
              "w-full overflow-y-auto border-r border-border p-4 md:block md:w-80 md:shrink-0",
              mobileTab === "settings" ? "block" : "hidden"
            )}
          >
            {settingsPanel}
          </div>

          {/* Desktop Right Preview / Mobile Preview Tab */}
          <div
            className={cn(
              "min-w-0 flex-1 flex-col md:flex",
              mobileTab === "preview" ? "flex" : "hidden"
            )}
          >
            {previewPanel}
          </div>
        </div>
      </div>
    </div>
  );
}
