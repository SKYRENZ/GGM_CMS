"use client";

import * as React from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Church,
  Loader2,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Star,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createSpecialEventAction,
  fetchAttendanceEventsAction,
  fetchEventAttendanceRecordsAction,
  markAttendanceBatchAction,
  openAttendanceSessionAction,
  quickAddVisitorAction,
  removeAttendanceCheckInAction,
  searchAttendanceSubjectsAction,
} from "@/app/(dashboard)/attendance/actions";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { canCreateSpecialEvent, canMarkAttendance } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import { LEVELS } from "@/types/people";
import {
  ATTENDANCE_GATHERING_LEVELS,
  SPECIAL_EVENT_PRESETS,
  type AttendanceEvent,
  type AttendanceEventType,
  type AttendanceRecord,
  type UnifiedAttendanceSubject,
} from "@/types/attendance";
import type { UserRole } from "@/types/auth";

/**
 * Returns the ISO date (YYYY-MM-DD) for the current week's Sunday
 * (today if Sunday, otherwise the most recent Sunday).
 */
function getCurrentSundayIso(baseIso: string): string {
  const base = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return baseIso;
  const day = base.getDay(); // 0 = Sunday
  base.setDate(base.getDate() - day);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatLongDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function getSundayOptions(currentSundayIso: string): string[] {
  const base = new Date(`${currentSundayIso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return [currentSundayIso];
  const sundays: string[] = [];
  // Include 2 upcoming Sundays and 16 past Sundays
  for (let offset = -2; offset <= 16; offset += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - offset * 7);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    sundays.push(`${y}-${m}-${day}`);
  }
  return sundays;
}

interface AttendanceWorkspaceProps {
  userRole: UserRole;
  initialEvents: AttendanceEvent[];
  initialDate: string;
  crossZones?: string[];
}

export function AttendanceWorkspace({
  userRole,
  initialEvents,
  initialDate,
  crossZones = [],
}: AttendanceWorkspaceProps) {
  const canCreateSpecial = canCreateSpecialEvent(userRole);
  const canCheckIn = canMarkAttendance(userRole);
  const currentSundayIso = React.useMemo(
    () => getCurrentSundayIso(initialDate),
    [initialDate]
  );
  const sundayOptions = React.useMemo(
    () => getSundayOptions(currentSundayIso),
    [currentSundayIso]
  );

  const [events, setEvents] = React.useState<AttendanceEvent[]>(initialEvents);
  const [selectionModalType, setSelectionModalType] =
    React.useState<AttendanceEventType | null>(null);
  const [selectedGatheringLevel, setSelectedGatheringLevel] =
    React.useState<string>(ATTENDANCE_GATHERING_LEVELS[0]);
  const [sundayDate, setSundayDate] = React.useState(currentSundayIso);
  const [gatheringDate, setGatheringDate] = React.useState(initialDate);
  const [activeEvent, setActiveEvent] = React.useState<AttendanceEvent | null>(
    null
  );
  const [records, setRecords] = React.useState<AttendanceRecord[]>([]);
  const [isLoadingSession, setIsLoadingSession] = React.useState(false);

  // Check-in search, scope filters, queue & QR-ready mode
  const [checkInMode, setCheckInMode] = React.useState<"manual" | "qr">(
    "manual"
  );
  const [includePeople, setIncludePeople] = React.useState(true);
  const [includeMinisters, setIncludeMinisters] = React.useState(true);
  const [includeMembers, setIncludeMembers] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<
    UnifiedAttendanceSubject[]
  >([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [queue, setQueue] = React.useState<UnifiedAttendanceSubject[]>([]);
  const [isSubmittingQueue, setIsSubmittingQueue] = React.useState(false);

  // Mobile expandable Attendance Summary
  const [mobileSummaryOpen, setMobileSummaryOpen] = React.useState(false);

  // Create Special Event modal
  const [isCreateSpecialOpen, setIsCreateSpecialOpen] = React.useState(false);
  const [specialTitle, setSpecialTitle] = React.useState("");
  const [specialDate, setSpecialDate] = React.useState(initialDate);
  const [isCreatingSpecial, setIsCreatingSpecial] = React.useState(false);

  // Quick Add Visitor modal
  const [isQuickAddOpen, setIsQuickAddOpen] = React.useState(false);
  const [visitorName, setVisitorName] = React.useState("");
  const [visitorLevel, setVisitorLevel] = React.useState<string>("Youth");
  const [visitorZone, setVisitorZone] = React.useState<string>("__none__");
  const [isAddingVisitor, setIsAddingVisitor] = React.useState(false);

  const loadRecords = React.useCallback(async (eventId: string) => {
    const res = await fetchEventAttendanceRecordsAction(eventId);
    if (res.success && res.data) {
      setRecords(res.data);
    }
  }, []);

  const refreshAllQuietly = React.useCallback(async () => {
    const eventsRes = await fetchAttendanceEventsAction();
    if (eventsRes.success && eventsRes.data) {
      setEvents(eventsRes.data);
    }
    if (activeEvent) {
      await loadRecords(activeEvent.id);
    }
  }, [activeEvent, loadRecords]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "attendance-workspace-realtime",
    tables: ["attendance_records", "attendance_events"],
    onSync: refreshAllQuietly,
    statusMessage: "Attendance Updated",
  });

  // Search unified database only when a search query is entered
  const trimmedSearch = searchQuery.trim();
  React.useEffect(() => {
    if (!activeEvent || !trimmedSearch) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const res = await searchAttendanceSubjectsAction(trimmedSearch, {
        includePeople,
        includeMinisters,
        includeMembers,
      });
      if (cancelled) return;
      setIsSearching(false);
      if (res.success && res.data) {
        setSearchResults(res.data);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeEvent, trimmedSearch, includePeople, includeMinisters, includeMembers]);

  async function handleOpenSundayService(targetDate = sundayDate) {
    setSelectionModalType(null);
    setSundayDate(targetDate);
    setIncludePeople(true);
    setIncludeMinisters(true);
    setIncludeMembers(true);
    setIsLoadingSession(true);
    const res = await openAttendanceSessionAction({
      eventType: "sunday_service",
      title: "Sunday Service",
      level: null,
      eventDate: targetDate,
    });
    setIsLoadingSession(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to open Sunday Service.");
      return;
    }
    setActiveEvent(res.data);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(res.data.id);
  }

  async function handleOpenGathering(
    level: string,
    targetDate = gatheringDate
  ) {
    setSelectionModalType(null);
    setSelectedGatheringLevel(level);
    setGatheringDate(targetDate);
    setIncludePeople(true);
    setIncludeMinisters(false);
    setIsLoadingSession(true);
    const res = await openAttendanceSessionAction({
      eventType: "gathering",
      title: `${level} Gathering`,
      level,
      eventDate: targetDate,
    });
    setIsLoadingSession(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to open Gathering session.");
      return;
    }
    setActiveEvent(res.data);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(res.data.id);
  }

  async function handleSelectSpecialEvent(ev: AttendanceEvent) {
    setSelectionModalType(null);
    setIncludePeople(true);
    setIncludeMinisters(true);
    setIsLoadingSession(true);
    setActiveEvent(ev);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(ev.id);
    setIsLoadingSession(false);
  }

  async function handleCreateSpecialEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!specialTitle.trim()) {
      toast.error("Please enter an event name.");
      return;
    }
    setIsCreatingSpecial(true);
    const res = await createSpecialEventAction({
      title: specialTitle,
      eventDate: specialDate,
    });
    setIsCreatingSpecial(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to create special event.");
      return;
    }
    toast.success(`Created ${res.data.title}.`);
    setEvents((prev) => [res.data!, ...prev]);
    setIsCreateSpecialOpen(false);
    setSpecialTitle("");
    await handleSelectSpecialEvent(res.data);
  }

  function openQuickAddModal() {
    setVisitorName(trimmedSearch);
    const defaultLevel =
      activeEvent?.level && (LEVELS as readonly string[]).includes(activeEvent.level)
        ? activeEvent.level
        : activeEvent?.level === "Adult & Young Adult"
          ? "Young Adult"
          : activeEvent?.level === "Kids Story"
            ? "Kids"
            : "Youth";
    setVisitorLevel(defaultLevel);
    setVisitorZone("__none__");
    setIsQuickAddOpen(true);
  }

  async function handleQuickAddVisitor(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEvent || !visitorName.trim()) {
      toast.error("Full Name is required.");
      return;
    }
    setIsAddingVisitor(true);
    const res = await quickAddVisitorAction({
      eventId: activeEvent.id,
      fullName: visitorName,
      level: visitorLevel,
      crossZone: visitorZone === "__none__" ? null : visitorZone,
    });
    setIsAddingVisitor(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to quick add visitor.");
      return;
    }
    setRecords((prev) => {
      if (prev.some((r) => r.id === res.data!.record.id)) return prev;
      return [res.data!.record, ...prev];
    });
    setIsQuickAddOpen(false);
    setSearchQuery("");
    toast.success(`${visitorName.trim()} added (Pending Profile) and marked present.`);
  }

  const recordBySubjectKey = React.useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of records) {
      if (r.person_id) map.set(`person:${r.person_id}`, r);
      if (r.profile_id) map.set(`minister:${r.profile_id}`, r);
    }
    return map;
  }, [records]);

  const queueKeys = React.useMemo(
    () => new Set(queue.map((q) => q.subject_key)),
    [queue]
  );

  function handleToggleQueue(subject: UnifiedAttendanceSubject) {
    if (!canCheckIn) return;
    if (recordBySubjectKey.has(subject.subject_key)) return;
    setQueue((prev) => {
      if (prev.some((q) => q.subject_key === subject.subject_key)) {
        return prev.filter((q) => q.subject_key !== subject.subject_key);
      }
      return [...prev, subject];
    });
  }

  async function handleMarkQueuePresent() {
    if (!activeEvent || queue.length === 0 || !canCheckIn) return;
    setIsSubmittingQueue(true);
    const res = await markAttendanceBatchAction({
      eventId: activeEvent.id,
      subjects: queue,
      method: "manual",
    });
    setIsSubmittingQueue(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to mark attendees present.");
      return;
    }
    const addedCount = res.data.length;
    setRecords((prev) => {
      const existingIds = new Set(prev.map((r) => r.id));
      const fresh = res.data!.filter((r) => !existingIds.has(r.id));
      return [...fresh, ...prev];
    });
    setQueue([]);
    toast.success(
      `Marked ${addedCount} ${addedCount === 1 ? "person" : "people"} present.`
    );
  }

  const levelBreakdown = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
      counts.set(lvl, 0);
    }
    for (const r of records) {
      if (r.level && counts.has(r.level)) {
        counts.set(r.level, (counts.get(r.level) ?? 0) + 1);
      }
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return ATTENDANCE_GATHERING_LEVELS.map((level) => {
      const count = counts.get(level) ?? 0;
      const pct = Math.round((count / maxCount) * 100);
      return { level, count, pct };
    });
  }, [records]);

  const specialEvents = React.useMemo(
    () => events.filter((e) => e.event_type === "special_event"),
    [events]
  );

  const hasAttendanceStarted = records.length > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Attendance
            </h1>
            {recentUpdateLabel && (
              <Badge
                variant="secondary"
                className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                {recentUpdateLabel}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeEvent
              ? `${activeEvent.title} • ${formatLongDate(activeEvent.event_date)}`
              : "Select an event to begin attendance check-in."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeEvent?.event_type === "sunday_service" && (
            <Select
              value={sundayDate}
              onValueChange={(v) => void handleOpenSundayService(v)}
            >
              <SelectTrigger
                className="h-9 w-48 text-xs font-medium"
                aria-label="Select Sunday Service Date"
              >
                <Calendar className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sundayOptions.map((d) => (
                  <SelectItem key={d} value={d}>
                    {formatLongDate(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {activeEvent?.event_type === "gathering" && (
            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="date"
                value={gatheringDate}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next && activeEvent.level) {
                    void handleOpenGathering(activeEvent.level, next);
                  }
                }}
                aria-label="Gathering Date"
                className="bg-transparent text-xs font-medium focus:outline-none"
              />
            </div>
          )}
          {activeEvent && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setActiveEvent(null);
                setQueue([]);
                setSearchQuery("");
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Change Event
            </Button>
          )}
        </div>
      </div>

      {/* STEP 1: Select Event (Only 3 large cards; event options open in floating panel) */}
      {!activeEvent && !isLoadingSession && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* 1. Sunday Service (Primary) */}
          <button
            type="button"
            onClick={() => setSelectionModalType("sunday_service")}
            className="flex cursor-pointer flex-col justify-between rounded-2xl border border-primary/30 bg-card p-6 text-left shadow-xs transition-all hover:border-primary hover:bg-primary/5 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <Church className="h-5 w-5" />
                Weekly Primary
              </span>
              <Badge variant="secondary" className="text-[10px]">
                {formatLongDate(currentSundayIso)}
              </Badge>
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-bold">Sunday Service</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Tap to choose a Sunday date and start check-in.
              </p>
            </div>
          </button>

          {/* 2. Gatherings */}
          <button
            type="button"
            onClick={() => setSelectionModalType("gathering")}
            className="flex cursor-pointer flex-col justify-between rounded-2xl border border-border bg-card p-6 text-left shadow-xs transition-all hover:border-primary hover:bg-primary/5 hover:shadow-md"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <Sparkles className="h-5 w-5" />
              By Level
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-bold">Gatherings</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Adult &amp; Young Adult, Singles, Youth, Bridging, Kids Story.
              </p>
            </div>
          </button>

          {/* 3. Special Events */}
          <button
            type="button"
            onClick={() => setSelectionModalType("special_event")}
            className="flex cursor-pointer flex-col justify-between rounded-2xl border border-border bg-card p-6 text-left shadow-xs transition-all hover:border-primary hover:bg-primary/5 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                <Star className="h-5 w-5" />
                Ministry Events
              </span>
              <Badge variant="outline" className="text-[10px] tabular-nums">
                {specialEvents.length}
              </Badge>
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-bold">Special Events</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Youth Camp, Leadership Summit, Christmas Party, and more.
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Loading Event Session */}
      {isLoadingSession && (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Opening attendance session...
          </CardContent>
        </Card>
      )}

      {/* STEP 2: Active Event Check-In Workflow */}
      {activeEvent && !isLoadingSession && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Search Person + Attendance Queue */}
            <div className="space-y-4 lg:col-span-7">
              <Card>
                <CardHeader className="space-y-3 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                      <Users className="h-4 w-4 text-primary" />
                      Search Person
                    </CardTitle>
                    <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
                      <button
                        type="button"
                        onClick={() => setCheckInMode("manual")}
                        className={cn(
                          "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          checkInMode === "manual"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Manual Search
                      </button>
                      <button
                        type="button"
                        onClick={() => setCheckInMode("qr")}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          checkInMode === "qr"
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <QrCode className="h-3 w-3" />
                        QR Check-In
                      </button>
                    </div>
                  </div>

                  {checkInMode === "manual" && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                          <input
                            type="checkbox"
                            checked={includePeople}
                            onChange={(e) => setIncludePeople(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-border accent-primary"
                          />
                          Cross Zone People
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                          <input
                            type="checkbox"
                            checked={includeMinisters}
                            onChange={(e) =>
                              setIncludeMinisters(e.target.checked)
                            }
                            className="h-3.5 w-3.5 rounded border-border accent-primary"
                          />
                          Ministers
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                          <input
                            type="checkbox"
                            checked={includeMembers}
                            onChange={(e) =>
                              setIncludeMembers(e.target.checked)
                            }
                            className="h-3.5 w-3.5 rounded border-border accent-primary"
                          />
                          Members
                        </label>
                      </div>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search person by name..."
                          className="pl-9"
                          autoFocus
                        />
                      </div>
                    </div>
                  )}
                </CardHeader>

                <CardContent className="pt-0">
                  {checkInMode === "qr" ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-12 text-center">
                      <QrCode className="h-10 w-10 text-muted-foreground" />
                      <p className="text-sm font-semibold">QR Check-In Ready</p>
                      <p className="max-w-sm text-xs text-muted-foreground">
                        QR check-in support will be enabled in a future update.
                        Use Manual Search to queue and mark attendees present.
                      </p>
                    </div>
                  ) : !trimmedSearch ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      Type a name above to search and select attendees.
                    </p>
                  ) : isSearching ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Searching...
                    </div>
                  ) : searchResults.length === 0 ? (
                    <div className="space-y-3 py-6 text-center">
                      <p className="text-xs text-muted-foreground">
                        No matching people found for &ldquo;{trimmedSearch}&rdquo;.
                      </p>
                      {canCheckIn && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={openQuickAddModal}
                        >
                          <Plus className="h-4 w-4" />
                          Quick Add Visitor
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                      {searchResults.map((subject) => {
                        const isAlreadyPresent = recordBySubjectKey.has(
                          subject.subject_key
                        );
                        const isQueued = queueKeys.has(subject.subject_key);

                        return (
                          <button
                            key={subject.subject_key}
                            type="button"
                            disabled={isAlreadyPresent || !canCheckIn}
                            onClick={() => handleToggleQueue(subject)}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                              isAlreadyPresent
                                ? "cursor-default border-emerald-500/30 bg-emerald-500/10"
                                : isQueued
                                  ? "cursor-pointer border-primary bg-primary/10"
                                  : "cursor-pointer border-border bg-background hover:border-primary/50 hover:bg-accent/40"
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">
                                {subject.name}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                {subject.level ?? "No Level"} &bull;{" "}
                                {subject.cross_zone ?? "No Cross Zone"}
                              </p>
                            </div>

                            {isAlreadyPresent ? (
                              <Badge className="shrink-0 bg-emerald-500 text-white hover:bg-emerald-500">
                                <Check className="mr-1 h-3 w-3" />
                                Present
                              </Badge>
                            ) : isQueued ? (
                              <Badge className="shrink-0">
                                <Check className="mr-1 h-3 w-3" />
                                Queued
                              </Badge>
                            ) : (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium">
                                <UserPlus className="h-3 w-3" />
                                Select
                              </span>
                            )}
                          </button>
                        );
                      })}
                      </div>
                      {canCheckIn && (
                        <div className="flex justify-end pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={openQuickAddModal}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Quick Add Visitor
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Attendance Queue */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold tabular-nums">
                      Selected ({queue.length})
                    </CardTitle>
                    {queue.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-muted-foreground"
                        onClick={() => setQueue([])}
                      >
                        Clear Queue
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  {queue.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border py-5 text-center text-xs text-muted-foreground">
                      Tap people above to add them to the attendance queue.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {queue.map((person) => (
                          <div
                            key={person.subject_key}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {person.name}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {person.level ?? "No Level"} &bull;{" "}
                                {person.cross_zone ?? "No Cross Zone"}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() => handleToggleQueue(person)}
                              aria-label={`Remove ${person.name} from queue`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>

                      <Button
                        type="button"
                        className="w-full"
                        disabled={isSubmittingQueue || !canCheckIn}
                        onClick={() => void handleMarkQueuePresent()}
                      >
                        {isSubmittingQueue ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        Mark Present ({queue.length})
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Column (Desktop): Present Today (Only visible after attendance begins) */}
            {hasAttendanceStarted && (
              <div className="hidden lg:col-span-5 lg:block">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center justify-between text-sm font-semibold">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        Present Today
                      </span>
                      <Badge variant="secondary" className="tabular-nums">
                        {records.length}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="max-h-[30rem] space-y-1.5 overflow-y-auto pr-1">
                      {records.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {rec.person_name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {rec.level ?? "No Level"} &bull;{" "}
                              {rec.cross_zone ?? "No Cross Zone"}
                            </p>
                          </div>
                          {canCheckIn && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                void removeAttendanceCheckInAction(rec.id).then(
                                  (r) => {
                                    if (r.success) {
                                      setRecords((prev) =>
                                        prev.filter(
                                          (item) => item.id !== rec.id
                                        )
                                      );
                                    }
                                  }
                                )
                              }
                              aria-label={`Remove ${rec.person_name}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>

          {/* Mobile Expandable Attendance Summary (Only after attendance begins) */}
          {hasAttendanceStarted && (
            <div className="space-y-3 lg:hidden">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-between"
                onClick={() => setMobileSummaryOpen((prev) => !prev)}
                aria-expanded={mobileSummaryOpen}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Attendance Summary ({records.length})
                </span>
                {mobileSummaryOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>

              {mobileSummaryOpen && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    {levelBreakdown.map((item) => (
                      <Card key={item.level}>
                        <CardContent className="space-y-1.5 p-3">
                          <p className="truncate text-[11px] font-medium text-muted-foreground">
                            {item.level}
                          </p>
                          <p className="text-xl font-bold tabular-nums">
                            {item.count}
                          </p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-semibold">
                        Present Today ({records.length})
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 pt-0">
                      {records.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {rec.person_name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {rec.level ?? "No Level"} &bull;{" "}
                              {rec.cross_zone ?? "No Cross Zone"}
                            </p>
                          </div>
                          {canCheckIn && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                void removeAttendanceCheckInAction(rec.id).then(
                                  (r) => {
                                    if (r.success) {
                                      setRecords((prev) =>
                                        prev.filter(
                                          (item) => item.id !== rec.id
                                        )
                                      );
                                    }
                                  }
                                )
                              }
                              aria-label={`Remove ${rec.person_name}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}

          {/* Desktop Attendance Visualizer (Only visible after attendance begins) */}
          {hasAttendanceStarted && (
            <section
              aria-label="Attendance Visualizer"
              className="hidden space-y-3 lg:block"
            >
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Attendance by Level
              </h2>
              <div className="grid grid-cols-5 gap-3">
                {levelBreakdown.map((item) => (
                  <Card key={item.level}>
                    <CardContent className="space-y-2 p-4">
                      <p className="truncate text-xs font-medium text-muted-foreground">
                        {item.level}
                      </p>
                      <p className="text-2xl font-bold tabular-nums">
                        {item.count}
                      </p>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{
                            width: `${item.count > 0 ? item.pct : 0}%`,
                          }}
                        />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Floating Event Selection Panel (Mobile Bottom Sheet / Desktop Modal) */}
      {selectionModalType && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setSelectionModalType(null)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {selectionModalType === "sunday_service"
                  ? "Sunday Service Date"
                  : selectionModalType === "gathering"
                    ? "Choose Gathering"
                    : "Special Events"}
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSelectionModalType(null)}
                aria-label="Close event selector"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {selectionModalType === "sunday_service" && (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  Only Sunday dates may be selected for Sunday Service.
                </p>
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {sundayOptions.map((d) => {
                    const selected = sundayDate === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSundayDate(d)}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                          selected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background hover:border-primary/40"
                        )}
                      >
                        <span>{formatLongDate(d)}</span>
                        {d === currentSundayIso && (
                          <Badge variant="secondary" className="text-[10px]">
                            Current Sunday
                          </Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => void handleOpenSundayService(sundayDate)}
                >
                  Continue
                </Button>
              </div>
            )}

            {selectionModalType === "gathering" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Choose Gathering</Label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {ATTENDANCE_GATHERING_LEVELS.map((lvl) => {
                      const selected = selectedGatheringLevel === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setSelectedGatheringLevel(lvl)}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                            selected
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-background hover:border-primary/40"
                          )}
                        >
                          <span>{lvl}</span>
                          {selected && <Check className="h-4 w-4" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gathering-modal-date" className="text-xs">
                    Date
                  </Label>
                  <Input
                    id="gathering-modal-date"
                    type="date"
                    value={gatheringDate}
                    onChange={(e) => setGatheringDate(e.target.value)}
                  />
                </div>

                <Button
                  type="button"
                  className="w-full"
                  onClick={() =>
                    void handleOpenGathering(
                      selectedGatheringLevel,
                      gatheringDate
                    )
                  }
                >
                  Continue
                </Button>
              </div>
            )}

            {selectionModalType === "special_event" && (
              <div className="space-y-4">
                {specialEvents.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                    No special events created yet.
                  </p>
                ) : (
                  <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                    {specialEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => void handleSelectSpecialEvent(ev)}
                        className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
                      >
                        <div>
                          <p className="text-sm font-semibold">{ev.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatLongDate(ev.event_date)}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-[11px]">
                          Select
                        </Badge>
                      </button>
                    ))}
                  </div>
                )}

                {canCreateSpecial && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setSelectionModalType(null);
                      setSpecialDate(initialDate);
                      setIsCreateSpecialOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Create Special Event
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Add Visitor Dialog */}
      <Dialog open={isQuickAddOpen} onOpenChange={setIsQuickAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Quick Add Visitor</DialogTitle>
            <DialogDescription>
              Creates a Pending Profile and marks them present immediately.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickAddVisitor} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="visitor-full-name" className="text-xs">
                Full Name
              </Label>
              <Input
                id="visitor-full-name"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="e.g. John Santos"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Level</Label>
              <Select value={visitorLevel} onValueChange={setVisitorLevel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {lvl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Cross Zone (Optional)</Label>
              <Select value={visitorZone} onValueChange={setVisitorZone}>
                <SelectTrigger>
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None (Route to Gatherings)</SelectItem>
                  {crossZones.map((z) => (
                    <SelectItem key={z} value={z}>
                      {z}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsQuickAddOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isAddingVisitor}>
                {isAddingVisitor && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Add &amp; Mark Present
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Special Event Dialog (Admin / Pastor only) */}
      <Dialog open={isCreateSpecialOpen} onOpenChange={setIsCreateSpecialOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Special Event</DialogTitle>
            <DialogDescription>
              Choose a preset or enter a custom ministry event name.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSpecialEvent} className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {SPECIAL_EVENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSpecialTitle(preset)}
                  className={cn(
                    "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                    specialTitle === preset
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/20 hover:border-primary/40"
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="special-event-title" className="text-xs">
                Event Name
              </Label>
              <Input
                id="special-event-title"
                value={specialTitle}
                onChange={(e) => setSpecialTitle(e.target.value)}
                placeholder="e.g. Youth Camp"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="special-event-date" className="text-xs">
                Event Date
              </Label>
              <Input
                id="special-event-date"
                type="date"
                value={specialDate}
                onChange={(e) => setSpecialDate(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateSpecialOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingSpecial}>
                {isCreatingSpecial && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Create Event
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
