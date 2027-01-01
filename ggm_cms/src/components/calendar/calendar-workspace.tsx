"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Loader2,
  MapPin,
  Palette,
  Pencil,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  checkCalendarConflictsAction,
  createCalendarEventAction,
  createCalendarProgramAction,
  deleteCalendarEventAction,
  deleteRecurringCalendarEventAction,
  editRecurringCalendarEventAction,
  fetchCalendarColorsAction,
  fetchCalendarEventsAction,
  fetchCalendarProgramsAction,
  saveCalendarColorsAction,
  updateCalendarEventAction,
  updateCalendarProgramAction,
} from "@/app/(dashboard)/calendar/actions";
import { dispatchDueCalendarRemindersAction } from "@/app/(dashboard)/calendar/push-actions";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import {
  ResponsiveDatePicker,
  ResponsiveTimePicker,
} from "@/components/calendar/calendar-date-time-pickers";
import { CalendarColorPicker } from "@/components/calendar/calendar-color-picker";
import { CalendarDuplicateModal } from "@/components/calendar/calendar-duplicate-modal";
import {
  CalendarFilterSort,
  countActiveCalendarFilters,
  DEFAULT_CALENDAR_FILTER_SORT,
  matchesCalendarFilterSort,
  sortCalendarDayEvents,
  type CalendarFilterSortState,
} from "@/components/calendar/calendar-filter-sort";
import { CalendarMultiSelect } from "@/components/calendar/calendar-multi-select";
import { CalendarRecurrenceEditor } from "@/components/calendar/calendar-recurrence-editor";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import {
  addDaysToDateKey,
  describeRecurrenceRule,
  generateOccurrenceDateKeys,
  getDefaultRecurrenceRule,
  parseRecurrenceRule,
  serializeRecurrenceRule,
  toManilaDateKey,
  toManilaTimeHHmm,
  type RecurrenceRule,
} from "@/lib/calendar/recurrence";
import {
  REMINDER_SCOPE_OPTIONS,
  REMINDER_TIMING_OPTIONS,
} from "@/lib/notifications/calendar-reminders";

const CalendarPrintStudio = dynamic(
  () =>
    import("@/components/calendar/calendar-print-studio").then(
      (m) => m.CalendarPrintStudio
    ),
  { ssr: false }
);
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  canCreateCalendarEvent,
  canCustomizeCalendarColors,
  canManageCalendarEvent,
  getAllowedCalendarScopes,
} from "@/lib/auth/permissions";
import {
  CALENDAR_COLOR_PALETTE,
  DEFAULT_CALENDAR_COLORS,
  getCalendarColorStyle,
  getEventAssignedLevels,
  getLevelDisplayLabel,
  isBagongSilangChurchEvent,
  resolveCalendarEventColor,
  type CalendarColorConfig,
  type CalendarColorValue,
} from "@/lib/calendar/colors";
import { queryKeys } from "@/lib/queries/keys";
import { cn } from "@/lib/utils";
import {
  assignedMinistryToLevels,
  type UserProfile,
} from "@/types/auth";
import {
  calendarScopeToOwnerType,
  normalizeCalendarEventType,
  type CalendarConflictWarning,
  type CalendarEvent,
  type CalendarEventInput,
  type CalendarEventReminderInput,
  type CalendarEventType,
  type CalendarProgram,
  type CalendarReminderNotifyScope,
  type CalendarReminderTimingType,
  type CalendarScope,
  type RecurringEditScope,
} from "@/types/calendar";
import {
  LEVELS,
  type Level,
  type SatelliteChurchWithZones,
} from "@/types/people";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

interface CalendarMonthCellProps {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  dayEvents: CalendarEvent[];
  hasDayWithMoreThanTwo: boolean;
  weekCount: number;
  colorConfig: CalendarColorConfig;
  onSelectDate: (dateKey: string) => void;
  onSelectEvent: (event: CalendarEvent) => void;
}

const CalendarMonthCell = React.memo(function CalendarMonthCell({
  dateKey,
  dayNumber,
  inCurrentMonth,
  isToday,
  dayEvents,
  hasDayWithMoreThanTwo,
  weekCount,
  colorConfig,
  onSelectDate,
  onSelectEvent,
}: CalendarMonthCellProps) {
  const visibleEvents = hasDayWithMoreThanTwo
    ? dayEvents
    : dayEvents.slice(0, weekCount >= 6 ? 2 : 3);
  const overflowCount = dayEvents.length - visibleEvents.length;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelectDate(dateKey)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectDate(dateKey);
        }
      }}
      className={cn(
        "flex min-h-[60px] cursor-pointer flex-col p-1 text-left transition-colors hover:bg-muted/30 focus:outline-none focus:ring-1 focus:ring-primary sm:p-1.5 md:min-h-0",
        !hasDayWithMoreThanTwo && "overflow-hidden",
        !inCurrentMonth && "bg-muted/20 text-muted-foreground/60"
      )}
    >
      <div className="flex shrink-0 items-center justify-between">
        <span
          className={cn(
            "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums sm:h-6 sm:w-6 sm:text-xs",
            isToday
              ? "bg-primary text-primary-foreground shadow-xs"
              : inCurrentMonth
                ? "text-foreground"
                : "text-muted-foreground/60"
          )}
        >
          {dayNumber}
        </span>
      </div>

      {/* Mobile: Compact dot indicators */}
      {dayEvents.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden">
          {dayEvents.slice(0, 4).map((ev) => {
            const style = resolveCalendarEventColor(ev, colorConfig);
            return (
              <span
                key={ev.id}
                className={cn("h-1.5 w-1.5 rounded-full", style.dot)}
                style={style.dotStyle}
              />
            );
          })}
          {dayEvents.length > 4 && (
            <span className="text-[9px] font-medium text-muted-foreground">
              +{dayEvents.length - 4}
            </span>
          )}
        </div>
      )}

      {/* Tablet & Desktop: Compact colored event labels */}
      <div
        className={cn(
          "mt-1 hidden min-h-0 flex-1 space-y-0.5 sm:block",
          !hasDayWithMoreThanTwo && "overflow-hidden"
        )}
      >
        {visibleEvents.map((ev) => {
          const style = resolveCalendarEventColor(ev, colorConfig);
          return (
            <button
              key={ev.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectEvent(ev);
              }}
              className={cn(
                "flex w-full cursor-pointer items-center gap-1 truncate rounded border px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight transition-opacity hover:opacity-85",
                style.pill
              )}
              style={style.pillStyle}
            >
              {(ev.is_recurring || ev.recurrence_parent_id) && (
                <Repeat className="h-2.5 w-2.5 shrink-0 opacity-75" />
              )}
              <span className="truncate">{ev.title}</span>
            </button>
          );
        })}
        {overflowCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectDate(dateKey);
            }}
            className="cursor-pointer px-1 text-[10px] font-semibold text-primary hover:underline"
          >
            +{overflowCount} More
          </button>
        )}
      </div>
    </div>
  );
});

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function toTimeInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "09:00";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * Returns exact 4, 5, or 6 weeks (28, 35, or 42 days) needed for the month.
 */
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

interface CalendarWorkspaceProps {
  profile: UserProfile;
  churches: SatelliteChurchWithZones[];
  initialYear: number;
  initialMonth: number;
  initialEvents: CalendarEvent[];
  initialColorConfig: CalendarColorConfig;
  initialPrograms: CalendarProgram[];
}

export function CalendarWorkspace({
  profile,
  churches,
  initialYear,
  initialMonth,
  initialEvents,
  initialColorConfig,
  initialPrograms,
}: CalendarWorkspaceProps) {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const deepLinkEventId = searchParams.get("eventId");
  const handledDeepLinkRef = React.useRef<string | null>(null);
  const [viewYear, setViewYear] = React.useState(initialYear);
  const [viewMonth, setViewMonth] = React.useState(initialMonth);

  const [colorConfig, setColorConfig] =
    React.useState<CalendarColorConfig>(initialColorConfig);
  const [programs, setPrograms] =
    React.useState<CalendarProgram[]>(initialPrograms);

  // Legend Filtering State
  const [activeTypeFilter, setActiveTypeFilter] =
    React.useState<CalendarEventType | null>(null);
  const [activeLevelFilter, setActiveLevelFilter] =
    React.useState<Level | null>(null);
  const [activeBagongSilangFilter, setActiveBagongSilangFilter] =
    React.useState(false);
  const [filterSortState, setFilterSortState] =
    React.useState<CalendarFilterSortState>(DEFAULT_CALENDAR_FILTER_SORT);

  // Modals & Drawers
  const [selectedDateKey, setSelectedDateKey] = React.useState<string | null>(
    null
  );
  const [viewingEvent, setViewingEvent] = React.useState<CalendarEvent | null>(
    null
  );
  const [deletingEvent, setDeletingEvent] =
    React.useState<CalendarEvent | null>(null);
  const [duplicatingEvent, setDuplicatingEvent] =
    React.useState<CalendarEvent | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [fRecurrenceRule, setFRecurrenceRule] = React.useState<RecurrenceRule>(
    () => getDefaultRecurrenceRule("")
  );
  const [fConflicts, setFConflicts] = React.useState<CalendarConflictWarning[]>(
    []
  );
  const [pendingRecurringInput, setPendingRecurringInput] =
    React.useState<CalendarEventInput | null>(null);
  const [recurringEditOpen, setRecurringEditOpen] = React.useState(false);
  const [recurringDeleteOpen, setRecurringDeleteOpen] = React.useState(false);
  const [fPushEnabled, setFPushEnabled] = React.useState(false);
  const [fReminders, setFReminders] = React.useState<
    CalendarEventReminderInput[]
  >([]);

  const authorizedLevels = React.useMemo<Level[]>(() => {
    if (
      canCreateCalendarEvent(profile) ||
      profile.role === "admin" ||
      profile.role === "pastor"
    ) {
      return [...LEVELS];
    }
    const mapped = assignedMinistryToLevels(
      profile.assigned_ministry ?? profile.assigned_level
    );
    return mapped.length > 0 ? mapped : [...LEVELS];
  }, [profile]);

  // Customize Colors Modal
  const [isColorsOpen, setIsColorsOpen] = React.useState(false);
  const [isPrintStudioOpen, setIsPrintStudioOpen] = React.useState(false);
  const [draftColors, setDraftColors] =
    React.useState<CalendarColorConfig>(initialColorConfig);
  const [selectedColorTarget, setSelectedColorTarget] = React.useState<Level>(
    authorizedLevels[0] ?? LEVELS[0]
  );
  const [isSavingColors, setIsSavingColors] = React.useState(false);

  // Add / Edit Form Modal State
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [formStep, setFormStep] = React.useState<1 | 2>(1);
  const [editingEvent, setEditingEvent] = React.useState<CalendarEvent | null>(
    null
  );
  const [fTitle, setFTitle] = React.useState("");
  const [fVenue, setFVenue] = React.useState("");
  const [fDescription, setFDescription] = React.useState("");
  const [fDate, setFDate] = React.useState("");
  const [fIsAllDay, setFIsAllDay] = React.useState(true);
  const [fStartTime, setFStartTime] = React.useState("");
  const [fEndTime, setFEndTime] = React.useState("");
  const allowedScopes = React.useMemo(
    () => getAllowedCalendarScopes(profile),
    [profile]
  );
  const allowedEventTypes = React.useMemo<CalendarEventType[]>(() => {
    const list: CalendarEventType[] = [];
    if (allowedScopes.includes("Satellite Church")) list.push("Church Program");
    if (allowedScopes.includes("Church Level")) list.push("Level Program");
    if (allowedScopes.length > 0) list.push("Special Event");
    return list;
  }, [allowedScopes]);

  const [fType, setFType] = React.useState<CalendarEventType>(
    allowedEventTypes[0] ?? "Church Program"
  );
  const [fProgramId, setFProgramId] = React.useState<string>("");
  const [fProgramName, setFProgramName] = React.useState<string>("");
  const [fScope, setFScope] = React.useState<CalendarScope>(
    allowedScopes[0] ?? "Church-wide"
  );
  const [fChurchIds, setFChurchIds] = React.useState<string[]>(
    churches[0]?.id ? [churches[0].id] : []
  );
  const [fCrossZone, setFCrossZone] = React.useState<string>(
    profile.assigned_cross_zone || churches[0]?.cross_zones[0]?.name || ""
  );
  const [fLevels, setFLevels] = React.useState<string[]>(
    authorizedLevels.length > 0 ? [authorizedLevels[0]] : [LEVELS[0]]
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Program Management State (Inline Add / Rename / Archive)
  const [isAddingProgram, setIsAddingProgram] = React.useState(false);
  const [isManagingPrograms, setIsManagingPrograms] = React.useState(false);
  const [newProgramName, setNewProgramName] = React.useState("");
  const [editingProgramId, setEditingProgramId] = React.useState<string | null>(
    null
  );
  const [editingProgramName, setEditingProgramName] = React.useState("");
  const [isSavingProgram, setIsSavingProgram] = React.useState(false);

  const canCreate = canCreateCalendarEvent(profile);
  const canCustomizeColors = canCustomizeCalendarColors(profile);
  const isFullColorAdmin = canCustomizeColors;
  const allZones = React.useMemo(
    () => churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
    [churches]
  );

  const calendarScopeKey = `${profile.id}:${profile.role}`;
  const queryKey = queryKeys.calendar.month(
    viewYear,
    viewMonth,
    calendarScopeKey
  );
  const isInitialMonth = viewYear === initialYear && viewMonth === initialMonth;

  const { data: events = [], isFetching } = useQuery<CalendarEvent[]>({
    queryKey,
    queryFn: async () => {
      const res = await fetchCalendarEventsAction(viewYear, viewMonth);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load calendar events.");
      }
      return res.data;
    },
    initialData: isInitialMonth ? initialEvents : undefined,
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const syncCalendarMetadata = React.useCallback(async () => {
    const [progRes, colorRes] = await Promise.all([
      fetchCalendarProgramsAction(isManagingPrograms),
      fetchCalendarColorsAction(),
    ]);
    if (progRes.success && progRes.data) {
      setPrograms(progRes.data);
    }
    if (colorRes.success && colorRes.data) {
      setColorConfig(colorRes.data);
    }
  }, [isManagingPrograms]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "calendar-workspace-realtime",
    tables: [
      "calendar_events",
      "calendar_event_churches",
      "calendar_event_levels",
      "calendar_programs",
      "app_settings",
    ],
    invalidateQueryKeys: [queryKeys.calendar.all],
    onSync: syncCalendarMetadata,
    statusMessage: "Calendar Updated",
  });

  // Open event details when navigated via push notification (?eventId=...)
  React.useEffect(() => {
    if (!deepLinkEventId || handledDeepLinkRef.current === deepLinkEventId) {
      return;
    }
    const target = events.find(
      (ev) => ev.id === deepLinkEventId || ev.series_id === deepLinkEventId
    );
    if (!target) return;
    handledDeepLinkRef.current = deepLinkEventId;
    void Promise.resolve().then(() => setViewingEvent(target));
  }, [deepLinkEventId, events]);

  // Quietly prefetch adjacent prev/next months on normal connections
  React.useEffect(() => {
    const conn = (
      navigator as unknown as {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (conn?.saveData || conn?.effectiveType === "2g") return;

    const prevYear = viewMonth === 1 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 1 ? 12 : viewMonth - 1;
    const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;

    const timer = setTimeout(() => {
      void queryClient.prefetchQuery({
        queryKey: queryKeys.calendar.month(prevYear, prevMonth, calendarScopeKey),
        queryFn: async () => {
          const res = await fetchCalendarEventsAction(prevYear, prevMonth);
          return res.success && res.data ? res.data : [];
        },
        staleTime: 3 * 60 * 1000,
      });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.calendar.month(nextYear, nextMonth, calendarScopeKey),
        queryFn: async () => {
          const res = await fetchCalendarEventsAction(nextYear, nextMonth);
          return res.success && res.data ? res.data : [];
        },
        staleTime: 3 * 60 * 1000,
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [viewYear, viewMonth, calendarScopeKey, queryClient]);

  const filteredEvents = React.useMemo(() => {
    return events.filter((ev) => {
      if (
        activeTypeFilter &&
        normalizeCalendarEventType(ev.event_type) !== activeTypeFilter
      ) {
        return false;
      }
      if (activeBagongSilangFilter && !isBagongSilangChurchEvent(ev)) {
        return false;
      }
      if (activeLevelFilter) {
        const assignedLevels = getEventAssignedLevels(ev);
        if (!assignedLevels.includes(activeLevelFilter)) return false;
      }
      if (!matchesCalendarFilterSort(ev, filterSortState)) {
        return false;
      }
      return true;
    });
  }, [
    events,
    activeTypeFilter,
    activeBagongSilangFilter,
    activeLevelFilter,
    filterSortState,
  ]);

  const eventsByDate = React.useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of filteredEvents) {
      const key = toDateKey(new Date(ev.start_at));
      const list = map.get(key) ?? [];
      list.push(ev);
      map.set(key, list);
    }
    if (filterSortState.sort !== "time_asc") {
      for (const [key, list] of map.entries()) {
        map.set(key, sortCalendarDayEvents(list, filterSortState.sort));
      }
    }
    return map;
  }, [filteredEvents, filterSortState.sort]);

  const gridDays = React.useMemo(
    () => getMonthGridDays(viewYear, viewMonth),
    [viewYear, viewMonth]
  );
  const weekCount = gridDays.length / 7;

  const todayKey = toDateKey(new Date());
  const monthLabel = new Date(viewYear, viewMonth - 1, 1).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" }
  );

  function goToPrevMonth() {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goToNextMonth() {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToToday() {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth() + 1);
  }

  function getProgramsForType(type: CalendarEventType, includeArchived = false) {
    return programs.filter(
      (p) => p.event_type === type && (includeArchived || p.is_active)
    );
  }

  function resolveDefaultScopeForType(type: CalendarEventType): CalendarScope {
    if (type === "Church Program") return "Satellite Church";
    if (type === "Level Program") return "Church Level";
    return allowedScopes[0] ?? "Church-wide";
  }

  function applyDefaultTimeForProgram(programName: string) {
    if (editingEvent) return;
    const isSundayService =
      programName.trim().toLowerCase() === "sunday service";
    if (isSundayService) {
      setFIsAllDay(false);
      setFStartTime("08:00");
      setFEndTime("10:00");
    } else if (
      fIsAllDay ||
      (fStartTime === "08:00" && fEndTime === "10:00")
    ) {
      setFIsAllDay(true);
      setFStartTime("");
      setFEndTime("");
    }
  }

  function handleSelectEventType(nextType: CalendarEventType) {
    setFType(nextType);
    setFScope(resolveDefaultScopeForType(nextType));
    setIsAddingProgram(false);
    setIsManagingPrograms(false);
    const available = getProgramsForType(nextType);
    const first = available[0];
    if (first) {
      if (!editingEvent && (!fTitle.trim() || fTitle === fProgramName)) {
        setFTitle(first.name);
      }
      setFProgramId(first.id);
      setFProgramName(first.name);
      applyDefaultTimeForProgram(first.name);
    } else {
      setFProgramId("");
      setFProgramName("");
      applyDefaultTimeForProgram("");
    }
  }

  function handleSelectProgram(prog: CalendarProgram) {
    if (!editingEvent && (!fTitle.trim() || fTitle === fProgramName)) {
      setFTitle(prog.name);
    }
    setFProgramId(prog.id);
    setFProgramName(prog.name);
    applyDefaultTimeForProgram(prog.name);
  }

  async function refreshProgramsList(includeArchived = isManagingPrograms) {
    const res = await fetchCalendarProgramsAction(includeArchived);
    if (res.success && res.data) {
      setPrograms(res.data);
    }
  }

  async function handleAddProgram() {
    if (!newProgramName.trim()) {
      toast.error("Program name is required.");
      return;
    }
    setIsSavingProgram(true);
    const res = await createCalendarProgramAction({
      eventType: fType,
      name: newProgramName.trim(),
    });
    setIsSavingProgram(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to add program.");
      return;
    }
    setPrograms((prev) => [...prev, res.data!]);
    handleSelectProgram(res.data);
    setNewProgramName("");
    setIsAddingProgram(false);
    toast.success(`Added "${res.data.name}" under ${fType}.`);
  }

  async function handleRenameProgram(id: string) {
    if (!editingProgramName.trim()) {
      toast.error("Program name cannot be empty.");
      return;
    }
    setIsSavingProgram(true);
    const res = await updateCalendarProgramAction(id, {
      name: editingProgramName.trim(),
    });
    setIsSavingProgram(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to rename program.");
      return;
    }
    setPrograms((prev) => prev.map((p) => (p.id === id ? res.data! : p)));
    if (fProgramId === id) {
      setFProgramName(res.data.name);
    }
    setEditingProgramId(null);
    toast.success("Program renamed.");
  }

  async function handleToggleArchiveProgram(prog: CalendarProgram) {
    setIsSavingProgram(true);
    const res = await updateCalendarProgramAction(prog.id, {
      isActive: !prog.is_active,
    });
    setIsSavingProgram(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to update program.");
      return;
    }
    setPrograms((prev) => prev.map((p) => (p.id === prog.id ? res.data! : p)));
    toast.success(
      res.data.is_active
        ? `Restored "${prog.name}".`
        : `Archived "${prog.name}".`
    );
  }

  function openAddModal(dateStr?: string) {
    const defaultDate = dateStr || selectedDateKey || todayKey;
    const initialType = allowedEventTypes[0] ?? "Church Program";
    const initialProg = getProgramsForType(initialType)[0];
    setEditingEvent(null);
    setFVenue("");
    setFDescription("");
    const isSundayService =
      (initialProg?.name ?? "").trim().toLowerCase() === "sunday service";
    setFDate(defaultDate);
    setFIsAllDay(!isSundayService);
    setFStartTime(isSundayService ? "08:00" : "");
    setFEndTime(isSundayService ? "10:00" : "");
    setFRecurrenceRule(getDefaultRecurrenceRule(defaultDate));
    setFConflicts([]);
    setFPushEnabled(false);
    setFReminders([
      { notifyScope: "all", timingType: "1h_before", isEnabled: true },
    ]);
    setFType(initialType);
    setFProgramId(initialProg?.id ?? "");
    setFProgramName(initialProg?.name ?? "");
    setFTitle(initialProg?.name ?? "");
    setFScope(resolveDefaultScopeForType(initialType));
    setFChurchIds(churches[0]?.id ? [churches[0].id] : []);
    setFCrossZone(profile.assigned_cross_zone || allZones[0] || "");
    setFLevels(
      authorizedLevels.length > 0 ? [authorizedLevels[0]] : [LEVELS[0]]
    );
    setIsAddingProgram(false);
    setIsManagingPrograms(false);
    setFormStep(1);
    setIsFormOpen(true);
  }

  function handleGoToStep2() {
    if (!fProgramName && getProgramsForType(fType).length > 0) {
      toast.error("Please select a Program before continuing.");
      return;
    }
    if (fScope === "Satellite Church" && fChurchIds.length === 0) {
      toast.error("Please select at least one Satellite Church.");
      return;
    }
    if (fScope === "Cross Zone" && !fCrossZone) {
      toast.error("Please select a Cross Zone.");
      return;
    }
    if (fScope === "Church Level" && fLevels.length === 0) {
      toast.error("Please select at least one Church Level.");
      return;
    }
    if (
      fRecurrenceRule.frequency !== "none" &&
      fRecurrenceRule.endType === "until" &&
      fRecurrenceRule.untilDate &&
      fRecurrenceRule.untilDate < fDate
    ) {
      toast.error("Recurrence end date must be on or after the event start date.");
      return;
    }
    if (!editingEvent && !fTitle.trim() && fProgramName) {
      setFTitle(fProgramName);
    }
    setFormStep(2);
  }

  function openEditModal(ev: CalendarEvent) {
    setViewingEvent(null);
    setEditingEvent(ev);
    const normalizedType = normalizeCalendarEventType(ev.event_type);
    setFTitle(ev.title);
    setFVenue(ev.venue ?? "");
    setFDescription(ev.description ?? "");
    const evDateKey = toManilaDateKey(ev.start_at) || toDateKey(new Date(ev.start_at));
    setFDate(evDateKey);
    const parsedRule = parseRecurrenceRule(ev.recurrence_rule, evDateKey);
    setFRecurrenceRule(parsedRule ?? getDefaultRecurrenceRule(evDateKey));
    setFConflicts([]);
    const existingReminders = (ev.reminders ?? []).map((r) => ({
      notifyScope: r.notify_scope,
      timingType: r.timing_type,
      customRemindAt: r.custom_remind_at,
      isEnabled: r.is_enabled,
    }));
    setFPushEnabled(existingReminders.length > 0);
    setFReminders(
      existingReminders.length > 0
        ? existingReminders
        : [{ notifyScope: "all", timingType: "1h_before", isEnabled: true }]
    );
    const allDay = Boolean(ev.is_all_day);
    setFIsAllDay(allDay);
    setFStartTime(allDay ? "" : toTimeInputValue(ev.start_at));
    setFEndTime(allDay ? "" : toTimeInputValue(ev.end_at));
    setFType(normalizedType);
    setFProgramId(ev.program_id ?? "");
    setFProgramName(ev.program_name ?? "");
    setFScope(ev.scope);
    if (ev.church_ids && ev.church_ids.length > 0) {
      setFChurchIds(ev.church_ids);
    } else if (ev.satellite_church_id) {
      setFChurchIds([ev.satellite_church_id]);
    } else {
      setFChurchIds(churches[0]?.id ? [churches[0].id] : []);
    }
    if (ev.cross_zone_name) setFCrossZone(ev.cross_zone_name);
    const assignedLevels = getEventAssignedLevels(ev);
    if (assignedLevels.length > 0) {
      setFLevels(assignedLevels);
    } else {
      setFLevels(
        authorizedLevels.length > 0 ? [authorizedLevels[0]] : [LEVELS[0]]
      );
    }
    setIsAddingProgram(false);
    setIsManagingPrograms(false);
    setFormStep(1);
    setIsFormOpen(true);
  }

  function checkCanManage(ev: CalendarEvent): boolean {
    const ownerVal =
      ev.scope === "Cross Zone"
        ? ev.cross_zone_name ?? ev.owner_id
        : ev.scope === "Church Level"
          ? getEventAssignedLevels(ev)[0] ?? ev.owner_id
          : ev.owner_id;
    return canManageCalendarEvent(profile, ev.scope, ownerVal);
  }

  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (formStep !== 2) {
      handleGoToStep2();
      return;
    }
    if (!fTitle.trim()) {
      toast.error("Event title is required.");
      return;
    }
    const trimmedStart = fStartTime.trim();
    const trimmedEnd = fEndTime.trim();
    const isUntimed = fIsAllDay || (!trimmedStart && !trimmedEnd);
    if (!isUntimed && (!trimmedStart || !trimmedEnd)) {
      toast.error(
        "Please provide both Start Time and End Time, or enable Time not specified."
      );
      return;
    }
    if (!isUntimed && trimmedEnd <= trimmedStart) {
      toast.error("End time must be after start time.");
      return;
    }
    if (fScope === "Satellite Church" && fChurchIds.length === 0) {
      toast.error("Please select at least one Satellite Church.");
      return;
    }
    if (fScope === "Church Level" && fLevels.length === 0) {
      toast.error("Please select at least one Church Level.");
      return;
    }
    if (
      fRecurrenceRule.frequency !== "none" &&
      fRecurrenceRule.endType === "until" &&
      fRecurrenceRule.untilDate &&
      fRecurrenceRule.untilDate < fDate
    ) {
      toast.error("Recurrence end date must be on or after the event start date.");
      return;
    }

    const startIso = isUntimed
      ? new Date(`${fDate}T00:00:00`).toISOString()
      : new Date(`${fDate}T${trimmedStart}:00`).toISOString();
    const endIso = isUntimed
      ? new Date(`${fDate}T23:59:59`).toISOString()
      : new Date(`${fDate}T${trimmedEnd}:00`).toISOString();

    const selectedChurches = churches.filter((c) => fChurchIds.includes(c.id));
    const selectedChurchNames = selectedChurches.map((c) => c.name);
    const input: CalendarEventInput = {
      title: fTitle.trim(),
      description: fDescription.trim() || null,
      venue: fVenue.trim() || null,
      date: fDate,
      startTime: isUntimed ? null : trimmedStart,
      endTime: isUntimed ? null : trimmedEnd,
      startAtIso: startIso,
      endAtIso: endIso,
      isAllDay: isUntimed,
      eventType: fType,
      programId: fProgramId || null,
      programName: fProgramName || null,
      scope: fScope,
      ownerId:
        fScope === "Church-wide"
          ? "All Churches"
          : fScope === "Satellite Church"
            ? selectedChurchNames.join(", ") || fChurchIds[0]
            : fScope === "Cross Zone"
              ? fCrossZone
              : fLevels.join(", "),
      satelliteChurchId:
        fScope === "Satellite Church" ? fChurchIds[0] ?? null : null,
      satelliteChurchIds: fScope === "Satellite Church" ? fChurchIds : [],
      crossZoneName: fScope === "Cross Zone" ? fCrossZone : null,
      ministryLevel: fScope === "Church Level" ? fLevels[0] ?? null : null,
      ministryLevels: fScope === "Church Level" ? fLevels : [],
      recurrenceRule: serializeRecurrenceRule(fRecurrenceRule),
      reminders: canCreate ? (fPushEnabled ? fReminders : []) : undefined,
    };

    if (
      editingEvent &&
      (editingEvent.is_recurring || Boolean(editingEvent.series_id))
    ) {
      setPendingRecurringInput(input);
      setIsFormOpen(false);
      setRecurringEditOpen(true);
      return;
    }

    const prevEvents = queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];

    setIsSubmitting(true);
    setIsFormOpen(false);

    if (editingEvent) {
      const optimistic: CalendarEvent = {
        ...editingEvent,
        title: input.title,
        description: input.description ?? null,
        venue: input.venue ?? null,
        start_at: startIso,
        end_at: endIso,
        is_all_day: isUntimed,
        event_type: input.eventType,
        program_id: input.programId ?? null,
        program_name: input.programName ?? null,
        scope: input.scope,
        owner_type: calendarScopeToOwnerType(input.scope),
        owner_id: input.ownerId ?? null,
        satellite_church_id: input.satelliteChurchId ?? null,
        church_ids: input.satelliteChurchIds ?? [],
        church_names:
          fScope === "Satellite Church" ? selectedChurchNames : [],
        cross_zone_name: input.crossZoneName ?? null,
        ministry_level: input.ministryLevel ?? null,
        ministry_levels: input.ministryLevels ?? [],
        updated_at: new Date().toISOString(),
      };
      queryClient.setQueryData<CalendarEvent[]>(
        queryKey,
        prevEvents.map((item) =>
          item.id === editingEvent.id ? optimistic : item
        )
      );

      const res = await updateCalendarEventAction(editingEvent.id, input);
      setIsSubmitting(false);
      if (!res.success || !res.data) {
        queryClient.setQueryData<CalendarEvent[]>(queryKey, prevEvents);
        toast.error(res.error ?? "Failed to update event.");
        setIsFormOpen(true);
        return;
      }
      queryClient.setQueryData<CalendarEvent[]>(
        queryKey,
        (curr = prevEvents) =>
          curr.map((item) => (item.id === editingEvent.id ? res.data! : item))
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all });
      if (fPushEnabled) {
        const pushRes = await dispatchDueCalendarRemindersAction();
        if (!pushRes.success && pushRes.error) {
          toast.error(`Reminder dispatch failed: ${pushRes.error}`);
        } else if ((pushRes.deliveriesSent ?? 0) > 0) {
          toast.success(
            `Push notification sent (${pushRes.deliveriesSent} device(s)).`
          );
        }
      }
      toast.success("Calendar event updated.");
    } else {
      const tempId = `temp-${Date.now()}`;
      const optimistic: CalendarEvent = {
        id: tempId,
        title: input.title,
        description: input.description ?? null,
        venue: input.venue ?? null,
        start_at: startIso,
        end_at: endIso,
        is_all_day: isUntimed,
        event_type: input.eventType,
        program_id: input.programId ?? null,
        program_name: input.programName ?? null,
        scope: input.scope,
        owner_type: calendarScopeToOwnerType(input.scope),
        owner_id: input.ownerId ?? null,
        satellite_church_id: input.satelliteChurchId ?? null,
        church_ids: input.satelliteChurchIds ?? [],
        church_names:
          fScope === "Satellite Church" ? selectedChurchNames : [],
        cross_zone_name: input.crossZoneName ?? null,
        ministry_level: input.ministryLevel ?? null,
        ministry_levels: input.ministryLevels ?? [],
        created_by: profile.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      queryClient.setQueryData<CalendarEvent[]>(queryKey, [
        ...prevEvents,
        optimistic,
      ]);

      const res = await createCalendarEventAction(input);
      setIsSubmitting(false);
      if (!res.success || !res.data) {
        queryClient.setQueryData<CalendarEvent[]>(queryKey, prevEvents);
        toast.error(res.error ?? "Failed to create event.");
        setIsFormOpen(true);
        return;
      }
      queryClient.setQueryData<CalendarEvent[]>(queryKey, [
        ...prevEvents,
        res.data,
      ]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all });
      if (fPushEnabled) {
        const pushRes = await dispatchDueCalendarRemindersAction();
        if (!pushRes.success && pushRes.error) {
          toast.error(`Reminder dispatch failed: ${pushRes.error}`);
        } else if ((pushRes.deliveriesSent ?? 0) > 0) {
          toast.success(
            `Push notification sent (${pushRes.deliveriesSent} device(s)).`
          );
        }
      }
      toast.success("Calendar event added.");
    }
  }

  async function handleConfirmDelete() {
    if (!deletingEvent || isDeleting) return;
    if (deletingEvent.is_recurring || deletingEvent.series_id) {
      setRecurringDeleteOpen(true);
      return;
    }
    const targetId = deletingEvent.id;
    const prevEvents = queryClient.getQueryData<CalendarEvent[]>(queryKey) ?? [];
    setIsDeleting(true);

    try {
      const res = await deleteCalendarEventAction(targetId);
      if (!res.success) {
        toast.error(res.error ?? "Failed to delete event.");
        return;
      }
      queryClient.setQueryData<CalendarEvent[]>(
        queryKey,
        prevEvents.filter((item) => item.id !== targetId)
      );
      setDeletingEvent(null);
      setViewingEvent(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all });
      toast.success("Calendar event deleted.");
    } catch {
      toast.error("Failed to delete event.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleRecurringEditChoice(scopeMode: RecurringEditScope) {
    if (!editingEvent || !pendingRecurringInput) return;
    const seriesId = editingEvent.series_id ?? editingEvent.id;
    const occDate =
      editingEvent.occurrence_date ?? toManilaDateKey(editingEvent.start_at);

    setIsSubmitting(true);
    const res = await editRecurringCalendarEventAction(
      seriesId,
      occDate,
      scopeMode,
      pendingRecurringInput
    );
    setIsSubmitting(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update recurring event.");
      return;
    }
    setRecurringEditOpen(false);
    setPendingRecurringInput(null);
    setEditingEvent(null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all });
    toast.success("Recurring event updated.");
  }

  async function handleRecurringDeleteChoice(scopeMode: RecurringEditScope) {
    if (!deletingEvent) return;
    const seriesId = deletingEvent.series_id ?? deletingEvent.id;
    const occDate =
      deletingEvent.occurrence_date ?? toManilaDateKey(deletingEvent.start_at);

    setIsDeleting(true);
    const res = await deleteRecurringCalendarEventAction(
      seriesId,
      occDate,
      scopeMode
    );
    setIsDeleting(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to delete recurring event.");
      return;
    }
    setRecurringDeleteOpen(false);
    setDeletingEvent(null);
    setViewingEvent(null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.calendar.all });
    toast.success("Recurring event deleted.");
  }

  async function handleCheckFormConflicts() {
    if (!fDate) return;
    const dates =
      fRecurrenceRule.frequency === "none"
        ? [fDate]
        : generateOccurrenceDateKeys(
            fDate,
            fRecurrenceRule,
            addDaysToDateKey(fDate, 90),
            12
          );
    const res = await checkCalendarConflictsAction({
      dates,
      title: fTitle || fProgramName || "Event",
      venue: fVenue || null,
      startTime: fIsAllDay ? null : fStartTime || null,
      endTime: fIsAllDay ? null : fEndTime || null,
      isAllDay: fIsAllDay,
      churchIds: fScope === "Satellite Church" ? fChurchIds : [],
      excludeSeriesId: editingEvent
        ? editingEvent.series_id ?? editingEvent.id
        : null,
    });
    if (res.success && res.data) {
      setFConflicts(res.data);
      if (res.data.length === 0) {
        toast.success("No scheduling conflicts detected.");
      }
    }
  }

  function openColorsModal() {
    setDraftColors(colorConfig);
    setSelectedColorTarget(authorizedLevels[0] ?? LEVELS[0]);
    setIsColorsOpen(true);
  }

  function getSelectedDraftColor(): CalendarColorValue {
    return draftColors.churchLevels[selectedColorTarget]?.color ?? "blue";
  }

  function setSelectedDraftColor(colorVal: CalendarColorValue) {
    setDraftColors((prev) => ({
      ...prev,
      churchLevels: {
        ...prev.churchLevels,
        [selectedColorTarget]: {
          ...prev.churchLevels[selectedColorTarget],
          color: colorVal,
        },
      },
    }));
  }

  function getChurchScopeLabels(ev: CalendarEvent): {
    scopeBadge: string;
    sectionTitle: string;
    assignedNames: string[];
  } {
    if (ev.scope !== "Satellite Church") {
      return { scopeBadge: ev.scope, sectionTitle: ev.scope, assignedNames: [] };
    }
    const names =
      ev.church_names && ev.church_names.length > 0
        ? ev.church_names
        : ev.owner_id
          ? [ev.owner_id]
          : [];
    const matched = churches.filter(
      (c) =>
        ev.church_ids?.includes(c.id) ||
        ev.satellite_church_id === c.id ||
        names.includes(c.name)
    );
    const count = Math.max(names.length, matched.length);
    if (count > 1) {
      return {
        scopeBadge: "Satellite Churches",
        sectionTitle: "Assigned Churches",
        assignedNames: names,
      };
    }
    const isMain = matched.some((c) => Boolean(c.is_main));
    return {
      scopeBadge: isMain ? "Main Church" : "Satellite Church",
      sectionTitle: isMain ? "Assigned Church" : "Assigned Satellite Church",
      assignedNames: names,
    };
  }

  function getSelectedDraftLabel(): string {
    return (
      draftColors.churchLevels[selectedColorTarget]?.label ??
      selectedColorTarget
    );
  }

  function setSelectedDraftLabel(label: string) {
    setDraftColors((prev) => ({
      ...prev,
      churchLevels: {
        ...prev.churchLevels,
        [selectedColorTarget]: {
          ...prev.churchLevels[selectedColorTarget],
          label,
        },
      },
    }));
  }

  async function handleSaveColors() {
    setIsSavingColors(true);
    const res = await saveCalendarColorsAction(draftColors);
    setIsSavingColors(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to save calendar colors.");
      return;
    }
    setColorConfig(res.data);
    setIsColorsOpen(false);
    toast.success("Calendar colors updated.");
  }

  async function handleResetColors() {
    setIsSavingColors(true);
    const res = await saveCalendarColorsAction(DEFAULT_CALENDAR_COLORS);
    setIsSavingColors(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to reset colors.");
      return;
    }
    setDraftColors(res.data);
    setColorConfig(res.data);
    toast.success("Calendar colors reset to defaults.");
  }

  const hasActiveFilter = Boolean(
    activeTypeFilter ||
      activeLevelFilter ||
      activeBagongSilangFilter ||
      countActiveCalendarFilters(filterSortState) > 0
  );
  const selectedDateEvents = selectedDateKey
    ? (eventsByDate.get(selectedDateKey) ?? [])
    : [];
  const hasDayWithMoreThanTwo = React.useMemo(
    () =>
      gridDays.some(
        (dateObj) => (eventsByDate.get(toDateKey(dateObj))?.length ?? 0) > 2
      ),
    [gridDays, eventsByDate]
  );

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-7xl flex-col gap-2.5 overflow-x-hidden",
        hasDayWithMoreThanTwo
          ? "md:min-h-[calc(100dvh-5.5rem)]"
          : "md:h-[calc(100dvh-5.5rem)] md:overflow-hidden"
      )}
    >
      {/* Compact Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CalendarDays className="h-4 w-4" />
          </div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {monthLabel}
          </h1>
          {recentUpdateLabel && (
            <Badge
              variant="secondary"
              className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
            >
              {recentUpdateLabel}
            </Badge>
          )}
          {isFetching && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={goToPrevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-xs font-medium"
              onClick={goToToday}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={goToNextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <CalendarFilterSort
            value={filterSortState}
            onChange={setFilterSortState}
            churches={churches}
            programs={programs}
            colorConfig={colorConfig}
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => setIsPrintStudioOpen(true)}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Print Calendar
          </Button>

          {canCreate && (
            <Button
              type="button"
              size="sm"
              className="h-8"
              onClick={() => openAddModal()}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Event
            </Button>
          )}
        </div>
      </div>

      {/* Interactive Legend Filter Bar + Customize Colors */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveBagongSilangFilter((prev) => !prev)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all cursor-pointer",
              activeBagongSilangFilter
                ? "border-red-500 bg-red-500/15 text-red-600 ring-1 ring-red-500/40 dark:text-red-300"
                : "border-border bg-card text-foreground hover:bg-muted/60"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                CALENDAR_COLOR_PALETTE.red.dot
              )}
            />
            <span>GGM Bagong Silang</span>
            <MainChurchBadge />
          </button>

          <span className="mx-0.5 hidden h-3.5 w-px bg-border sm:inline-block" />

          {LEVELS.map((lvl) => {
            const levelConfig = colorConfig.churchLevels[lvl];
            const style = getCalendarColorStyle(levelConfig?.color ?? "blue");
            const displayLabel = getLevelDisplayLabel(lvl, colorConfig);
            const active = activeLevelFilter === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() =>
                  setActiveLevelFilter((prev) => (prev === lvl ? null : lvl))
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all cursor-pointer",
                  active
                    ? "border-primary bg-primary/15 text-primary ring-1 ring-primary/40"
                    : "border-border bg-card/60 text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                <span
                  className={cn("h-2 w-2 rounded-full", style.dot)}
                  style={style.dotStyle}
                />
                <span>{displayLabel}</span>
              </button>
            );
          })}

          {hasActiveFilter && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px] text-primary"
              onClick={() => {
                setActiveTypeFilter(null);
                setActiveLevelFilter(null);
                setActiveBagongSilangFilter(false);
                setFilterSortState(DEFAULT_CALENDAR_FILTER_SORT);
              }}
            >
              <RotateCcw className="mr-1 h-3 w-3" />
              Reset Filters
            </Button>
          )}
        </div>

        {canCustomizeColors && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-[11px]"
            onClick={openColorsModal}
          >
            <Palette className="mr-1.5 h-3 w-3" />
            Customize Colors
          </Button>
        )}
      </div>

      {hasActiveFilter && filteredEvents.length === 0 && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-card/70 px-3.5 py-2 text-xs text-muted-foreground">
          <span>No calendar events match the active filters for {monthLabel}.</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs text-primary"
            onClick={() => {
              setActiveTypeFilter(null);
              setActiveLevelFilter(null);
              setActiveBagongSilangFilter(false);
              setFilterSortState(DEFAULT_CALENDAR_FILTER_SORT);
            }}
          >
            Clear All
          </Button>
        </div>
      )}

      {/* Viewport-Fitted Monthly Calendar Grid */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {/* Weekday Headers */}
        <div className="grid shrink-0 grid-cols-7 border-b border-border bg-muted/40">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-1.5 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Dynamic 4, 5, or 6 Week Rows */}
        <div
          className="grid min-h-0 flex-1 grid-cols-7 divide-x divide-y divide-border"
          style={{
            gridTemplateRows: hasDayWithMoreThanTwo
              ? `repeat(${weekCount}, minmax(104px, auto))`
              : `repeat(${weekCount}, minmax(0, 1fr))`,
          }}
        >
          {gridDays.map((dateObj) => {
            const key = toDateKey(dateObj);
            const inCurrentMonth = dateObj.getMonth() + 1 === viewMonth;
            const isToday = key === todayKey;
            const dayEvents = eventsByDate.get(key) ?? [];

            return (
              <CalendarMonthCell
                key={key}
                dateKey={key}
                dayNumber={dateObj.getDate()}
                inCurrentMonth={inCurrentMonth}
                isToday={isToday}
                dayEvents={dayEvents}
                hasDayWithMoreThanTwo={hasDayWithMoreThanTwo}
                weekCount={weekCount}
                colorConfig={colorConfig}
                onSelectDate={setSelectedDateKey}
                onSelectEvent={setViewingEvent}
              />
            );
          })}
        </div>
      </div>

      {/* Day Events Floating Panel (Desktop Dialog / Mobile Bottom Sheet) */}
      {selectedDateKey && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setSelectedDateKey(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Scheduled Events"
            className="relative z-10 flex max-h-[82vh] w-full flex-col rounded-t-2xl border border-border bg-card shadow-2xl sm:max-w-md sm:rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div>
                <h2 className="text-base font-semibold">
                  {new Date(`${selectedDateKey}T00:00:00`).toLocaleDateString(
                    "en-US",
                    {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    }
                  )}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {selectedDateEvents.length} scheduled event(s)
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setSelectedDateKey(null)}
                aria-label="Close day panel"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 py-3.5">
              {selectedDateEvents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                  No events scheduled for this date.
                </div>
              ) : (
                selectedDateEvents.map((ev) => {
                  const style = resolveCalendarEventColor(ev, colorConfig);
                  const assignedLevels = getEventAssignedLevels(ev);
                  const badgeLabel =
                    assignedLevels.length > 1
                      ? `${assignedLevels.length} Levels`
                      : assignedLevels.length === 1
                        ? getLevelDisplayLabel(assignedLevels[0], colorConfig)
                        : ev.event_type;
                  const scopeTarget =
                    ev.scope === "Satellite Church" &&
                    ev.church_names &&
                    ev.church_names.length > 0
                      ? ev.church_names.join(", ")
                      : ev.scope === "Church Level" && assignedLevels.length > 0
                        ? assignedLevels
                            .map((l) => getLevelDisplayLabel(l, colorConfig))
                            .join(", ")
                        : ev.owner_id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setViewingEvent(ev)}
                      className="flex w-full flex-col gap-1.5 rounded-lg border border-border bg-muted/20 p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/40 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                          {(ev.is_recurring || ev.recurrence_parent_id) && (
                            <Repeat className="h-3.5 w-3.5 shrink-0 text-primary" />
                          )}
                          <span>{ev.title}</span>
                        </span>
                        <Badge
                          variant="outline"
                          className={cn("shrink-0 text-[10px]", style.badge)}
                          style={style.badgeStyle}
                        >
                          {badgeLabel}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {ev.is_all_day
                            ? "Time not specified"
                            : `${formatTimeShort(ev.start_at)} – ${formatTimeShort(ev.end_at)}`}
                        </span>
                        <span>&bull;</span>
                        <span>
                          {getChurchScopeLabels(ev).scopeBadge}
                          {scopeTarget ? `: ${scopeTarget}` : ""}
                        </span>
                        {ev.venue && (
                          <>
                            <span>&bull;</span>
                            <span>{ev.venue}</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {canCreate && (
              <div className="border-t border-border px-5 py-3">
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => openAddModal(selectedDateKey)}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add Event
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Event Details Modal */}
      <Dialog
        open={Boolean(viewingEvent)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setViewingEvent(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {viewingEvent && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const evStyle = resolveCalendarEventColor(
                      viewingEvent,
                      colorConfig
                    );
                    return (
                      <Badge
                        variant="outline"
                        className={evStyle.badge}
                        style={evStyle.badgeStyle}
                      >
                        {normalizeCalendarEventType(viewingEvent.event_type)}
                      </Badge>
                    );
                  })()}
                  {viewingEvent.program_name && (
                    <Badge variant="outline">{viewingEvent.program_name}</Badge>
                  )}
                  <Badge variant="secondary">
                    {getChurchScopeLabels(viewingEvent).scopeBadge}
                  </Badge>
                  {(viewingEvent.is_recurring ||
                    viewingEvent.recurrence_parent_id) && (
                    <Badge
                      variant="outline"
                      className="gap-1 border-primary/40 text-primary"
                    >
                      <Repeat className="h-3 w-3" />
                      Recurring
                    </Badge>
                  )}
                </div>
                <DialogTitle className="pt-1 text-lg">
                  {viewingEvent.title}
                </DialogTitle>
                <DialogDescription>
                  {new Date(viewingEvent.start_at).toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span>
                    {viewingEvent.is_all_day
                      ? "Time not specified"
                      : `${formatTimeShort(viewingEvent.start_at)} – ${formatTimeShort(viewingEvent.end_at)}`}
                  </span>
                </div>
                {viewingEvent.venue && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>Venue: {viewingEvent.venue}</span>
                  </div>
                )}
                {viewingEvent.scope === "Satellite Church" &&
                getChurchScopeLabels(viewingEvent).assignedNames.length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {getChurchScopeLabels(viewingEvent).sectionTitle}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {getChurchScopeLabels(viewingEvent).assignedNames.map(
                        (name) => {
                          const isMain = churches.some(
                            (c) => c.name === name && c.is_main
                          );
                          return (
                            <Badge
                              key={name}
                              variant="secondary"
                              className="inline-flex items-center gap-1.5"
                            >
                              <span>{name}</span>
                              {isMain && <MainChurchBadge />}
                            </Badge>
                          );
                        }
                      )}
                    </div>
                  </div>
                ) : viewingEvent.scope === "Church Level" &&
                  getEventAssignedLevels(viewingEvent).length > 0 ? (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      Assigned Church Levels
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {getEventAssignedLevels(viewingEvent).map((lvl) => {
                        const lvlStyle = getCalendarColorStyle(
                          colorConfig.churchLevels[lvl as Level]?.color ??
                            "slate"
                        );
                        return (
                          <Badge
                            key={lvl}
                            variant="outline"
                            className={lvlStyle.badge}
                            style={lvlStyle.badgeStyle}
                          >
                            {getLevelDisplayLabel(lvl, colorConfig)}
                          </Badge>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  viewingEvent.owner_id && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <MapPin className="h-4 w-4 shrink-0" />
                      <span>{viewingEvent.owner_id}</span>
                    </div>
                  )
                )}
                {viewingEvent.recurrence_rule && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Repeat className="h-4 w-4 shrink-0" />
                    <span>
                      {describeRecurrenceRule(
                        parseRecurrenceRule(
                          viewingEvent.recurrence_rule,
                          toManilaDateKey(viewingEvent.start_at)
                        )
                      )}
                    </span>
                  </div>
                )}
                {viewingEvent.description && (
                  <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed">
                    {viewingEvent.description}
                  </p>
                )}
              </div>

              {checkCanManage(viewingEvent) && (
                <DialogFooter className="flex-wrap gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const target = viewingEvent;
                      setViewingEvent(null);
                      setDuplicatingEvent(target);
                    }}
                  >
                    <Copy className="mr-1.5 h-4 w-4" />
                    Duplicate
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      if (
                        viewingEvent.is_recurring ||
                        viewingEvent.series_id
                      ) {
                        setDeletingEvent(viewingEvent);
                        setRecurringDeleteOpen(true);
                      } else {
                        setDeletingEvent(viewingEvent);
                      }
                    }}
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    Delete
                  </Button>
                  <Button
                    type="button"
                    onClick={() => openEditModal(viewingEvent)}
                  >
                    <Pencil className="mr-1.5 h-4 w-4" />
                    Edit Event
                  </Button>
                </DialogFooter>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add / Edit Event Modal (2-Step Wizard with Responsive Date & 12h Time Pickers) */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent
          className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
          onInteractOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (
              target?.closest?.("[data-multi-select-portal='true']") ||
              target?.closest?.("[data-date-picker-portal='true']")
            ) {
              e.preventDefault();
            }
          }}
          onFocusOutside={(e) => {
            const target = e.target as HTMLElement | null;
            if (
              target?.closest?.("[data-multi-select-portal='true']") ||
              target?.closest?.("[data-date-picker-portal='true']")
            ) {
              e.preventDefault();
            }
          }}
        >
          <DialogHeader className="shrink-0 border-b border-border px-5 py-4">
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle>
                {editingEvent ? "Edit Calendar Event" : "Add Calendar Event"}
              </DialogTitle>
              <span className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                Step {formStep} of 2
              </span>
            </div>
            <DialogDescription className="text-xs">
              {formStep === 1
                ? "Step 1: Choose Event Type, Program, and Assignment."
                : "Step 2: Enter Event Title, Schedule, Venue, and Notes."}
            </DialogDescription>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div
                className={cn(
                  "h-1 rounded-full transition-colors",
                  formStep >= 1 ? "bg-primary" : "bg-muted"
                )}
              />
              <div
                className={cn(
                  "h-1 rounded-full transition-colors",
                  formStep === 2 ? "bg-primary" : "bg-muted"
                )}
              />
            </div>
          </DialogHeader>

          <form
            onSubmit={handleSaveEvent}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {formStep === 1 ? (
                <>
                  {/* Step 1: Event Type */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                1. Event Type
              </Label>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {allowedEventTypes.map((t) => {
                  const active = fType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleSelectEventType(t)}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer",
                        active
                          ? "border-primary bg-primary/10 text-primary ring-1 ring-primary/40"
                          : "border-border bg-card hover:bg-muted/50 text-foreground"
                      )}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Program */}
            <div className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Program ({fType})
                </Label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsAddingProgram((v) => !v)}
                    className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    {isAddingProgram ? "Cancel" : "+ Add Program"}
                  </button>
                  {isFullColorAdmin && (
                    <>
                      <span className="text-border">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isManagingPrograms;
                          setIsManagingPrograms(next);
                          void refreshProgramsList(next);
                        }}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                      >
                        {isManagingPrograms ? "Done" : "Manage"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {isAddingProgram && (
                <div className="flex items-center gap-2">
                  <Input
                    value={newProgramName}
                    onChange={(e) => setNewProgramName(e.target.value)}
                    placeholder={`New ${fType} name...`}
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0"
                    disabled={isSavingProgram}
                    onClick={() => void handleAddProgram()}
                  >
                    Add
                  </Button>
                </div>
              )}

              {isManagingPrograms ? (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {getProgramsForType(fType, true).map((prog) => (
                    <div
                      key={prog.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs"
                    >
                      {editingProgramId === prog.id ? (
                        <div className="flex flex-1 items-center gap-1.5">
                          <Input
                            value={editingProgramName}
                            onChange={(e) =>
                              setEditingProgramName(e.target.value)
                            }
                            className="h-7 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={isSavingProgram}
                            onClick={() => void handleRenameProgram(prog.id)}
                          >
                            Save
                          </Button>
                        </div>
                      ) : (
                        <>
                          <span
                            className={cn(
                              "truncate font-medium",
                              !prog.is_active &&
                                "line-through text-muted-foreground"
                            )}
                          >
                            {prog.name}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProgramId(prog.id);
                                setEditingProgramName(prog.name);
                              }}
                              className="text-[11px] text-primary hover:underline cursor-pointer"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleArchiveProgram(prog)
                              }
                              className="text-[11px] text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                            >
                              {prog.is_active ? "Archive" : "Restore"}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {getProgramsForType(fType).map((prog) => {
                    const selected =
                      fProgramId === prog.id ||
                      (!fProgramId && fProgramName === prog.name);
                    return (
                      <button
                        key={prog.id}
                        type="button"
                        onClick={() => handleSelectProgram(prog)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-muted/60"
                        )}
                      >
                        {prog.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 3: Scope / Assignment */}
            <div className="space-y-3">
              {fType === "Special Event" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    3. Scope
                  </Label>
                  <Select
                    value={fScope}
                    onValueChange={(v) => setFScope(v as CalendarScope)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {allowedScopes.map((sc) => (
                        <SelectItem key={sc} value={sc}>
                          {sc}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {fScope === "Satellite Church" && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="cal-churches"
                    className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    3. Satellite Churches
                  </Label>
                  <CalendarMultiSelect
                    id="cal-churches"
                    label="Satellite Churches"
                    placeholder="Select one or more churches..."
                    options={churches.map((c) => ({
                      id: c.id,
                      label: c.name,
                      badge: c.is_main ? "MAIN" : undefined,
                      sublabel: `${c.cross_zones.length} Cross Zone${c.cross_zones.length === 1 ? "" : "s"}`,
                    }))}
                    selectedIds={fChurchIds}
                    onChange={setFChurchIds}
                  />
                </div>
              )}

              {fScope === "Cross Zone" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    3. Cross Zone
                  </Label>
                  <Select
                    value={fCrossZone}
                    onValueChange={setFCrossZone}
                    disabled={profile.role === "cross_zone_leader"}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Cross Zone..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allZones.map((z) => (
                        <SelectItem key={z} value={z}>
                          {z}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {fScope === "Church Level" && (
                <div className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      3. Church Levels ({fLevels.length} selected)
                    </Label>
                    {authorizedLevels.length > 1 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFLevels([...authorizedLevels])}
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Select All
                        </button>
                        {fLevels.length > 0 && (
                          <>
                            <span className="text-border">|</span>
                            <button
                              type="button"
                              onClick={() => setFLevels([])}
                              className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {authorizedLevels.map((lvl) => {
                      const selected = fLevels.includes(lvl);
                      const alias = getLevelDisplayLabel(lvl, colorConfig);
                      const style = getCalendarColorStyle(
                        colorConfig.churchLevels[lvl]?.color ?? "blue"
                      );
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() =>
                            setFLevels((prev) =>
                              prev.includes(lvl)
                                ? prev.filter((item) => item !== lvl)
                                : [...prev, lvl]
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-foreground hover:bg-muted/60"
                          )}
                        >
                          <span
                            className={cn(
                              "h-2 w-2 rounded-full",
                              selected ? "bg-primary-foreground" : style.dot
                            )}
                            style={selected ? undefined : style.dotStyle}
                          />
                          <span>{alias}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
                </>
              ) : (
                <>
                  {/* Step 2: Event Details */}
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="cal-title">Event Title</Label>
                      <Input
                        id="cal-title"
                        value={fTitle}
                        onChange={(e) => setFTitle(e.target.value)}
                        placeholder="e.g., Peniel Moment 13.0"
                        required
                      />
                    </div>

                    <div className="space-y-2.5">
                      <div
                        className={cn(
                          "grid gap-3",
                          fIsAllDay ? "grid-cols-1" : "sm:grid-cols-3"
                        )}
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="cal-date">Date</Label>
                          <ResponsiveDatePicker
                            id="cal-date"
                            value={fDate}
                            onChange={setFDate}
                          />
                        </div>
                        {!fIsAllDay && (
                          <>
                            <div className="space-y-1.5">
                              <Label htmlFor="cal-start">Start Time</Label>
                              <ResponsiveTimePicker
                                id="cal-start"
                                value={fStartTime}
                                onChange={setFStartTime}
                                placeholder="Start time..."
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="cal-end">End Time</Label>
                              <ResponsiveTimePicker
                                id="cal-end"
                                value={fEndTime}
                                onChange={setFEndTime}
                                placeholder="End time..."
                              />
                            </div>
                          </>
                        )}
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={fIsAllDay}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setFIsAllDay(checked);
                            if (checked) {
                              setFStartTime("");
                              setFEndTime("");
                            }
                          }}
                          className="h-3.5 w-3.5 rounded border-border accent-primary"
                        />
                        <span>All-day / Time not specified</span>
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="cal-venue">Venue (Optional)</Label>
                      <Input
                        id="cal-venue"
                        value={fVenue}
                        onChange={(e) => setFVenue(e.target.value)}
                        placeholder="e.g., GGM Bagong Silang Main Hall, Covered Court, Online"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="cal-desc">Description (Optional)</Label>
                      <textarea
                        id="cal-desc"
                        value={fDescription}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                          setFDescription(e.target.value)
                        }
                        placeholder="Notes or reminders..."
                        rows={3}
                        className="flex min-h-[76px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                      />
                    </div>

                    <CalendarRecurrenceEditor
                      startDate={fDate}
                      value={fRecurrenceRule}
                      onChange={setFRecurrenceRule}
                    />

                    {canCreate && (
                      <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
                        <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold">
                          <span className="flex items-center gap-1.5">
                            <Bell className="h-3.5 w-3.5 text-primary" />
                            Enable Push Notification
                          </span>
                          <input
                            type="checkbox"
                            checked={fPushEnabled}
                            onChange={(e) => setFPushEnabled(e.target.checked)}
                            className="h-4 w-4 rounded border-border accent-primary"
                          />
                        </label>

                        {fPushEnabled && (
                          <div className="space-y-2.5 pt-1">
                            {fReminders.map((rem, idx) => (
                              <div
                                key={idx}
                                className="space-y-2 rounded-md border border-border/60 bg-background/60 p-2.5"
                              >
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <Select
                                    value={rem.notifyScope}
                                    onValueChange={(v) =>
                                      setFReminders((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? {
                                                ...item,
                                                notifyScope:
                                                  v as CalendarReminderNotifyScope,
                                              }
                                            : item
                                        )
                                      )
                                    }
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {REMINDER_SCOPE_OPTIONS.map((opt) => (
                                        <SelectItem
                                          key={opt.value}
                                          value={opt.value}
                                        >
                                          Notify: {opt.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>

                                  <div className="flex items-center gap-1.5">
                                    <Select
                                      value={rem.timingType}
                                      onValueChange={(v) =>
                                        setFReminders((prev) =>
                                          prev.map((item, i) =>
                                            i === idx
                                              ? {
                                                  ...item,
                                                  timingType:
                                                    v as CalendarReminderTimingType,
                                                  customRemindAt:
                                                    v === "custom"
                                                      ? item.customRemindAt ||
                                                        new Date(
                                                          `${fDate}T08:00:00+08:00`
                                                        ).toISOString()
                                                      : null,
                                                }
                                              : item
                                          )
                                        )
                                      }
                                    >
                                      <SelectTrigger className="h-8 flex-1 text-xs">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {REMINDER_TIMING_OPTIONS.map((opt) => (
                                          <SelectItem
                                            key={opt.value}
                                            value={opt.value}
                                          >
                                            {opt.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>

                                    {fReminders.length > 1 && (
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                                        onClick={() =>
                                          setFReminders((prev) =>
                                            prev.filter((_, i) => i !== idx)
                                          )
                                        }
                                        aria-label="Remove reminder"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                {rem.timingType === "custom" && (
                                  <Input
                                    type="datetime-local"
                                    value={
                                      rem.customRemindAt
                                        ? `${toManilaDateKey(rem.customRemindAt)}T${toManilaTimeHHmm(rem.customRemindAt)}`
                                        : `${fDate}T08:00`
                                    }
                                    onChange={(e) =>
                                      setFReminders((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? {
                                                ...item,
                                                customRemindAt: e.target.value
                                                  ? new Date(
                                                      `${e.target.value}:00+08:00`
                                                    ).toISOString()
                                                  : null,
                                              }
                                            : item
                                        )
                                      )
                                    }
                                    className="h-8 text-xs"
                                  />
                                )}
                              </div>
                            ))}

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 w-full gap-1 text-xs"
                              onClick={() =>
                                setFReminders((prev) => [
                                  ...prev,
                                  {
                                    notifyScope: "all",
                                    timingType: "15m_before",
                                    isEnabled: true,
                                  },
                                ])
                              }
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add Another Reminder
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCheckFormConflicts()}
                        className="w-full text-xs"
                      >
                        Check Scheduling Conflicts
                      </Button>

                      {fConflicts.length > 0 && (
                        <div className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                          <p className="flex items-center gap-1.5 font-semibold text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Possible Conflicts (will not block saving)
                          </p>
                          {fConflicts.map((c, idx) => (
                            <p key={`${c.date}-${idx}`} className="text-[11px]">
                              • <strong>{c.date}</strong>: {c.reason} (
                              {c.conflictingTitle})
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <DialogFooter className="shrink-0 flex-row items-center justify-between gap-2 border-t border-border bg-card px-5 py-3">
              {formStep === 1 ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsFormOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    key="wizard-next"
                    type="button"
                    onClick={handleGoToStep2}
                  >
                    Next
                    <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    key="wizard-back"
                    type="button"
                    variant="outline"
                    onClick={() => setFormStep(1)}
                    disabled={isSubmitting}
                  >
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Back
                  </Button>
                  <Button
                    key="wizard-submit"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting && (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    )}
                    {editingEvent ? "Save Changes" : "Create Event"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customize Colors Modal (Dialog on Desktop / Bottom Sheet on Mobile) */}
      {isColorsOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setIsColorsOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Customize Calendar Colors"
            className="relative z-10 flex max-h-[85vh] w-full flex-col rounded-t-2xl border border-border bg-card p-5 shadow-2xl sm:max-w-md sm:rounded-xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-semibold">
                  Customize Church Level Legend
                </h2>
                <p className="text-xs text-muted-foreground">
                  {isFullColorAdmin
                    ? "Customize display labels and colors for Church Levels."
                    : "Customize the display label and color for your assigned Church Level."}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setIsColorsOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4 overflow-y-auto py-4">
              <div className="space-y-1.5">
                <Label>Church Level</Label>
                <div className="flex flex-wrap gap-1.5">
                  {authorizedLevels.map((lvl) => {
                    const selected = selectedColorTarget === lvl;
                    const lvlStyle = getCalendarColorStyle(
                      draftColors.churchLevels[lvl]?.color ?? "blue"
                    );
                    const disabled =
                      !isFullColorAdmin && authorizedLevels.length <= 1;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={disabled}
                        onClick={() => setSelectedColorTarget(lvl)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all",
                          disabled ? "cursor-default opacity-80" : "cursor-pointer",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-muted/60"
                        )}
                      >
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            selected ? "bg-primary-foreground" : lvlStyle.dot
                          )}
                          style={selected ? undefined : lvlStyle.dotStyle}
                        />
                        <span>{lvl}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cal-level-label">
                  Legend Display Label (Alias)
                </Label>
                <Input
                  id="cal-level-label"
                  value={getSelectedDraftLabel()}
                  onChange={(e) => setSelectedDraftLabel(e.target.value)}
                  placeholder={selectedColorTarget}
                  maxLength={32}
                />
                <p className="text-[11px] text-muted-foreground">
                  Display name only (e.g., IAM, JGEN, MOVE, KIDSTORY). Database level remains {selectedColorTarget}.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Color Picker</Label>
                <CalendarColorPicker
                  value={getSelectedDraftColor()}
                  defaultValue={
                    DEFAULT_CALENDAR_COLORS.churchLevels[selectedColorTarget]
                      ?.color
                  }
                  onChange={setSelectedDraftColor}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Preview</Label>
                {(() => {
                  const previewStyle = getCalendarColorStyle(
                    getSelectedDraftColor()
                  );
                  const previewText =
                    getSelectedDraftLabel().trim() || selectedColorTarget;
                  return (
                    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 p-3">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                          previewStyle.badge
                        )}
                        style={previewStyle.badgeStyle}
                      >
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            previewStyle.dot
                          )}
                          style={previewStyle.dotStyle}
                        />
                        {previewText}
                      </span>
                      <span
                        className={cn(
                          "inline-block rounded border px-2 py-0.5 text-xs font-medium",
                          previewStyle.pill
                        )}
                        style={previewStyle.pillStyle}
                      >
                        {previewText} Gathering
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              {isFullColorAdmin ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSavingColors}
                  onClick={() => void handleResetColors()}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Reset Default
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSavingColors}
                  onClick={() => setIsColorsOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isSavingColors}
                  onClick={() => void handleSaveColors()}
                >
                  {isSavingColors && (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  )}
                  Save Colors
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Calendar Print Studio */}
      <CalendarPrintStudio
        open={isPrintStudioOpen}
        onOpenChange={setIsPrintStudioOpen}
        currentYear={viewYear}
        currentMonth={viewMonth}
        colorConfig={colorConfig}
        churches={churches}
        activeFilterSort={filterSortState}
        onClearCalendarFilters={() =>
          setFilterSortState(DEFAULT_CALENDAR_FILTER_SORT)
        }
      />

      {/* Delete Confirmation (Single Non-Recurring) */}
      <AlertDialog
        open={Boolean(deletingEvent) && !recurringDeleteOpen}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeletingEvent(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Calendar Event?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &ldquo;{deletingEvent?.title}
              &rdquo;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Recurring Edit Scope Prompt */}
      <Dialog
        open={recurringEditOpen}
        onOpenChange={(open) => {
          setRecurringEditOpen(open);
          if (!open) setPendingRecurringInput(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Recurring Event</DialogTitle>
            <DialogDescription>
              Choose which occurrences should receive these changes.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => void handleRecurringEditChoice("single")}
              className="justify-start"
            >
              This Event Only
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => void handleRecurringEditChoice("following")}
              className="justify-start"
            >
              This and Following Events
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleRecurringEditChoice("series")}
              className="justify-start"
            >
              Entire Series
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Recurring Delete Scope Prompt */}
      <Dialog
        open={recurringDeleteOpen}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setRecurringDeleteOpen(false);
            setDeletingEvent(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Recurring Event</DialogTitle>
            <DialogDescription>
              Choose whether to delete only this occurrence, future
              occurrences, or the entire series.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => void handleRecurringDeleteChoice("single")}
              className="justify-start"
            >
              {isDeleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {isDeleting ? "Deleting..." : "Delete This Event Only"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => void handleRecurringDeleteChoice("following")}
              className="justify-start"
            >
              {isDeleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {isDeleting ? "Deleting..." : "Delete This and Following Events"}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleRecurringDeleteChoice("series")}
              className="justify-start"
            >
              {isDeleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {isDeleting ? "Deleting..." : "Delete Entire Series"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Duplicate Event Modal */}
      <CalendarDuplicateModal
        key={duplicatingEvent?.id ?? "dup-none"}
        event={duplicatingEvent}
        open={Boolean(duplicatingEvent)}
        onOpenChange={(open) => {
          if (!open) setDuplicatingEvent(null);
        }}
        onDuplicated={async () => {
          await queryClient.invalidateQueries({
            queryKey: queryKeys.calendar.all,
          });
        }}
      />
    </div>
  );
}
