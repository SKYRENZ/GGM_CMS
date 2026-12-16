"use client";

import * as React from "react";
import {
  Calendar,
  Eye,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchAttendanceAttendeesByLevelAction,
  fetchEventAttendanceRecordsAction,
  fetchSpecialEventsDirectoryAction,
} from "@/app/(dashboard)/attendance/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  ATTENDANCE_GATHERING_LEVELS,
  personalLevelToAttendanceBucket,
  SPECIAL_EVENT_SCOPES,
  SPECIAL_EVENT_TYPES,
  type AttendanceEventStatus,
  type AttendanceEventType,
  type AttendanceLevelBucket,
  type AttendanceRecord,
  type LevelAttendeeItem,
  type SpecialEventReportItem,
  type SpecialEventScope,
} from "@/types/attendance";
import type { ReportFilters } from "@/types/reports";

export interface AttendanceDetailsEventTarget {
  id: string;
  title: string;
  event_type: AttendanceEventType;
  event_date: string;
  level?: string | null;
  gathering_type?: string | null;
  event_scope?: SpecialEventScope | null;
  special_event_type?: string | null;
  event_owner?: string | null;
  status?: AttendanceEventStatus;
  count?: number;
}

const EVENT_TYPE_LABELS: Record<AttendanceEventType, string> = {
  sunday_service: "Sunday Service",
  gathering: "Gathering",
  special_event: "Special Event",
};

const DIRECTORY_MONTHS = [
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
];

export function formatReportDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatCheckInTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

interface AttendanceEventDetailsDialogProps {
  event: AttendanceDetailsEventTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AttendanceEventDetailsDialog({
  event,
  open,
  onOpenChange,
}: AttendanceEventDetailsDialogProps) {
  const [records, setRecords] = React.useState<AttendanceRecord[]>([]);
  const [loadedEventId, setLoadedEventId] = React.useState<string | null>(null);
  const [levelFilter, setLevelFilter] = React.useState<
    "All" | AttendanceLevelBucket
  >("All");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (!open || !event) return;
    let active = true;
    void fetchEventAttendanceRecordsAction(event.id, {
      scopedForReports: true,
    }).then((res) => {
      if (!active) return;
      setLoadedEventId(event.id);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load attendance details.");
        setRecords([]);
        return;
      }
      setRecords(res.data);
    });
    return () => {
      active = false;
    };
  }, [open, event]);

  const isLoading = Boolean(open && event && loadedEventId !== event.id);

  const breakdown = React.useMemo(() => {
    const counts = new Map<AttendanceLevelBucket, number>();
    for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
      counts.set(lvl, 0);
    }
    for (const r of records) {
      const bucket = personalLevelToAttendanceBucket(r.level);
      if (bucket) {
        counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
      }
    }
    return ATTENDANCE_GATHERING_LEVELS.map((lvl) => ({
      level: lvl,
      count: counts.get(lvl) ?? 0,
    }));
  }, [records]);

  const filteredRecords = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (levelFilter !== "All") {
        const bucket = personalLevelToAttendanceBucket(r.level);
        if (bucket !== levelFilter) return false;
      }
      if (q) {
        const nameMatch = r.person_name.toLowerCase().includes(q);
        const zoneMatch = (r.cross_zone ?? "").toLowerCase().includes(q);
        if (!nameMatch && !zoneMatch) return false;
      }
      return true;
    });
  }, [records, levelFilter, search]);

  if (!event) return null;

  const presentCount = isLoading
    ? (event.count ?? 0)
    : records.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <Badge variant="secondary" className="text-[11px]">
              {EVENT_TYPE_LABELS[event.event_type]}
            </Badge>
            {event.status && (
              <Badge
                variant={event.status === "Closed" ? "secondary" : "outline"}
                className="text-[11px]"
              >
                {event.status}
              </Badge>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {formatReportDate(event.event_date)}
            </span>
          </div>
          <DialogTitle className="text-lg font-semibold">
            {event.title}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {event.level && <span>Level: {event.level}</span>}
            {event.gathering_type && (
              <span>Gathering: {event.gathering_type}</span>
            )}
            {event.special_event_type && (
              <span>Type: {event.special_event_type}</span>
            )}
            {event.event_scope && <span>Scope: {event.event_scope}</span>}
            {event.event_owner && <span>Owner: {event.event_owner}</span>}
          </DialogDescription>
        </DialogHeader>

        {/* Present Count + Attendance Breakdown */}
        <div className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Users className="h-3.5 w-3.5 text-primary" />
              Present Count
            </span>
            <span className="text-lg font-bold tabular-nums">
              {presentCount.toLocaleString()}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {breakdown.map((b) => (
              <button
                key={b.level}
                type="button"
                onClick={() =>
                  setLevelFilter((prev) =>
                    prev === b.level ? "All" : b.level
                  )
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors",
                  levelFilter === b.level
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border bg-background hover:bg-muted/60"
                )}
              >
                <span>{b.level}</span>
                <span className="font-semibold tabular-nums">{b.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Level Filters + Search */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {(["All", ...ATTENDANCE_GATHERING_LEVELS] as const).map((lvl) => (
              <Button
                key={lvl}
                type="button"
                size="sm"
                variant={levelFilter === lvl ? "default" : "outline"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setLevelFilter(lvl)}
              >
                {lvl}
              </Button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search attendee name or cross zone..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        {/* Attendee Names List */}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading attendees...
            </div>
          ) : filteredRecords.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              {records.length === 0
                ? "No attendees checked in for this event."
                : "No attendees match the selected level or search."}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {filteredRecords.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.person_name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {[
                        r.cross_zone,
                        r.check_in_method === "qr" ? "QR Check-in" : "Manual",
                        formatCheckInTime(r.checked_in_at),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {r.level && (
                    <Badge variant="outline" className="shrink-0 text-[11px]">
                      {r.level}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {!isLoading && (
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              Showing {filteredRecords.length.toLocaleString()} of{" "}
              {records.length.toLocaleString()} attendees
            </span>
            {levelFilter !== "All" && (
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => setLevelFilter("All")}
              >
                Clear level filter
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface LevelAttendeesDialogProps {
  level: AttendanceLevelBucket | null;
  filters: Pick<ReportFilters, "month" | "year">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectEvent?: (event: AttendanceDetailsEventTarget) => void;
}

export function LevelAttendeesDialog({
  level,
  filters,
  open,
  onOpenChange,
  onSelectEvent,
}: LevelAttendeesDialogProps) {
  const [items, setItems] = React.useState<LevelAttendeeItem[]>([]);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");

  const requestKey = level
    ? `${level}:${filters.year}:${filters.month}`
    : null;

  React.useEffect(() => {
    if (!open || !level || !requestKey) return;
    let active = true;
    void fetchAttendanceAttendeesByLevelAction(filters, level).then((res) => {
      if (!active) return;
      setLoadedKey(requestKey);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load attendees for level.");
        setItems([]);
        return;
      }
      setItems(res.data);
    });
    return () => {
      active = false;
    };
  }, [open, level, filters, requestKey]);

  const isLoading = Boolean(open && requestKey && loadedKey !== requestKey);

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.personName.toLowerCase().includes(q) ||
        item.eventTitle.toLowerCase().includes(q) ||
        (item.crossZone ?? "").toLowerCase().includes(q)
    );
  }, [items, search]);

  const uniquePeopleCount = React.useMemo(
    () => new Set(filteredItems.map((i) => i.personName.toLowerCase())).size,
    [filteredItems]
  );

  if (!level) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[86vh] max-w-2xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Users className="h-4 w-4 text-primary" />
            {level} Attendees
          </DialogTitle>
          <DialogDescription className="text-xs">
            People in {level} who checked in during the selected report period.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search attendee, event, or cross zone..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          {!isLoading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className="tabular-nums">
                {filteredItems.length.toLocaleString()} check-ins
              </Badge>
              <Badge variant="secondary" className="tabular-nums">
                {uniquePeopleCount.toLocaleString()} unique
              </Badge>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading attendees...
            </div>
          ) : filteredItems.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              No attendees found for {level} in this period.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {filteredItems.map((item) => (
                <div
                  key={item.recordId}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.personName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {item.eventTitle} · {formatReportDate(item.eventDate)}
                      {item.crossZone ? ` · ${item.crossZone}` : ""}
                    </p>
                  </div>
                  {onSelectEvent && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 shrink-0 px-2 text-xs"
                      onClick={() =>
                        onSelectEvent({
                          id: item.eventId,
                          title: item.eventTitle,
                          event_type: item.eventType,
                          event_date: item.eventDate,
                        })
                      }
                    >
                      <Eye className="mr-1 h-3.5 w-3.5" />
                      Event
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface SpecialEventsDirectoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onViewEvent: (event: AttendanceDetailsEventTarget) => void;
}

export function SpecialEventsDirectoryDialog({
  open,
  onOpenChange,
  onViewEvent,
}: SpecialEventsDirectoryDialogProps) {
  const [events, setEvents] = React.useState<SpecialEventReportItem[]>([]);
  const [churches, setChurches] = React.useState<string[]>([]);
  const [crossZones, setCrossZones] = React.useState<string[]>([]);
  const [hasLoaded, setHasLoaded] = React.useState(false);

  const [search, setSearch] = React.useState("");
  const [monthFilter, setMonthFilter] = React.useState<string>("all");
  const [eventTypeFilter, setEventTypeFilter] = React.useState<string>("all");
  const [scopeFilter, setScopeFilter] = React.useState<string>("all");
  const [churchFilter, setChurchFilter] = React.useState<string>("all");
  const [crossZoneFilter, setCrossZoneFilter] = React.useState<string>("all");

  React.useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchSpecialEventsDirectoryAction().then((res) => {
      if (!active) return;
      setHasLoaded(true);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load special events directory.");
        return;
      }
      setEvents(res.data.events);
      setChurches(res.data.churches);
      setCrossZones(res.data.crossZones);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const isLoading = Boolean(open && !hasLoaded);

  const eventTypeOptions = React.useMemo(() => {
    const set = new Set<string>(SPECIAL_EVENT_TYPES);
    for (const ev of events) {
      if (ev.special_event_type) set.add(ev.special_event_type);
    }
    return Array.from(set);
  }, [events]);

  const filteredEvents = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (q) {
        const matchTitle = ev.title.toLowerCase().includes(q);
        const matchType = (ev.special_event_type ?? "")
          .toLowerCase()
          .includes(q);
        const matchOwner = (ev.event_owner ?? "").toLowerCase().includes(q);
        if (!matchTitle && !matchType && !matchOwner) return false;
      }
      if (monthFilter !== "all") {
        const evMonth = Number(ev.event_date.slice(5, 7));
        if (evMonth !== Number(monthFilter)) return false;
      }
      if (eventTypeFilter !== "all") {
        if (ev.special_event_type !== eventTypeFilter) return false;
      }
      if (scopeFilter !== "all") {
        if (ev.event_scope !== scopeFilter) return false;
      }
      if (churchFilter !== "all") {
        const matchesOwner =
          ev.event_scope === "Church" && ev.event_owner === churchFilter;
        const matchesAttendees = ev.churches.includes(churchFilter);
        if (!matchesOwner && !matchesAttendees) return false;
      }
      if (crossZoneFilter !== "all") {
        const matchesOwner =
          ev.event_scope === "Cross Zone" && ev.event_owner === crossZoneFilter;
        const matchesAttendees = ev.crossZones.includes(crossZoneFilter);
        if (!matchesOwner && !matchesAttendees) return false;
      }
      return true;
    });
  }, [
    events,
    search,
    monthFilter,
    eventTypeFilter,
    scopeFilter,
    churchFilter,
    crossZoneFilter,
  ]);

  const hasActiveFilters =
    search.trim() !== "" ||
    monthFilter !== "all" ||
    eventTypeFilter !== "all" ||
    scopeFilter !== "all" ||
    churchFilter !== "all" ||
    crossZoneFilter !== "all";

  const resetFilters = () => {
    setSearch("");
    setMonthFilter("all");
    setEventTypeFilter("all");
    setScopeFilter("all");
    setChurchFilter("all");
    setCrossZoneFilter("all");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-4xl flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            Special Events Directory
          </DialogTitle>
          <DialogDescription className="text-xs">
            Search and filter all Special Events, then view attendance details
            and attendee names.
          </DialogDescription>
        </DialogHeader>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search special events..."
              className="h-9 pl-8 text-xs"
            />
          </div>

          <Select value={monthFilter} onValueChange={setMonthFilter}>
            <SelectTrigger className="h-9 text-xs" aria-label="Month">
              <SelectValue placeholder="Month" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Months</SelectItem>
              {DIRECTORY_MONTHS.map((m) => (
                <SelectItem key={m.value} value={String(m.value)}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={eventTypeFilter} onValueChange={setEventTypeFilter}>
            <SelectTrigger className="h-9 text-xs" aria-label="Event Type">
              <SelectValue placeholder="Event Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Event Types</SelectItem>
              {eventTypeOptions.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={scopeFilter} onValueChange={setScopeFilter}>
            <SelectTrigger className="h-9 text-xs" aria-label="Scope">
              <SelectValue placeholder="Scope" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Scopes</SelectItem>
              {SPECIAL_EVENT_SCOPES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={churchFilter} onValueChange={setChurchFilter}>
            <SelectTrigger className="h-9 text-xs" aria-label="Church">
              <SelectValue placeholder="Church" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Churches</SelectItem>
              {churches.map((ch) => (
                <SelectItem key={ch} value={ch}>
                  {ch}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={crossZoneFilter} onValueChange={setCrossZoneFilter}>
            <SelectTrigger className="h-9 text-xs" aria-label="Cross Zone">
              <SelectValue placeholder="Cross Zone" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Cross Zones</SelectItem>
              {crossZones.map((cz) => (
                <SelectItem key={cz} value={cz}>
                  {cz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {filteredEvents.length.toLocaleString()} special event
            {filteredEvents.length === 1 ? "" : "s"} found
          </span>
          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={resetFilters}
            >
              <X className="mr-1 h-3.5 w-3.5" />
              Reset Filters
            </Button>
          )}
        </div>

        {/* Directory List */}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading special events...
            </div>
          ) : filteredEvents.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              No special events match your filters.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{ev.title}</p>
                      {ev.special_event_type && (
                        <Badge variant="secondary" className="text-[11px]">
                          {ev.special_event_type}
                        </Badge>
                      )}
                      {ev.event_scope && (
                        <Badge variant="outline" className="text-[11px]">
                          {ev.event_scope}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {formatReportDate(ev.event_date)}
                      {ev.event_owner ? ` · ${ev.event_owner}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums">
                        {ev.count.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Present
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      onClick={() =>
                        onViewEvent({
                          id: ev.id,
                          title: ev.title,
                          event_type: "special_event",
                          event_date: ev.event_date,
                          special_event_type: ev.special_event_type,
                          event_scope: ev.event_scope,
                          event_owner: ev.event_owner,
                          status: ev.status,
                          count: ev.count,
                        })
                      }
                    >
                      <Eye className="mr-1 h-3.5 w-3.5" />
                      View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
