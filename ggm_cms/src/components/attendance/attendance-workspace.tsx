"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Church,
  History,
  Loader2,
  Lock,
  MoreVertical,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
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
  archiveAttendanceEventAction,
  createSpecialEventAction,
  deleteAttendanceEventAction,
  fetchArchivedAttendanceEventsAction,
  fetchAttendanceEventHistoryAction,
  fetchAttendanceEventsAction,
  fetchAttendanceSubjectDirectoryAction,
  fetchEventAttendanceRecordsAction,
  finishAttendanceEventAction,
  markAttendanceBatchAction,
  openAttendanceSessionAction,
  quickAddVisitorAction,
  removeAttendanceCheckInAction,
  reopenAttendanceEventAction,
  restoreAttendanceEventAction,
  searchAttendanceSubjectsAction,
  updateAttendanceEventAction,
} from "@/app/(dashboard)/attendance/actions";
const QrScannerPanel = dynamic(
  () =>
    import("@/components/attendance/qr-scanner-panel").then(
      (m) => m.QrScannerPanel
    ),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-lg border border-border/60 bg-muted/20 p-6 text-center text-xs text-muted-foreground">
        Loading QR scanner...
      </div>
    ),
  }
);
import { SpecialEventsSelector } from "@/components/attendance/special-events-selector";
import { StartTourButton } from "@/components/tutorials/start-tour-button";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
import {
  CreateSpecialEventModal,
  type CreateSpecialEventFormValues,
} from "@/components/attendance/create-special-event-modal";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { useSyncStatus } from "@/components/providers/query-provider";
import {
  idbGetAttendanceDraft,
  idbGetCache,
  idbSetAttendanceDraft,
  idbSetCache,
} from "@/lib/offline/idb";
import {
  canCreateSpecialEvent,
  canManageClosedAttendanceEvent,
  canMarkAttendance,
  canReopenAttendanceEvent,
} from "@/lib/auth/permissions";
import {
  recordAttendanceSearchPerf,
  recordCacheAccess,
} from "@/lib/perf/logger";
import { cn } from "@/lib/utils";
import { CROSS_ZONES, LEVELS } from "@/types/people";
import {
  ATTENDANCE_GATHERING_LEVELS,
  GATHERING_TYPES_BY_LEVEL,
  personalLevelToAttendanceBucket,
  SPECIAL_EVENT_SCOPES,
  SPECIAL_EVENT_TYPES,
  type AttendanceEvent,
  type AttendanceEventHistory,
  type AttendanceEventType,
  type AttendanceLevelBucket,
  type AttendanceRecord,
  type SpecialEventScope,
  type SpecialEventStatus,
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

const PRESENT_FILTER_OPTIONS = [
  "all",
  ...ATTENDANCE_GATHERING_LEVELS,
] as const;

type PresentFilter = (typeof PRESENT_FILTER_OPTIONS)[number];

const PRESENT_GROUPS_STORAGE_KEY = "attendance:present-groups:desktop";
const RECENT_SEARCHES_STORAGE_KEY = "attendance:recent-searches";
const MAX_RECENT_SEARCHES = 6;
const MAX_RECENTLY_ADDED = 5;
const SUPABASE_SEARCH_DEBOUNCE_MS = 320;

function readInitialRecentSearches(): UnifiedAttendanceSubject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UnifiedAttendanceSubject[]) : [];
  } catch {
    return [];
  }
}

function filterLocalAttendanceSubjects(
  subjects: UnifiedAttendanceSubject[],
  rawQuery: string,
  options: {
    includePeople: boolean;
    includeMinisters: boolean;
    includeMembers: boolean;
    crossZoneFilter: string;
    levelFilter: string;
  }
): UnifiedAttendanceSubject[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const {
    includePeople,
    includeMinisters,
    includeMembers,
    crossZoneFilter,
    levelFilter,
  } = options;
  if (!includePeople && !includeMinisters && !includeMembers) return [];

  const crossZoneLower =
    crossZoneFilter !== "all" ? crossZoneFilter.toLowerCase() : null;
  const targetLevel = levelFilter !== "all" ? levelFilter : null;

  const tokens = q.split(/\s+/).filter(Boolean);
  const startsWithMatches: UnifiedAttendanceSubject[] = [];
  const containsMatches: UnifiedAttendanceSubject[] = [];

  for (const subj of subjects) {
    // Apply Cross Zone & Level filters before searching
    if (
      crossZoneLower &&
      (subj.cross_zone ?? "").toLowerCase() !== crossZoneLower
    ) {
      continue;
    }
    if (
      targetLevel &&
      personalLevelToAttendanceBucket(subj.level) !== targetLevel
    ) {
      continue;
    }

    if (subj.source === "person") {
      if (!includePeople && !includeMembers) continue;
      if (!includePeople && includeMembers && subj.person_status !== "Member") {
        continue;
      }
    } else {
      if (!includeMinisters && !includeMembers) continue;
      if (includeMinisters && !includeMembers && subj.role === "member") {
        continue;
      }
      if (!includeMinisters && includeMembers && subj.role !== "member") {
        continue;
      }
    }

    const nameLower = subj.name.toLowerCase();
    const matchesAllTokens = tokens.every((t) => nameLower.includes(t));
    if (!matchesAllTokens) continue;

    if (nameLower.startsWith(q)) {
      startsWithMatches.push(subj);
    } else {
      containsMatches.push(subj);
    }
  }

  return [...startsWithMatches, ...containsMatches].slice(0, 50);
}

interface AttendanceWorkspaceProps {
  userRole: UserRole;
  assignedCrossZone?: string | null;
  assignedMinistry?: string | null;
  assignedLevel?: string | null;
  initialEvents: AttendanceEvent[];
  initialSpecialEvents?: AttendanceEvent[];
  initialDate: string;
  churches?: string[];
  crossZones?: string[];
}

export function AttendanceWorkspace({
  userRole,
  assignedCrossZone = null,
  assignedMinistry = null,
  assignedLevel = null,
  initialEvents,
  initialSpecialEvents,
  initialDate,
  churches = [],
  crossZones = [],
}: AttendanceWorkspaceProps) {
  const canCreateSpecial = canCreateSpecialEvent(userRole);
  const canReopen = canReopenAttendanceEvent(userRole);
  const canManageClosed = canManageClosedAttendanceEvent(userRole);
  const { runWithBackgroundSync, isOnline } = useSyncStatus();
  const {
    isSandboxMode,
    sandboxEvents,
    sandboxSubjects,
    sandboxRecords,
    markSandboxPresent,
    removeSandboxCheckIn,
    finishSandboxEvent,
    addSandboxSpecialEvent,
  } = useTutorial();
  const currentSundayIso = React.useMemo(
    () => getCurrentSundayIso(initialDate),
    [initialDate]
  );
  const sundayOptions = React.useMemo(
    () => getSundayOptions(currentSundayIso),
    [currentSundayIso]
  );

  const [events, setEvents] = React.useState<AttendanceEvent[]>(initialEvents);
  const [specialEventsList, setSpecialEventsList] = React.useState<
    AttendanceEvent[]
  >(
    () =>
      initialSpecialEvents ??
      initialEvents.filter((e) => e.event_type === "special_event")
  );
  const [selectionModalType, setSelectionModalType] =
    React.useState<AttendanceEventType | null>(null);
  const [selectedGatheringLevel, setSelectedGatheringLevel] =
    React.useState<string>(ATTENDANCE_GATHERING_LEVELS[0]);
  const [gatheringModalStep, setGatheringModalStep] = React.useState<
    "level" | "type"
  >("level");
  const [selectedGatheringType, setSelectedGatheringType] = React.useState<
    string | null
  >(null);
  const [sundayDate, setSundayDate] = React.useState(currentSundayIso);
  const [gatheringDate, setGatheringDate] = React.useState(initialDate);
  const [activeEvent, setActiveEvent] = React.useState<AttendanceEvent | null>(
    null
  );
  React.useEffect(() => {
    if (activeEvent?.id) {
      emitTutorialAction("att:create_event");
    }
  }, [activeEvent?.id]);

  const isEventClosed =
    activeEvent?.status === "Closed" || Boolean(activeEvent?.is_archived);
  const canCheckIn = canMarkAttendance(userRole) && !isEventClosed;
  const [isFinishModalOpen, setIsFinishModalOpen] = React.useState(false);
  const [isFinishingEvent, setIsFinishingEvent] = React.useState(false);
  const [isReopeningEvent, setIsReopeningEvent] = React.useState(false);

  // Duplicate Protection modal
  const [duplicatePrompt, setDuplicatePrompt] = React.useState<{
    existing: AttendanceEvent;
    pending:
      | {
          kind: "session";
          eventType: AttendanceEventType;
          title: string;
          level: string | null;
          gatheringType: string | null;
          eventDate: string;
        }
      | {
          kind: "special";
          title: string;
          specialEventType: string;
          eventScope: SpecialEventScope;
          eventOwner: string;
          eventDate: string;
          status: SpecialEventStatus;
        };
  } | null>(null);

  // Edit Event modal
  const [isEditEventOpen, setIsEditEventOpen] = React.useState(false);
  const [editTitle, setEditTitle] = React.useState("");
  const [editEventType, setEditEventType] =
    React.useState<AttendanceEventType>("sunday_service");
  const [editEventDate, setEditEventDate] = React.useState(initialDate);
  const [editLevel, setEditLevel] = React.useState<string>("");
  const [editGatheringType, setEditGatheringType] = React.useState<string>("");
  const [editEventScope, setEditEventScope] =
    React.useState<SpecialEventScope>("Church-wide");
  const [editSpecialEventType, setEditSpecialEventType] =
    React.useState<string>("Christmas Party");
  const [editEventOwner, setEditEventOwner] = React.useState<string>("");
  const [editReason, setEditReason] = React.useState("");
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);

  // Archive / Delete Event modal
  const [lifecycleActionModal, setLifecycleActionModal] = React.useState<
    "archive" | "delete" | null
  >(null);
  const [lifecycleReason, setLifecycleReason] = React.useState("");
  const [isRunningLifecycle, setIsRunningLifecycle] = React.useState(false);

  // Archived Events modal
  const [isArchivedModalOpen, setIsArchivedModalOpen] = React.useState(false);
  const [archivedEvents, setArchivedEvents] = React.useState<AttendanceEvent[]>(
    []
  );
  const [isLoadingArchived, setIsLoadingArchived] = React.useState(false);

  // Event History modal
  const [isHistoryModalOpen, setIsHistoryModalOpen] = React.useState(false);
  const [historyItems, setHistoryItems] = React.useState<
    AttendanceEventHistory[]
  >([]);
  const [isLoadingHistory, setIsLoadingHistory] = React.useState(false);
  const [records, setRecords] = React.useState<AttendanceRecord[]>([]);
  const [isLoadingSession, setIsLoadingSession] = React.useState(false);

  // Check-in search, scope filters, queue & QR-ready mode
  const [checkInMode, setCheckInMode] = React.useState<"manual" | "qr">(
    "manual"
  );
  const [includePeople, setIncludePeople] = React.useState(true);
  const [includeMinisters, setIncludeMinisters] = React.useState(true);
  const [includeMembers, setIncludeMembers] = React.useState(true);
  const [crossZoneFilter, setCrossZoneFilter] = React.useState<string>("all");
  const [levelFilter, setLevelFilter] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  const availableCrossZoneOptions = React.useMemo(() => {
    const source = crossZones.length > 0 ? crossZones : [...CROSS_ZONES];
    return Array.from(new Set(source)).sort((a, b) => a.localeCompare(b));
  }, [crossZones]);

  const applyEventAwareSearchFilters = React.useCallback(
    (ev: AttendanceEvent) => {
      if (
        ev.event_type === "special_event" &&
        ev.event_scope === "Cross Zone" &&
        ev.event_owner
      ) {
        setCrossZoneFilter(ev.event_owner);
        setLevelFilter("all");
      } else if (ev.event_type === "gathering" && ev.level) {
        setCrossZoneFilter("all");
        setLevelFilter(personalLevelToAttendanceBucket(ev.level) ?? "all");
      } else if (
        ev.event_type === "special_event" &&
        ev.event_scope === "Church Level" &&
        ev.event_owner
      ) {
        setCrossZoneFilter("all");
        setLevelFilter(
          personalLevelToAttendanceBucket(ev.event_owner) ?? "all"
        );
      } else {
        setCrossZoneFilter("all");
        setLevelFilter("all");
      }
      setBroaderSearchResults(null);
    },
    []
  );
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [preloadedSubjects, setPreloadedSubjects] = React.useState<
    UnifiedAttendanceSubject[]
  >([]);
  const [recentSearches, setRecentSearches] = React.useState<
    UnifiedAttendanceSubject[]
  >(readInitialRecentSearches);
  const [broaderSearchResults, setBroaderSearchResults] = React.useState<
    UnifiedAttendanceSubject[] | null
  >(null);
  const [isSearching, setIsSearching] = React.useState(false);
  const [queue, setQueue] = React.useState<UnifiedAttendanceSubject[]>([]);
  const [isSubmittingQueue, setIsSubmittingQueue] = React.useState(false);
  const [isSearchSheetOpen, setIsSearchSheetOpen] = React.useState(false);
  const [isPresentSheetOpen, setIsPresentSheetOpen] = React.useState(false);
  const [isFullScreenQrOpen, setIsFullScreenQrOpen] = React.useState(false);
  const [isEventMenuOpen, setIsEventMenuOpen] = React.useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = React.useState(-1);
  const [isMobileSearchUi, setIsMobileSearchUi] = React.useState(false);

  // Mobile expandable Attendance Summary
  const [mobileSummaryOpen, setMobileSummaryOpen] = React.useState(false);
  const [presentFilter, setPresentFilter] = React.useState<PresentFilter>("all");
  const [mobileExpandedGroups, setMobileExpandedGroups] = React.useState<
    Record<string, boolean>
  >({});
  const [desktopExpandedGroups, setDesktopExpandedGroups] = React.useState<
    Record<string, boolean>
  >({});
  const [hasLoadedDesktopGroupPrefs, setHasLoadedDesktopGroupPrefs] =
    React.useState(false);

  // Create Special Event modal
  const [isCreateSpecialOpen, setIsCreateSpecialOpen] = React.useState(false);
  const [isCreatingSpecial, setIsCreatingSpecial] = React.useState(false);

  // Quick Add Visitor modal
  const [isQuickAddOpen, setIsQuickAddOpen] = React.useState(false);
  const [visitorName, setVisitorName] = React.useState("");
  const [visitorLevel, setVisitorLevel] = React.useState<string>("Youth");
  const [visitorZone, setVisitorZone] = React.useState<string>("__none__");
  const [isAddingVisitor, setIsAddingVisitor] = React.useState(false);

  const loadRecords = React.useCallback(async (eventId: string) => {
    if (isSandboxMode) {
      setRecords(sandboxRecords[eventId] ?? []);
      return;
    }
    const cacheKey = `attendance:records:${eventId}`;
    const [cached, draft] = await Promise.all([
      idbGetCache<AttendanceRecord[]>(cacheKey),
      idbGetAttendanceDraft(eventId),
    ]);
    if (cached?.data) {
      setRecords(cached.data);
    }
    if (draft?.queue && draft.queue.length > 0) {
      setQueue(draft.queue as UnifiedAttendanceSubject[]);
    }

    const res = await fetchEventAttendanceRecordsAction(eventId);
    if (res.success && res.data) {
      setRecords(res.data);
      void idbSetCache(cacheKey, res.data);
    }
  }, [isSandboxMode, sandboxRecords]);

  React.useEffect(() => {
    if (isSandboxMode) return;
    void idbSetCache("attendance:events", events);
  }, [events, isSandboxMode]);

  // Keep Attendance workspace isolated on sandbox mock data while Tutorial Mode is active
  React.useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (isSandboxMode) {
        setEvents(sandboxEvents);
        setSpecialEventsList(
          sandboxEvents.filter((e) => e.event_type === "special_event")
        );
        setPreloadedSubjects(sandboxSubjects);
        setActiveEvent((prev) =>
          prev && sandboxEvents.some((e) => e.id === prev.id) ? prev : null
        );
      } else {
        setEvents(initialEvents);
        setSpecialEventsList(
          initialSpecialEvents ??
            initialEvents.filter((e) => e.event_type === "special_event")
        );
      }
    });
    return () => {
      active = false;
    };
  }, [
    isSandboxMode,
    sandboxEvents,
    sandboxSubjects,
    initialEvents,
    initialSpecialEvents,
  ]);

  // Preload local attendance directory (IDs, names, level, cross zone) into IndexedDB & memory
  React.useEffect(() => {
    if (isSandboxMode) return;
    let cancelled = false;
    async function preloadSubjects() {
      const cached = await idbGetCache<UnifiedAttendanceSubject[]>(
        "attendance:subjects"
      );
      if (!cancelled && cached?.data && cached.data.length > 0) {
        setPreloadedSubjects(cached.data);
        recordCacheAccess(true, "attendance:subjects", 1);
      } else {
        recordCacheAccess(false, "attendance:subjects", 0);
      }
      const res = await fetchAttendanceSubjectDirectoryAction();
      if (!cancelled && res.success && res.data) {
        setPreloadedSubjects(res.data);
        void idbSetCache("attendance:subjects", res.data);
      }
    }
    void preloadSubjects();
    return () => {
      cancelled = true;
    };
  }, [activeEvent?.id]);

  const subjectByKey = React.useMemo(() => {
    const map = new Map<string, UnifiedAttendanceSubject>();
    for (const subj of preloadedSubjects) {
      map.set(subj.subject_key, subj);
    }
    return map;
  }, [preloadedSubjects]);

  const pendingSyncRecordsCount = React.useMemo(
    () => records.filter((r) => r.id.startsWith("optimistic-")).length,
    [records]
  );

  const handleOptimisticQrCheckIn = React.useCallback(
    (subject: UnifiedAttendanceSubject, qrPayload: string) => {
      if (!activeEvent || !canCheckIn) return;
      emitTutorialAction("att:qr_scan");
      const eventId = activeEvent.id;
      if (isSandboxMode) {
        const rec = markSandboxPresent(eventId, subject, "qr", qrPayload);
        setRecords((prev) => [rec, ...prev]);
        return;
      }

      const nowIso = new Date().toISOString();
      const optimisticId = `optimistic-qr-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      const optimisticRecord: AttendanceRecord = {
        id: optimisticId,
        event_id: eventId,
        person_id: subject.person_id,
        profile_id: subject.profile_id,
        person_name: subject.name,
        level: subject.level,
        cross_zone: subject.cross_zone,
        engagement_stage: subject.engagement_stage,
        check_in_method: "qr",
        qr_token: qrPayload,
        checked_in_by: null,
        checked_in_at: nowIso,
      };

      setRecords((prev) => {
        const next = [optimisticRecord, ...prev];
        void idbSetCache(`attendance:records:${eventId}`, next);
        return next;
      });

      void runWithBackgroundSync({
        action: () =>
          markAttendanceBatchAction({
            eventId,
            subjects: [subject],
            method: "qr",
          }),
        offlineKind: "attendance_checkin",
        offlinePayload: {
          eventId,
          subjects: [subject],
          method: "qr",
        },
        onSynced: (serverRecords) => {
          setRecords((prev) => {
            const withoutOptimistic = prev.filter((r) => r.id !== optimisticId);
            const existingIds = new Set(withoutOptimistic.map((r) => r.id));
            const fresh = serverRecords.filter((r) => !existingIds.has(r.id));
            const next = [...fresh, ...withoutOptimistic];
            void idbSetCache(`attendance:records:${eventId}`, next);
            return next;
          });
        },
        onQueuedOffline: () => {
          // Already updated optimistically; sync-engine will flush when online
        },
        onError: (msg) => {
          setRecords((prev) => prev.filter((r) => r.id !== optimisticId));
          toast.error(msg);
        },
      });
    },
    [activeEvent, canCheckIn, isSandboxMode, markSandboxPresent, runWithBackgroundSync]
  );

  React.useEffect(() => {
    if (!activeEvent) return;
    void idbSetAttendanceDraft(activeEvent.id, queue);
  }, [activeEvent, queue]);

  const refreshAllQuietly = React.useCallback(async () => {
    if (isSandboxMode) return;
    const eventsRes = await fetchAttendanceEventsAction();
    if (eventsRes.success && eventsRes.data) {
      setEvents(eventsRes.data);
    }
    if (activeEvent) {
      await loadRecords(activeEvent.id);
    }
  }, [activeEvent, isSandboxMode, loadRecords]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "attendance-workspace-realtime",
    tables: ["attendance_records", "attendance_events"],
    onSync: refreshAllQuietly,
    statusMessage: "Attendance Updated",
  });

  // Primary: Instant local in-memory filtering; Supabase fallback only when local dataset is insufficient or explicitly requested
  const trimmedSearch = searchQuery.trim();

  const localSearchResults = React.useMemo(() => {
    if (!activeEvent || !trimmedSearch || preloadedSubjects.length === 0) {
      return [];
    }
    return filterLocalAttendanceSubjects(preloadedSubjects, trimmedSearch, {
      includePeople,
      includeMinisters,
      includeMembers,
      crossZoneFilter,
      levelFilter,
    });
  }, [
    activeEvent,
    trimmedSearch,
    preloadedSubjects,
    includePeople,
    includeMinisters,
    includeMembers,
    crossZoneFilter,
    levelFilter,
  ]);

  const searchResults = broaderSearchResults ?? localSearchResults;

  React.useEffect(() => {
    if (!activeEvent || !trimmedSearch || broaderSearchResults !== null) {
      return;
    }

    if (preloadedSubjects.length > 0) {
      const start = performance.now();
      const matched = filterLocalAttendanceSubjects(
        preloadedSubjects,
        trimmedSearch,
        {
          includePeople,
          includeMinisters,
          includeMembers,
          crossZoneFilter,
          levelFilter,
        }
      );
      const durationMs = performance.now() - start;
      recordAttendanceSearchPerf({
        durationMs,
        resultsReturned: matched.length,
        cacheHit: true,
      });
      recordCacheAccess(true, "attendance:search", 1);
      return;
    }

    if (isSandboxMode) {
      return;
    }

    // Fallback to Supabase only when local dataset is insufficient (debounced >= 300ms)
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const start = performance.now();
      const res = await searchAttendanceSubjectsAction(trimmedSearch, {
        includePeople,
        includeMinisters,
        includeMembers,
        crossZone: crossZoneFilter,
        levelBucket: levelFilter,
      });
      const durationMs = performance.now() - start;
      if (cancelled) return;
      setIsSearching(false);
      if (res.success && res.data) {
        setBroaderSearchResults(res.data);
        recordAttendanceSearchPerf({
          durationMs,
          resultsReturned: res.data.length,
          cacheHit: false,
        });
        recordCacheAccess(false, "attendance:search", 0);
      }
    }, SUPABASE_SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    activeEvent,
    trimmedSearch,
    preloadedSubjects,
    broaderSearchResults,
    includePeople,
    includeMinisters,
    includeMembers,
    crossZoneFilter,
    levelFilter,
  ]);

  async function handleBroaderSupabaseSearch() {
    if (!activeEvent || !trimmedSearch || isSandboxMode) return;
    setIsSearching(true);
    const start = performance.now();
    const res = await searchAttendanceSubjectsAction(trimmedSearch, {
      includePeople,
      includeMinisters,
      includeMembers,
      crossZone: crossZoneFilter,
      levelBucket: levelFilter,
    });
    const durationMs = performance.now() - start;
    setIsSearching(false);
    if (res.success && res.data) {
      setBroaderSearchResults(res.data);
      recordAttendanceSearchPerf({
        durationMs,
        resultsReturned: res.data.length,
        cacheHit: false,
      });
      recordCacheAccess(false, "attendance:search", 0);
    } else {
      toast.error(res.error ?? "Failed to search database.");
    }
  }

  async function handleOpenSundayService(
    targetDate = sundayDate,
    forceCreate = false
  ) {
    setSelectionModalType(null);
    setSundayDate(targetDate);
    setIncludePeople(true);
    setIncludeMinisters(true);
    setIncludeMembers(true);

    if (isSandboxMode) {
      const demoSunday =
        sandboxEvents.find((e) => e.event_type === "sunday_service") ??
        sandboxEvents[0];
      if (demoSunday) {
        applyEventAwareSearchFilters(demoSunday);
        setActiveEvent(demoSunday);
        setQueue([]);
        setSearchQuery("");
        setMobileSummaryOpen(false);
        setRecords(sandboxRecords[demoSunday.id] ?? []);
      }
      return;
    }

    setIsLoadingSession(true);
    const res = await openAttendanceSessionAction({
      eventType: "sunday_service",
      title: "Sunday Service",
      level: null,
      eventDate: targetDate,
      forceCreate,
    });
    setIsLoadingSession(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to open Sunday Service.");
      return;
    }
    if (res.isDuplicate && !forceCreate) {
      setDuplicatePrompt({
        existing: res.data,
        pending: {
          kind: "session",
          eventType: "sunday_service",
          title: "Sunday Service",
          level: null,
          gatheringType: null,
          eventDate: targetDate,
        },
      });
      return;
    }
    setEvents((prev) =>
      prev.some((e) => e.id === res.data!.id) ? prev : [res.data!, ...prev]
    );
    applyEventAwareSearchFilters(res.data);
    setActiveEvent(res.data);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(res.data.id);
  }

  async function handleOpenGathering(
    level: string,
    targetDate = gatheringDate,
    gatheringType: string | null = null,
    forceCreate = false
  ) {
    setSelectionModalType(null);
    setGatheringModalStep("level");
    setSelectedGatheringLevel(level);
    setSelectedGatheringType(gatheringType);
    setGatheringDate(targetDate);
    setIncludePeople(true);
    setIncludeMinisters(false);
    const title = gatheringType
      ? `${level} — ${gatheringType}`
      : `${level} Gathering`;

    if (isSandboxMode) {
      const nowIso = new Date().toISOString();
      const demoGathering: AttendanceEvent = {
        id: `sandbox-ev-gathering-${level.toLowerCase().replace(/\s+/g, "-")}`,
        event_type: "gathering",
        title,
        level,
        gathering_type: gatheringType,
        event_scope: null,
        special_event_type: null,
        event_owner: null,
        owner_type: "church_level",
        owner_id: level,
        event_date: targetDate,
        description: "Tutorial sandbox Gathering session",
        status: "Open",
        closed_at: null,
        closed_by: null,
        is_archived: false,
        archived_at: null,
        archived_by: null,
        is_active: true,
        created_by: "tutorial-sandbox",
        created_at: nowIso,
        updated_at: nowIso,
      };
      addSandboxSpecialEvent(demoGathering);
      applyEventAwareSearchFilters(demoGathering);
      setActiveEvent(demoGathering);
      setQueue([]);
      setSearchQuery("");
      setMobileSummaryOpen(false);
      setRecords(sandboxRecords[demoGathering.id] ?? []);
      return;
    }

    setIsLoadingSession(true);
    const res = await openAttendanceSessionAction({
      eventType: "gathering",
      title,
      level,
      gatheringType,
      eventDate: targetDate,
      forceCreate,
    });
    setIsLoadingSession(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to open Gathering session.");
      return;
    }
    if (res.isDuplicate && !forceCreate) {
      setDuplicatePrompt({
        existing: res.data,
        pending: {
          kind: "session",
          eventType: "gathering",
          title,
          level,
          gatheringType,
          eventDate: targetDate,
        },
      });
      return;
    }
    setEvents((prev) =>
      prev.some((e) => e.id === res.data!.id) ? prev : [res.data!, ...prev]
    );
    applyEventAwareSearchFilters(res.data);
    setActiveEvent(res.data);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(res.data.id);
  }

  async function handleFinishAttendance() {
    if (!activeEvent) return;
    emitTutorialAction("att:finish_attendance");
    if (isSandboxMode) {
      const nowIso = new Date().toISOString();
      finishSandboxEvent(activeEvent.id);
      const closedEv: AttendanceEvent = {
        ...activeEvent,
        status: "Closed",
        closed_at: nowIso,
        updated_at: nowIso,
      };
      setActiveEvent(closedEv);
      setEvents((prev) =>
        prev.map((ev) => (ev.id === closedEv.id ? closedEv : ev))
      );
      setQueue([]);
      setIsFinishModalOpen(false);
      toast.success("Tutorial Sandbox: Attendance session finished (not saved to production).");
      return;
    }
    setIsFinishingEvent(true);
    const res = await finishAttendanceEventAction(activeEvent.id);
    setIsFinishingEvent(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to finish attendance.");
      return;
    }
    setActiveEvent(res.data);
    setEvents((prev) =>
      prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
    );
    setSpecialEventsList((prev) =>
      prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
    );
    setQueue([]);
    setIsFinishModalOpen(false);
    toast.success("Attendance event closed.");
  }

  async function handleReopenEvent() {
    if (!activeEvent) return;
    setIsReopeningEvent(true);
    const res = await reopenAttendanceEventAction(activeEvent.id);
    setIsReopeningEvent(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to reopen event.");
      return;
    }
    setActiveEvent(res.data);
    setEvents((prev) =>
      prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
    );
    setSpecialEventsList((prev) =>
      prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
    );
    toast.success("Attendance event reopened.");
  }

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key === "Enter" &&
        activeEvent &&
        !isLoadingSession &&
        canCheckIn
      ) {
        e.preventDefault();
        setIsFinishModalOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeEvent, isLoadingSession, canCheckIn]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(max-width: 767px)");
    const apply = () => setIsMobileSearchUi(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  React.useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      const el = target as HTMLElement | null;
      if (!el) return false;
      if (el.isContentEditable) return true;
      const tag = el.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    }

    function onKeyDown(e: KeyboardEvent) {
      if (!activeEvent || !canCheckIn || isLoadingSession) return;
      if (isMobileSearchUi) return;
      if (isEditableTarget(e.target)) return;

      if (e.key === "/") {
        e.preventDefault();
        setCheckInMode("manual");
        setIsSearchSheetOpen(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCheckInMode("manual");
        setIsSearchSheetOpen(true);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeEvent, canCheckIn, isLoadingSession, isMobileSearchUi]);

  React.useEffect(() => {
    if (!isSearchSheetOpen || checkInMode !== "manual") return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [isSearchSheetOpen, checkInMode]);

  async function handleResumeOpenEvent(ev: AttendanceEvent) {
    setSelectionModalType(null);
    setIsSearchSheetOpen(false);
    if (ev.event_type === "sunday_service") {
      setSundayDate(ev.event_date);
      setIncludePeople(true);
      setIncludeMinisters(true);
      setIncludeMembers(true);
    } else if (ev.event_type === "gathering") {
      setGatheringDate(ev.event_date);
      if (ev.level) setSelectedGatheringLevel(ev.level);
      setSelectedGatheringType(ev.gathering_type ?? null);
      setIncludePeople(true);
      setIncludeMinisters(false);
    } else {
      setIncludePeople(true);
      setIncludeMinisters(true);
    }
    setIsLoadingSession(true);
    applyEventAwareSearchFilters(ev);
    setActiveEvent(ev);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(ev.id);
    setIsLoadingSession(false);
  }

  async function handleSelectSpecialEvent(ev: AttendanceEvent) {
    setSelectionModalType(null);
    setIsSearchSheetOpen(false);
    setIncludePeople(true);
    setIncludeMinisters(true);
    setIsLoadingSession(true);
    applyEventAwareSearchFilters(ev);
    setActiveEvent(ev);
    setQueue([]);
    setSearchQuery("");
    setMobileSummaryOpen(false);
    await loadRecords(ev.id);
    setIsLoadingSession(false);
  }

  async function handleCreateSpecialEvent(
    values: CreateSpecialEventFormValues,
    forceCreate = false
  ) {
    if (!values.title.trim()) {
      toast.error("Please enter an event name.");
      return;
    }
    if (!values.specialEventType.trim()) {
      toast.error("Please select an event type.");
      return;
    }
    if (values.eventScope !== "Church-wide" && !values.eventOwner.trim()) {
      toast.error("Please select an event owner.");
      return;
    }
    setIsCreatingSpecial(true);
    const res = await createSpecialEventAction({
      title: values.title,
      specialEventType: values.specialEventType,
      eventScope: values.eventScope,
      eventOwner: values.eventOwner || null,
      eventDate: values.eventDate,
      status: values.status,
      forceCreate,
    });
    setIsCreatingSpecial(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to create special event.");
      return;
    }
    if (res.isDuplicate && !forceCreate) {
      setIsCreateSpecialOpen(false);
      setDuplicatePrompt({
        existing: res.data,
        pending: {
          kind: "special",
          title: values.title,
          specialEventType: values.specialEventType,
          eventScope: values.eventScope,
          eventOwner: values.eventOwner,
          eventDate: values.eventDate,
          status: values.status,
        },
      });
      return;
    }
    toast.success(`Created ${res.data.title}.`);
    if (!res.data.is_archived) {
      setEvents((prev) => [res.data!, ...prev]);
    }
    setSpecialEventsList((prev) => [res.data!, ...prev]);
    setIsCreateSpecialOpen(false);
    if (!res.data.is_archived) {
      await handleSelectSpecialEvent(res.data);
    }
  }

  function openEditEventModal() {
    if (!activeEvent) return;
    setEditTitle(activeEvent.title);
    setEditEventType(activeEvent.event_type);
    setEditEventDate(activeEvent.event_date);
    setEditLevel(activeEvent.level ?? "");
    setEditGatheringType(activeEvent.gathering_type ?? "");
    setEditEventScope(activeEvent.event_scope ?? "Church-wide");
    setEditSpecialEventType(activeEvent.special_event_type ?? "Christmas Party");
    setEditEventOwner(activeEvent.event_owner ?? "");
    setEditReason("");
    setIsEditEventOpen(true);
  }

  async function handleSaveEditEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!activeEvent || !editTitle.trim()) {
      toast.error("Event name is required.");
      return;
    }
    setIsSavingEdit(true);
    const res = await updateAttendanceEventAction(activeEvent.id, {
      title: editTitle,
      eventType: editEventType,
      eventDate: editEventDate,
      level: editEventType === "gathering" ? editLevel || null : null,
      gatheringType:
        editEventType === "gathering" ? editGatheringType || null : null,
      eventScope: editEventType === "special_event" ? editEventScope : null,
      specialEventType:
        editEventType === "special_event" ? editSpecialEventType : null,
      eventOwner:
        editEventType === "special_event" ? editEventOwner || null : null,
      reason: editReason,
    });
    setIsSavingEdit(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to update event.");
      return;
    }
    setActiveEvent(res.data);
    setEvents((prev) =>
      prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
    );
    if (res.data.event_type === "special_event") {
      setSpecialEventsList((prev) => {
        const exists = prev.some((ev) => ev.id === res.data!.id);
        return exists
          ? prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
          : [res.data!, ...prev];
      });
    } else {
      setSpecialEventsList((prev) =>
        prev.filter((ev) => ev.id !== res.data!.id)
      );
    }
    setIsEditEventOpen(false);
    toast.success("Attendance event updated.");
  }

  async function handleConfirmLifecycleAction() {
    if (!activeEvent || !lifecycleActionModal) return;
    setIsRunningLifecycle(true);
    if (lifecycleActionModal === "archive") {
      const res = await archiveAttendanceEventAction(
        activeEvent.id,
        lifecycleReason
      );
      setIsRunningLifecycle(false);
      if (!res.success) {
        toast.error(res.error ?? "Failed to archive event.");
        return;
      }
      setEvents((prev) => prev.filter((ev) => ev.id !== activeEvent.id));
      if (res.data?.event_type === "special_event") {
        setSpecialEventsList((prev) =>
          prev.map((ev) => (ev.id === res.data!.id ? res.data! : ev))
        );
      }
      setActiveEvent(null);
      setRecords([]);
      setQueue([]);
      setLifecycleActionModal(null);
      setLifecycleReason("");
      toast.success("Event archived.");
    } else {
      const res = await deleteAttendanceEventAction(
        activeEvent.id,
        lifecycleReason
      );
      setIsRunningLifecycle(false);
      if (!res.success) {
        toast.error(res.error ?? "Failed to delete event.");
        return;
      }
      setEvents((prev) => prev.filter((ev) => ev.id !== activeEvent.id));
      setSpecialEventsList((prev) =>
        prev.filter((ev) => ev.id !== activeEvent.id)
      );
      setActiveEvent(null);
      setRecords([]);
      setQueue([]);
      setLifecycleActionModal(null);
      setLifecycleReason("");
      toast.success("Event deleted.");
    }
  }

  async function handleOpenArchivedModal() {
    setIsArchivedModalOpen(true);
    setIsLoadingArchived(true);
    const res = await fetchArchivedAttendanceEventsAction();
    setIsLoadingArchived(false);
    if (res.success && res.data) {
      setArchivedEvents(res.data);
    } else {
      toast.error(res.error ?? "Failed to load archived events.");
    }
  }

  async function handleRestoreArchivedEvent(ev: AttendanceEvent) {
    const res = await restoreAttendanceEventAction(ev.id);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to restore event.");
      return;
    }
    setArchivedEvents((prev) => prev.filter((item) => item.id !== ev.id));
    setEvents((prev) => [res.data!, ...prev]);
    if (res.data.event_type === "special_event") {
      setSpecialEventsList((prev) =>
        prev.map((item) => (item.id === res.data!.id ? res.data! : item))
      );
    }
    toast.success(`Restored ${ev.title}.`);
  }

  async function handleOpenHistoryModal(eventId?: string) {
    setIsHistoryModalOpen(true);
    setIsLoadingHistory(true);
    const res = await fetchAttendanceEventHistoryAction(eventId);
    setIsLoadingHistory(false);
    if (res.success && res.data) {
      setHistoryItems(res.data);
    } else {
      toast.error(res.error ?? "Failed to load event history.");
    }
  }

  function openQuickAddModal() {
    setVisitorName(trimmedSearch);
    const defaultLevel =
      activeEvent?.level && (LEVELS as readonly string[]).includes(activeEvent.level)
        ? activeEvent.level
        : activeEvent?.level === "Adult & Young Adult"
          ? "Young Adult"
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
    const newSubject: UnifiedAttendanceSubject = {
      subject_key: `person:${res.data.personId}`,
      person_id: res.data.personId,
      profile_id: null,
      name: res.data.record.person_name,
      level: res.data.record.level,
      cross_zone: res.data.record.cross_zone,
      engagement_stage: res.data.record.engagement_stage,
      person_status: "Community",
      role: null,
      source: "person",
    };
    setPreloadedSubjects((prev) => {
      if (prev.some((s) => s.subject_key === newSubject.subject_key)) {
        return prev;
      }
      const next = [newSubject, ...prev];
      void idbSetCache("attendance:subjects", next);
      return next;
    });
    setIsQuickAddOpen(false);
    setSearchQuery("");
    setBroaderSearchResults(null);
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

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(PRESENT_GROUPS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, boolean>;
      setDesktopExpandedGroups(parsed);
    } catch {
      // Ignore malformed stored values.
    } finally {
      setHasLoadedDesktopGroupPrefs(true);
    }
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!hasLoadedDesktopGroupPrefs) return;
    window.localStorage.setItem(
      PRESENT_GROUPS_STORAGE_KEY,
      JSON.stringify(desktopExpandedGroups)
    );
  }, [desktopExpandedGroups, hasLoadedDesktopGroupPrefs]);

  React.useEffect(() => {
    // On event switch, reset mobile groups to collapsed by default.
    setMobileExpandedGroups({});
    setPresentFilter("all");
  }, [activeEvent?.id]);

  React.useEffect(() => {
    if (!isSearchSheetOpen || checkInMode !== "manual") {
      setActiveSearchIndex(-1);
      return;
    }
    const nextIndex = searchResults.findIndex((subject) => {
      if (recordBySubjectKey.has(subject.subject_key)) return false;
      return true;
    });
    setActiveSearchIndex(nextIndex);
  }, [
    isSearchSheetOpen,
    checkInMode,
    searchResults,
    recordBySubjectKey,
    queueKeys,
  ]);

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

  function recordRecentSearch(subject: UnifiedAttendanceSubject) {
    setRecentSearches((prev) => {
      const next = [
        subject,
        ...prev.filter((item) => item.subject_key !== subject.subject_key),
      ].slice(0, MAX_RECENT_SEARCHES);
      try {
        window.localStorage.setItem(
          RECENT_SEARCHES_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  function handleQueueFromSearch(subject: UnifiedAttendanceSubject) {
    if (!canCheckIn) return;
    recordRecentSearch(subject);
    if (recordBySubjectKey.has(subject.subject_key)) return;
    if (queueKeys.has(subject.subject_key)) {
      setIsSearchSheetOpen(false);
      setSearchQuery("");
      setBroaderSearchResults(null);
      return;
    }
    setQueue((prev) => [...prev, subject]);
    setIsSearchSheetOpen(false);
    setSearchQuery("");
    setBroaderSearchResults(null);
    toast.success(`${subject.name} added to queue.`);
  }

  const recentlyAddedRecords = React.useMemo(
    () => records.slice(0, MAX_RECENTLY_ADDED),
    [records]
  );

  async function handleMarkQueuePresent() {
    if (!activeEvent || queue.length === 0 || !canCheckIn) return;
    emitTutorialAction("att:mark_present");
    if (isSandboxMode) {
      const eventId = activeEvent.id;
      const created = queue.map((subj) =>
        markSandboxPresent(eventId, subj, "manual")
      );
      setRecords((prev) => [...created, ...prev]);
      setQueue([]);
      toast.success(
        `Tutorial Sandbox: Marked ${created.length} ${
          created.length === 1 ? "person" : "people"
        } present.`
      );
      return;
    }
    setIsSubmittingQueue(true);
    const subjectsToSync = [...queue];
    const eventId = activeEvent.id;
    const nowIso = new Date().toISOString();
    const optimisticRecords: AttendanceRecord[] = subjectsToSync.map(
      (subj, idx) => ({
        id: `optimistic-${Date.now()}-${idx}-${subj.subject_key}`,
        event_id: eventId,
        person_id: subj.person_id,
        profile_id: subj.profile_id,
        person_name: subj.name,
        level: subj.level,
        cross_zone: subj.cross_zone,
        engagement_stage: subj.engagement_stage,
        check_in_method: "manual",
        qr_token: null,
        checked_in_by: null,
        checked_in_at: nowIso,
      })
    );

    const optimisticIds = new Set(optimisticRecords.map((r) => r.id));

    // Optimistic UI update immediately
    setRecords((prev) => {
      const next = [...optimisticRecords, ...prev];
      void idbSetCache(`attendance:records:${eventId}`, next);
      return next;
    });
    setQueue([]);
    void idbSetAttendanceDraft(eventId, []);

    const addedCount = subjectsToSync.length;
    toast.success(
      `Marked ${addedCount} ${addedCount === 1 ? "person" : "people"} present.`
    );

    void runWithBackgroundSync({
      action: () =>
        markAttendanceBatchAction({
          eventId,
          subjects: subjectsToSync,
          method: "manual",
        }),
      offlineKind: "attendance_checkin",
      offlinePayload: {
        eventId,
        subjects: subjectsToSync,
        method: "manual",
      },
      onSynced: (serverRecords) => {
        setIsSubmittingQueue(false);
        setRecords((prev) => {
          const withoutOptimistic = prev.filter(
            (r) => !optimisticIds.has(r.id)
          );
          const existingIds = new Set(withoutOptimistic.map((r) => r.id));
          const fresh = serverRecords.filter((r) => !existingIds.has(r.id));
          const next = [...fresh, ...withoutOptimistic];
          void idbSetCache(`attendance:records:${eventId}`, next);
          return next;
        });
      },
      onQueuedOffline: () => {
        setIsSubmittingQueue(false);
        toast.info("Saved offline — will sync automatically when connected.");
      },
      onError: (msg) => {
        setIsSubmittingQueue(false);
        setRecords((prev) => prev.filter((r) => !optimisticIds.has(r.id)));
        toast.error(msg);
      },
    });
  }

  function handleRemoveRecordOptimistic(rec: AttendanceRecord) {
    if (!activeEvent || !canCheckIn) return;
    const eventId = activeEvent.id;
    if (isSandboxMode) {
      removeSandboxCheckIn(eventId, rec.id);
      setRecords((prev) => prev.filter((item) => item.id !== rec.id));
      return;
    }
    setRecords((prev) => {
      const next = prev.filter((item) => item.id !== rec.id);
      void idbSetCache(`attendance:records:${eventId}`, next);
      return next;
    });

    if (rec.id.startsWith("optimistic-")) {
      return;
    }

    void runWithBackgroundSync({
      action: () => removeAttendanceCheckInAction(rec.id),
      offlineKind: "attendance_remove",
      offlinePayload: { recordId: rec.id },
      onError: (msg) => {
        setRecords((prev) => [rec, ...prev]);
        toast.error(msg);
      },
    });
  }

  const levelBreakdown = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
      counts.set(lvl, 0);
    }
    for (const r of records) {
      const bucket = personalLevelToAttendanceBucket(r.level);
      if (bucket && counts.has(bucket)) {
        counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
      }
    }
    const maxCount = Math.max(1, ...Array.from(counts.values()));
    return ATTENDANCE_GATHERING_LEVELS.map((level) => {
      const count = counts.get(level) ?? 0;
      const pct = Math.round((count / maxCount) * 100);
      return { level, count, pct };
    });
  }, [records]);

  const specialEvents = specialEventsList;

  const openEvents = React.useMemo(
    () => events.filter((e) => e.status !== "Closed"),
    [events]
  );

  const hasAttendanceStarted = records.length > 0;

  const groupedPresentRecords = React.useMemo(() => {
    const levelMap = new Map<string, AttendanceRecord[]>();
    for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
      levelMap.set(lvl, []);
    }

    const unassigned: AttendanceRecord[] = [];
    for (const rec of records) {
      const bucket = personalLevelToAttendanceBucket(rec.level);
      if (!bucket) {
        unassigned.push(rec);
        continue;
      }
      const arr = levelMap.get(bucket);
      if (arr) arr.push(rec);
    }

    const ordered: Array<{
      level: (typeof ATTENDANCE_GATHERING_LEVELS)[number] | "Unassigned";
      items: AttendanceRecord[];
    }> = ATTENDANCE_GATHERING_LEVELS.map((level) => ({
      level,
      items: levelMap.get(level) ?? [],
    }));

    if (unassigned.length > 0) {
      ordered.push({ level: "Unassigned", items: unassigned });
    }

    return ordered;
  }, [records]);

  const groupedPresentForView = React.useMemo(() => {
    if (presentFilter === "all") {
      return groupedPresentRecords.filter((group) => group.items.length > 0);
    }
    return groupedPresentRecords.filter((group) => group.level === presentFilter);
  }, [groupedPresentRecords, presentFilter]);

  const presentFilterCount = React.useMemo(() => {
    if (presentFilter === "all") return records.length;
    const group = groupedPresentRecords.find((g) => g.level === presentFilter);
    return group?.items.length ?? 0;
  }, [presentFilter, groupedPresentRecords, records.length]);

  const presentFilters = React.useMemo(
    () =>
      PRESENT_FILTER_OPTIONS.map((option) => {
        if (option === "all") {
          return { option, label: "All", count: records.length };
        }
        const group = groupedPresentRecords.find((g) => g.level === option);
        return { option, label: option, count: group?.items.length ?? 0 };
      }),
    [groupedPresentRecords, records.length]
  );

  const searchExperienceContent = (
    <div className="space-y-3">
      <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
        <button
          type="button"
          data-tour="att-manual-search"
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
          onClick={() => {
            setIsSearchSheetOpen(false);
            setIsFullScreenQrOpen(true);
          }}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            checkInMode === "qr"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <QrCode className="h-3 w-3" />
          QR Scanner
        </button>
      </div>

      {checkInMode === "manual" ? (
        <>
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
                onChange={(e) => setIncludeMinisters(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border accent-primary"
              />
              Ministers
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={includeMembers}
                onChange={(e) => setIncludeMembers(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-border accent-primary"
              />
              Members
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Select
              value={crossZoneFilter}
              onValueChange={(val) => {
                setCrossZoneFilter(val);
                setBroaderSearchResults(null);
              }}
            >
              <SelectTrigger className="h-8 text-xs" aria-label="Cross Zone Filter">
                <SelectValue placeholder="All Zones" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Zones</SelectItem>
                {availableCrossZoneOptions.map((zone) => (
                  <SelectItem key={zone} value={zone}>
                    {zone}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={levelFilter}
              onValueChange={(val) => {
                setLevelFilter(val);
                setBroaderSearchResults(null);
              }}
            >
              <SelectTrigger className="h-8 text-xs" aria-label="Level Filter">
                <SelectValue placeholder="All Levels" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Levels</SelectItem>
                {ATTENDANCE_GATHERING_LEVELS.map((lvl) => (
                  <SelectItem key={lvl} value={lvl}>
                    {lvl}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              data-tour="att-search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length > 0) {
                  emitTutorialAction("att:search_person");
                }
                if (broaderSearchResults !== null) {
                  setBroaderSearchResults(null);
                }
              }}
              onKeyDown={(e) => {
                if (!searchResults.length) return;
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  const next = searchResults.findIndex((subject, idx) => {
                    if (idx <= activeSearchIndex) return false;
                    return !recordBySubjectKey.has(subject.subject_key);
                  });
                  if (next >= 0) setActiveSearchIndex(next);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  for (
                    let idx = activeSearchIndex - 1;
                    idx >= 0;
                    idx -= 1
                  ) {
                    if (
                      !recordBySubjectKey.has(searchResults[idx]!.subject_key)
                    ) {
                      setActiveSearchIndex(idx);
                      break;
                    }
                  }
                  return;
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  const selected = searchResults[activeSearchIndex];
                  if (!selected) return;
                  handleQueueFromSearch(selected);
                }
              }}
              placeholder="Search person by name..."
              className={searchQuery ? "pl-9 pr-9" : "pl-9"}
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setBroaderSearchResults(null);
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {!trimmedSearch ? (
            <div className="space-y-4">
              {recentlyAddedRecords.length === 0 &&
              recentSearches.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Type a name to search and select attendees.
                </p>
              ) : (
                <>
                  {recentSearches.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recent Searches
                      </p>
                      <div className="space-y-1">
                        {recentSearches.map((subject) => {
                          const isAlreadyPresent = recordBySubjectKey.has(
                            subject.subject_key
                          );
                          const isQueued = queueKeys.has(subject.subject_key);
                          return (
                            <button
                              key={`recent-search-${subject.subject_key}`}
                              type="button"
                              disabled={isAlreadyPresent || !canCheckIn}
                              onClick={() => handleQueueFromSearch(subject)}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
                                isAlreadyPresent
                                  ? "cursor-default border-emerald-500/30 bg-emerald-500/10"
                                  : isQueued
                                    ? "cursor-default border-primary bg-primary/10"
                                    : "cursor-pointer border-border bg-background hover:border-primary/50 hover:bg-accent/40"
                              )}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {subject.name}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {subject.level ?? "No Level"} &bull;{" "}
                                  {subject.cross_zone ?? "No Cross Zone"}
                                </p>
                              </div>
                              {isAlreadyPresent ? (
                                <Badge className="shrink-0 bg-emerald-500 text-white hover:bg-emerald-500">
                                  Present
                                </Badge>
                              ) : isQueued ? (
                                <Badge className="shrink-0">Queued</Badge>
                              ) : (
                                <span className="shrink-0 text-xs font-medium text-primary">
                                  Select
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {recentlyAddedRecords.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recently Added
                      </p>
                      <div className="space-y-1">
                        {recentlyAddedRecords.map((rec) => (
                          <div
                            key={`recent-added-${rec.id}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">
                                {rec.person_name}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {rec.level ?? "No Level"} &bull;{" "}
                                {rec.cross_zone ?? "No Cross Zone"}
                              </p>
                            </div>
                            <Badge className="shrink-0 bg-emerald-500 text-white hover:bg-emerald-500">
                              <Check className="mr-1 h-3 w-3" />
                              Present
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : isSearching ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching database...
            </div>
          ) : searchResults.length === 0 ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-xs text-muted-foreground">
                No matching people found for &ldquo;{trimmedSearch}&rdquo;.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {broaderSearchResults === null &&
                  preloadedSubjects.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleBroaderSupabaseSearch()}
                    >
                      <Search className="h-3.5 w-3.5" />
                      Search Database
                    </Button>
                  )}
                <Button type="button" size="sm" onClick={openQuickAddModal}>
                  <Plus className="h-4 w-4" />
                  Quick Add Visitor
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {searchResults.map((subject, idx) => {
                  const isAlreadyPresent = recordBySubjectKey.has(
                    subject.subject_key
                  );
                  const isQueued = queueKeys.has(subject.subject_key);
                  const isActive = idx === activeSearchIndex;

                  return (
                    <button
                      key={subject.subject_key}
                      type="button"
                      disabled={isAlreadyPresent || !canCheckIn}
                      onClick={() => handleQueueFromSearch(subject)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        isAlreadyPresent
                          ? "cursor-default border-emerald-500/30 bg-emerald-500/10"
                          : isQueued
                            ? "cursor-default border-primary bg-primary/10"
                            : "cursor-pointer border-border bg-background hover:border-primary/50 hover:bg-accent/40",
                        isActive && !isAlreadyPresent && "border-primary bg-primary/10"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {subject.name}
                        </p>
                        <div className="mt-0.5 grid grid-cols-1 gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                          <span className="truncate">
                            Level: {subject.level ?? "No Level"}
                          </span>
                          <span className="truncate">
                            Cross Zone: {subject.cross_zone ?? "No Cross Zone"}
                          </span>
                        </div>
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
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-muted-foreground">
                  {broaderSearchResults !== null
                    ? `${searchResults.length} from database`
                    : `${searchResults.length} instant local matches`}
                </span>
                <div className="flex items-center gap-2">
                  {broaderSearchResults === null &&
                    preloadedSubjects.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleBroaderSupabaseSearch()}
                      >
                        <Search className="h-3.5 w-3.5" />
                        Search Database
                      </Button>
                    )}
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
              </div>
            </div>
          )}
        </>
      ) : activeEvent ? (
        <QrScannerPanel
          eventId={activeEvent.id}
          records={records}
          subjectByKey={subjectByKey}
          pendingSyncCount={pendingSyncRecordsCount}
          disabled={isEventClosed || !canCheckIn}
          onOptimisticQrCheckIn={handleOptimisticQrCheckIn}
          onRecordSynced={(record) => {
            setRecords((prev) => {
              if (prev.some((r) => r.id === record.id)) return prev;
              const next = [record, ...prev];
              void idbSetCache(`attendance:records:${activeEvent.id}`, next);
              return next;
            });
          }}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-12 text-center">
          <QrCode className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm font-semibold">Select an Event</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Open an attendance event to start scanning QR cards.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Attendance
            </h1>
            <StartTourButton tourId="attendance" />
            {activeEvent && (
              <Badge
                variant={isEventClosed ? "secondary" : "success"}
                className="text-[11px] font-semibold"
              >
                {isEventClosed ? "Closed" : "Open"}
              </Badge>
            )}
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
          {activeEvent?.event_type === "special_event" && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {activeEvent.event_scope && (
                <Badge variant="outline" className="text-[11px]">
                  {activeEvent.event_scope}
                </Badge>
              )}
              {activeEvent.special_event_type && (
                <Badge variant="secondary" className="text-[11px]">
                  {activeEvent.special_event_type}
                </Badge>
              )}
              {activeEvent.event_owner && (
                <Badge variant="outline" className="text-[11px]">
                  Owner: {activeEvent.event_owner}
                </Badge>
              )}
              {activeEvent.is_archived && (
                <Badge
                  variant="outline"
                  className="border-border bg-muted text-[11px] text-muted-foreground"
                >
                  Archived
                </Badge>
              )}
            </div>
          )}
          {activeEvent && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
              <Badge variant="secondary">Present: {records.length}</Badge>
              <Badge
                variant="outline"
                className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              >
                Synced: {Math.max(0, records.length - pendingSyncRecordsCount)}
              </Badge>
              {pendingSyncRecordsCount > 0 && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                >
                  Pending: {pendingSyncRecordsCount}
                </Badge>
              )}
            </div>
          )}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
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
                    void handleOpenGathering(
                      activeEvent.level,
                      next,
                      activeEvent.gathering_type ?? null
                    );
                  }
                }}
                aria-label="Gathering Date"
                className="bg-transparent text-xs font-medium focus:outline-none"
              />
            </div>
          )}
          {activeEvent && canCheckIn && (
            <Button
              type="button"
              size="sm"
              data-tour="att-finish-btn"
              onClick={() => setIsFinishModalOpen(true)}
              className="hidden sm:inline-flex"
              title="Finish Attendance (Ctrl + Enter)"
            >
              <CheckCircle2 className="h-4 w-4" />
              Finish Attendance
            </Button>
          )}
          {activeEvent && isEventClosed && canReopen && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isReopeningEvent}
              onClick={() => void handleReopenEvent()}
            >
              {isReopeningEvent ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Reopen Event
            </Button>
          )}
          {!activeEvent && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void handleOpenHistoryModal(undefined)}
              title="Attendance Event History"
            >
              <History className="h-4 w-4" />
              History
            </Button>
          )}
          {!activeEvent && canManageClosed && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleOpenArchivedModal()}
            >
              <Archive className="h-4 w-4" />
              Archived
            </Button>
          )}
          {activeEvent && (
            <div className="relative ml-auto sm:ml-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIsEventMenuOpen((prev) => !prev)}
                aria-expanded={isEventMenuOpen}
                aria-label="Event Actions"
                title="Event Actions"
              >
                <MoreVertical className="h-4 w-4" />
                <span className="hidden sm:inline">Event Actions</span>
              </Button>
              {isEventMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsEventMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-1.5 w-48 rounded-xl border border-border bg-card p-1.5 shadow-lg">
                    {canCheckIn && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEventMenuOpen(false);
                          setIsFinishModalOpen(true);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-primary hover:bg-primary/10"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Finish Attendance
                      </button>
                    )}
                    {canCheckIn && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEventMenuOpen(false);
                          openEditEventModal();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-accent"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                        Edit Event
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsEventMenuOpen(false);
                        void handleOpenHistoryModal(activeEvent.id);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-accent"
                    >
                      <History className="h-3.5 w-3.5 text-muted-foreground" />
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEventMenuOpen(false);
                        setActiveEvent(null);
                        setQueue([]);
                        setSearchQuery("");
                        setIsSearchSheetOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-accent"
                    >
                      <ArrowLeft className="h-3.5 w-3.5 text-muted-foreground" />
                      Change Event
                    </button>
                    {(canCheckIn || (isEventClosed && canManageClosed)) && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEventMenuOpen(false);
                          setLifecycleReason("");
                          setLifecycleActionModal("archive");
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-destructive hover:bg-destructive/10"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archive Event
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* STEP 1: Select Event (Only 3 large cards; event options open in floating panel) */}
      {!activeEvent && !isLoadingSession && (
        <div className="space-y-6">
          <div
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
          {/* 1. Sunday Service (Primary) */}
          <button
            type="button"
            data-tour={
              isSandboxMode &&
              openEvents.some((e) => e.title.includes("Sunday Service Demo"))
                ? undefined
                : "att-event-cards"
            }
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
            onClick={() => {
              setGatheringModalStep("level");
              setSelectedGatheringType(null);
              setSelectionModalType("gathering");
            }}
            className="flex cursor-pointer flex-col justify-between rounded-2xl border border-border bg-card p-6 text-left shadow-xs transition-all hover:border-primary hover:bg-primary/5 hover:shadow-md"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <Sparkles className="h-5 w-5" />
              By Level
            </div>
            <div className="mt-4">
              <h2 className="text-xl font-bold">Gatherings</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Adult &amp; Young Adult, Singles, Youth, Bridging, Kids.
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

          {/* Open Attendance Shortcut */}
          {openEvents.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Open Attendance ({openEvents.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {openEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    data-tour={
                      isSandboxMode && ev.title.includes("Sunday Service Demo")
                        ? "att-event-cards"
                        : undefined
                    }
                    onClick={() => void handleResumeOpenEvent(ev)}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left shadow-xs transition-all hover:border-primary/50 hover:bg-primary/5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {ev.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {formatLongDate(ev.event_date)}
                      </p>
                    </div>
                    <Badge variant="success" className="shrink-0 text-[10px]">
                      Open
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          )}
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
        <div className={cn("space-y-6", canCheckIn && "pb-44 sm:pb-0")}>
          {isEventClosed && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Lock className="h-4 w-4 shrink-0" />
                <span>
                  This attendance event is <strong className="text-foreground">Closed</strong>.
                  {canReopen
                    ? " You can reopen it to resume recording."
                    : " Only an Admin or Pastor can reopen it."}
                </span>
              </div>
              {canReopen && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isReopeningEvent}
                  onClick={() => void handleReopenEvent()}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reopen Event
                </Button>
              )}
            </div>
          )}
          {/* Focused Attendance Action Hierarchy */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {canCheckIn && (
              <Button
                type="button"
                size="lg"
                data-tour="att-qr-mode"
                onClick={() => setIsFullScreenQrOpen(true)}
                className="h-12 w-full gap-2 text-sm font-semibold shadow-sm sm:w-auto sm:min-w-[240px]"
              >
                <QrCode className="h-5 w-5" />
                Start QR Scanner
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => setIsPresentSheetOpen(true)}
              className="h-11 w-full gap-1.5 sm:h-12 sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Present Today ({records.length})
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Attendance Queue */}
            <div className="space-y-4 lg:col-span-12">
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold tabular-nums">
                      Selected ({queue.length})
                    </CardTitle>
                    <div className="flex items-center gap-1.5">
                      {canCheckIn && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-tour="att-search-btn"
                          className="hidden h-8 sm:inline-flex"
                          onClick={() => {
                            emitTutorialAction("att:open_search");
                            setCheckInMode("manual");
                            setIsSearchSheetOpen(true);
                          }}
                        >
                          <Search className="h-3.5 w-3.5" />
                          Search Person
                        </Button>
                      )}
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
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  {queue.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border py-5 text-center text-xs text-muted-foreground">
                      Use Search Person to add attendees to the queue.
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
                        data-tour="att-mark-present"
                        className="hidden w-full sm:inline-flex"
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
          </div>
        </div>
      )}

      {/* Present Today Modal for Tablet/Desktop (>=768px) */}
      {activeEvent && !isLoadingSession && !isMobileSearchUi && (
        <Dialog open={isPresentSheetOpen} onOpenChange={setIsPresentSheetOpen}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-150 p-6 lg:max-w-190">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Present Today ({records.length})
              </DialogTitle>
              <DialogDescription>
                Filter by Church Level and expand groups to inspect checked-in
                attendees.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {presentFilters.map(({ option, label, count }) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setPresentFilter(option)}
                    className={cn(
                      "cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      presentFilter === option
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-muted/20 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    )}
                  >
                    {label} ({count})
                  </button>
                ))}
              </div>

              <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
                {groupedPresentForView.length === 0 ||
                (presentFilter !== "all" &&
                  groupedPresentForView.every((g) => g.items.length === 0)) ? (
                  <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                    No present records for this filter.
                  </p>
                ) : presentFilter !== "all" ? (
                  <div className="space-y-1.5">
                    {groupedPresentForView.flatMap((group) =>
                      group.items.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {rec.person_name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {rec.cross_zone ?? "No Cross Zone"}
                            </p>
                          </div>
                          {canCheckIn && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                              onClick={() => handleRemoveRecordOptimistic(rec)}
                              aria-label={`Remove ${rec.person_name}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  groupedPresentForView.map((group) => {
                    const isOpen = desktopExpandedGroups[group.level] ?? true;
                    return (
                      <div
                        key={group.level}
                        className="rounded-lg border border-border"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setDesktopExpandedGroups((prev) => ({
                              ...prev,
                              [group.level]: !isOpen,
                            }))
                          }
                          className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left"
                        >
                          <span className="text-sm font-semibold">
                            {group.level} ({group.items.length})
                          </span>
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronUp className="h-4 w-4 rotate-180 text-muted-foreground" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="space-y-1 border-t border-border p-2">
                            {group.items.map((rec) => (
                              <div
                                key={rec.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">
                                    {rec.person_name}
                                  </p>
                                  <p className="truncate text-[11px] text-muted-foreground">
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
                                      handleRemoveRecordOptimistic(rec)
                                    }
                                    aria-label={`Remove ${rec.person_name}`}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Showing {presentFilterCount} of {records.length} present.
              </p>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Present Today Bottom Sheet for Mobile (<768px) */}
      {activeEvent &&
        !isLoadingSession &&
        isMobileSearchUi &&
        isPresentSheetOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setIsPresentSheetOpen(false)}
            />
            <div className="fixed inset-x-0 bottom-0 z-50 h-[78dvh] max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  Present Today ({records.length})
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsPresentSheetOpen(false)}
                  aria-label="Close present today panel"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-3">
                <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
                  {presentFilters.map(({ option, label, count }) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setPresentFilter(option)}
                      className={cn(
                        "shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        presentFilter === option
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/20 text-muted-foreground"
                      )}
                    >
                      {label} ({count})
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {groupedPresentForView.length === 0 ||
                  (presentFilter !== "all" &&
                    groupedPresentForView.every((g) => g.items.length === 0)) ? (
                    <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                      No present records for this filter.
                    </p>
                  ) : presentFilter !== "all" ? (
                    <div className="space-y-1.5">
                      {groupedPresentForView.flatMap((group) =>
                        group.items.map((rec) => (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {rec.person_name}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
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
                                  handleRemoveRecordOptimistic(rec)
                                }
                                aria-label={`Remove ${rec.person_name}`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  ) : (
                    groupedPresentForView.map((group) => {
                      const isOpen =
                        mobileExpandedGroups[group.level] ?? false;
                      return (
                        <div
                          key={group.level}
                          className="rounded-lg border border-border"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setMobileExpandedGroups((prev) => ({
                                ...prev,
                                [group.level]: !isOpen,
                              }))
                            }
                            className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left"
                          >
                            <span className="text-sm font-semibold">
                              {group.level} ({group.items.length})
                            </span>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronUp className="h-4 w-4 rotate-180 text-muted-foreground" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="space-y-1 border-t border-border p-2">
                              {group.items.map((rec) => (
                                <div
                                  key={rec.id}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">
                                      {rec.person_name}
                                    </p>
                                    <p className="truncate text-[11px] text-muted-foreground">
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
                                        handleRemoveRecordOptimistic(rec)
                                      }
                                      aria-label={`Remove ${rec.person_name}`}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Showing {presentFilterCount} of {records.length} present.
                </p>
              </div>
            </div>
          </div>
        )}

      {/* Search Person Modal for Tablet/Desktop (>=768px) */}
      {activeEvent && !isLoadingSession && canCheckIn && !isMobileSearchUi && (
        <Dialog open={isSearchSheetOpen} onOpenChange={setIsSearchSheetOpen}>
          <DialogContent className="w-[calc(100%-2rem)] max-w-150 p-6 lg:max-w-190">
            <DialogHeader>
              <DialogTitle>Search Person</DialogTitle>
              <DialogDescription>
                Find attendees quickly and add them to the selected queue.
              </DialogDescription>
            </DialogHeader>
            {searchExperienceContent}
          </DialogContent>
        </Dialog>
      )}

      {/* Search Person Bottom Sheet for Mobile (<768px) */}
      {activeEvent &&
        !isLoadingSession &&
        canCheckIn &&
        isMobileSearchUi &&
        isSearchSheetOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setIsSearchSheetOpen(false)}
            />
            <div className="fixed inset-x-0 bottom-0 z-50 h-[78dvh] max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-semibold">Search Person</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsSearchSheetOpen(false)}
                  aria-label="Close search panel"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {searchExperienceContent}
            </div>
          </div>
        )}

      {/* Floating Event Selection Panel (Mobile Bottom Sheet / Desktop Modal) */}
      {selectionModalType && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setSelectionModalType(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              selectionModalType === "sunday_service"
                ? "Sunday Service Date"
                : selectionModalType === "gathering"
                  ? "Choose Gathering"
                  : "Special Events"
            }
            className={cn(
              "fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border",
              selectionModalType === "special_event"
                ? "sm:max-w-2xl"
                : "sm:max-w-md"
            )}
          >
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

            {selectionModalType === "gathering" && (() => {
              const subTypes =
                GATHERING_TYPES_BY_LEVEL[
                  selectedGatheringLevel as AttendanceLevelBucket
                ];
              const showTypeStep =
                gatheringModalStep === "type" && subTypes && subTypes.length > 0;

              if (showTypeStep) {
                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                          {selectedGatheringLevel} Ministry
                        </p>
                        <Label className="text-xs text-muted-foreground">
                          Choose Gathering Type
                        </Label>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setGatheringModalStep("level")}
                      >
                        <ArrowLeft className="mr-1 h-3 w-3" />
                        Back
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      {subTypes.map((gt) => {
                        const selected = selectedGatheringType === gt;
                        return (
                          <button
                            key={gt}
                            type="button"
                            onClick={() => setSelectedGatheringType(gt)}
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                              selected
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border bg-background hover:border-primary/40"
                            )}
                          >
                            <span>{gt}</span>
                            {selected && <Check className="h-4 w-4" />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="gathering-type-date" className="text-xs">
                        Date
                      </Label>
                      <Input
                        id="gathering-type-date"
                        type="date"
                        value={gatheringDate}
                        onChange={(e) => setGatheringDate(e.target.value)}
                      />
                    </div>

                    <Button
                      type="button"
                      className="w-full"
                      disabled={!selectedGatheringType}
                      onClick={() =>
                        void handleOpenGathering(
                          selectedGatheringLevel,
                          gatheringDate,
                          selectedGatheringType
                        )
                      }
                    >
                      Continue
                    </Button>
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Choose Gathering</Label>
                    <div className="grid grid-cols-1 gap-1.5">
                      {ATTENDANCE_GATHERING_LEVELS.map((lvl) => {
                        const selected = selectedGatheringLevel === lvl;
                        const hasSubTypes = Boolean(
                          GATHERING_TYPES_BY_LEVEL[lvl]?.length
                        );
                        return (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => {
                              setSelectedGatheringLevel(lvl);
                              if (hasSubTypes) {
                                setSelectedGatheringType(
                                  GATHERING_TYPES_BY_LEVEL[lvl]![0]
                                );
                                setGatheringModalStep("type");
                              } else {
                                setSelectedGatheringType(null);
                              }
                            }}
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
                    onClick={() => {
                      const nextSubTypes =
                        GATHERING_TYPES_BY_LEVEL[
                          selectedGatheringLevel as AttendanceLevelBucket
                        ];
                      if (nextSubTypes && nextSubTypes.length > 0) {
                        setSelectedGatheringType(nextSubTypes[0]);
                        setGatheringModalStep("type");
                        return;
                      }
                      void handleOpenGathering(
                        selectedGatheringLevel,
                        gatheringDate,
                        null
                      );
                    }}
                  >
                    Continue
                  </Button>
                </div>
              );
            })()}

            {selectionModalType === "special_event" && (
              <SpecialEventsSelector
                events={specialEvents}
                canCreate={canCreateSpecial}
                onSelect={(ev) => void handleSelectSpecialEvent(ev)}
                onOpenCreate={() => {
                  setSelectionModalType(null);
                  setIsCreateSpecialOpen(true);
                }}
                formatLongDate={formatLongDate}
              />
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

      {/* Create Special Event Dialog */}
      <CreateSpecialEventModal
        key={isCreateSpecialOpen ? "open" : "closed"}
        open={isCreateSpecialOpen}
        onOpenChange={setIsCreateSpecialOpen}
        initialDate={initialDate}
        churches={churches}
        crossZones={crossZones}
        userRole={userRole}
        assignedCrossZone={assignedCrossZone}
        assignedMinistry={assignedMinistry}
        assignedLevel={assignedLevel}
        isSubmitting={isCreatingSpecial}
        onSubmit={(values) => handleCreateSpecialEvent(values, false)}
      />

      {/* Finish Attendance Confirmation Summary Modal */}
      <Dialog open={isFinishModalOpen} onOpenChange={setIsFinishModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Finish Attendance</DialogTitle>
            <DialogDescription>
              {activeEvent?.title} &bull;{" "}
              {activeEvent ? formatLongDate(activeEvent.event_date) : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <span className="text-sm font-medium">Present</span>
              <span className="text-2xl font-bold tabular-nums text-primary">
                {records.length}
              </span>
            </div>

            <div className="divide-y divide-border rounded-xl border border-border">
              {levelBreakdown.map((item) => (
                <div
                  key={item.level}
                  className="flex items-center justify-between px-4 py-2.5 text-sm"
                >
                  <span className="text-muted-foreground">{item.level}</span>
                  <span className="font-semibold tabular-nums">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>

            <p className="text-xs text-muted-foreground">
              Closing this event will lock attendance check-ins. Only an Admin
              or Pastor can reopen it.
            </p>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFinishModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isFinishingEvent}
                onClick={() => void handleFinishAttendance()}
              >
                {isFinishingEvent && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Confirm &amp; Finish
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mobile Sticky Actions during active Open attendance recording */}
      {activeEvent && !isLoadingSession && canCheckIn && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card sm:hidden">
          <div className="px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                className="w-full"
                disabled={isSubmittingQueue || queue.length === 0}
                onClick={() => void handleMarkQueuePresent()}
              >
                {isSubmittingQueue ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Mark Present ({queue.length})
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setCheckInMode("manual");
                  setIsSearchSheetOpen(true);
                }}
              >
                <Search className="h-4 w-4" />
                Search Person
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Protection Dialog */}
      <Dialog
        open={Boolean(duplicatePrompt)}
        onOpenChange={(open) => {
          if (!open) setDuplicatePrompt(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Attendance Event Already Exists</DialogTitle>
            <DialogDescription>
              A matching event is already recorded for this date and level.
            </DialogDescription>
          </DialogHeader>
          {duplicatePrompt && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{duplicatePrompt.existing.title}</p>
                <p className="text-xs text-muted-foreground">
                  {formatLongDate(duplicatePrompt.existing.event_date)} &bull;{" "}
                  {duplicatePrompt.existing.status}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const p = duplicatePrompt.pending;
                    setDuplicatePrompt(null);
                    if (p.kind === "special") {
                      setIsCreateSpecialOpen(false);
                      void createSpecialEventAction({
                        title: p.title,
                        specialEventType: p.specialEventType,
                        eventScope: p.eventScope,
                        eventOwner: p.eventOwner || null,
                        eventDate: p.eventDate,
                        status: p.status,
                        forceCreate: true,
                      }).then(async (res) => {
                        if (res.success && res.data) {
                          if (!res.data.is_archived) {
                            setEvents((prev) => [res.data!, ...prev]);
                          }
                          setSpecialEventsList((prev) => [res.data!, ...prev]);
                          if (!res.data.is_archived) {
                            await handleSelectSpecialEvent(res.data);
                          }
                        } else {
                          toast.error(res.error ?? "Failed to create event.");
                        }
                      });
                    } else if (p.eventType === "sunday_service") {
                      void handleOpenSundayService(p.eventDate, true);
                    } else if (p.eventType === "gathering" && p.level) {
                      void handleOpenGathering(
                        p.level,
                        p.eventDate,
                        p.gatheringType,
                        true
                      );
                    }
                  }}
                >
                  Create Anyway
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const existing = duplicatePrompt.existing;
                    setDuplicatePrompt(null);
                    void handleResumeOpenEvent(existing);
                  }}
                >
                  Open Existing
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Attendance Event Modal */}
      <Dialog open={isEditEventOpen} onOpenChange={setIsEditEventOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Attendance Event</DialogTitle>
            <DialogDescription>
              Correct event name, date, or event type.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEditEvent} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-ev-title" className="text-xs">
                Event Name
              </Label>
              <Input
                id="edit-ev-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-ev-type" className="text-xs">
                  Event Type
                </Label>
                <Select
                  value={editEventType}
                  onValueChange={(val) =>
                    setEditEventType(val as AttendanceEventType)
                  }
                >
                  <SelectTrigger id="edit-ev-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sunday_service">
                      Sunday Service
                    </SelectItem>
                    <SelectItem value="gathering">Gathering</SelectItem>
                    <SelectItem value="special_event">Special Event</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-ev-date" className="text-xs">
                  Date
                </Label>
                <Input
                  id="edit-ev-date"
                  type="date"
                  value={editEventDate}
                  onChange={(e) => setEditEventDate(e.target.value)}
                  required
                />
              </div>
            </div>

            {editEventType === "gathering" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-ev-level" className="text-xs">
                    Level
                  </Label>
                  <Select
                    value={editLevel || ATTENDANCE_GATHERING_LEVELS[0]}
                    onValueChange={(val) => {
                      setEditLevel(val);
                      setEditGatheringType("");
                    }}
                  >
                    <SelectTrigger id="edit-ev-level">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ATTENDANCE_GATHERING_LEVELS.map((lvl) => (
                        <SelectItem key={lvl} value={lvl}>
                          {lvl}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {GATHERING_TYPES_BY_LEVEL[
                  editLevel as AttendanceLevelBucket
                ] && (
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-ev-gt" className="text-xs">
                      Gathering Type
                    </Label>
                    <Select
                      value={editGatheringType || "__none__"}
                      onValueChange={(val) =>
                        setEditGatheringType(val === "__none__" ? "" : val)
                      }
                    >
                      <SelectTrigger id="edit-ev-gt">
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">None</SelectItem>
                        {GATHERING_TYPES_BY_LEVEL[
                          editLevel as AttendanceLevelBucket
                        ]!.map((gt) => (
                          <SelectItem key={gt} value={gt}>
                            {gt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {editEventType === "special_event" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-ev-scope" className="text-xs">
                      Scope
                    </Label>
                    <Select
                      value={editEventScope}
                      onValueChange={(val) =>
                        setEditEventScope(val as SpecialEventScope)
                      }
                    >
                      <SelectTrigger id="edit-ev-scope">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SPECIAL_EVENT_SCOPES.map((scope) => (
                          <SelectItem key={scope} value={scope}>
                            {scope}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-ev-special-type" className="text-xs">
                      Special Event Type
                    </Label>
                    <Select
                      value={
                        SPECIAL_EVENT_TYPES.includes(
                          editSpecialEventType as (typeof SPECIAL_EVENT_TYPES)[number]
                        )
                          ? editSpecialEventType
                          : "Other"
                      }
                      onValueChange={(val) =>
                        setEditSpecialEventType(val === "Other" ? "" : val)
                      }
                    >
                      <SelectTrigger id="edit-ev-special-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SPECIAL_EVENT_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-ev-owner" className="text-xs">
                    Owner
                  </Label>
                  <Input
                    id="edit-ev-owner"
                    value={editEventOwner}
                    onChange={(e) => setEditEventOwner(e.target.value)}
                    placeholder="e.g. All Churches, GGM Towerville, Bethel, Youth"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="edit-ev-reason" className="text-xs">
                Reason (Optional)
              </Label>
              <Input
                id="edit-ev-reason"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g. Wrong date selected"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditEventOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingEdit}>
                {isSavingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Archive / Delete Event Modal */}
      <Dialog
        open={Boolean(lifecycleActionModal)}
        onOpenChange={(open) => {
          if (!open) setLifecycleActionModal(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {lifecycleActionModal === "delete"
                ? "Delete Attendance Event"
                : "Archive Attendance Event"}
            </DialogTitle>
            <DialogDescription>
              {activeEvent?.title} &bull;{" "}
              {activeEvent ? formatLongDate(activeEvent.event_date) : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={
                  lifecycleActionModal === "archive" ? "default" : "outline"
                }
                onClick={() => setLifecycleActionModal("archive")}
              >
                <Archive className="h-3.5 w-3.5" />
                Archive (Preferred)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  lifecycleActionModal === "delete" ? "destructive" : "outline"
                }
                disabled={isEventClosed && records.length > 0}
                onClick={() => setLifecycleActionModal("delete")}
                title={
                  isEventClosed && records.length > 0
                    ? "Closed events with attendance records cannot be deleted"
                    : "Permanently delete event"
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Permanently
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              {lifecycleActionModal === "archive"
                ? "Archiving hides this event from normal views and excludes it from reports. Admins and Pastors can restore it anytime."
                : "Deleting permanently removes this event. Only events with no attendance records or still Open can be deleted."}
            </p>

            <div className="space-y-1.5">
              <Label htmlFor="lifecycle-reason" className="text-xs">
                Reason (Optional)
              </Label>
              <Input
                id="lifecycle-reason"
                value={lifecycleReason}
                onChange={(e) => setLifecycleReason(e.target.value)}
                placeholder="e.g. Duplicate event, test event, wrong date"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setLifecycleActionModal(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant={
                  lifecycleActionModal === "delete" ? "destructive" : "default"
                }
                disabled={isRunningLifecycle}
                onClick={() => void handleConfirmLifecycleAction()}
              >
                {isRunningLifecycle && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {lifecycleActionModal === "delete"
                  ? "Confirm Delete"
                  : "Confirm Archive"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Archived Events Modal (Admin / Pastor) */}
      <Dialog open={isArchivedModalOpen} onOpenChange={setIsArchivedModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Archived Attendance Events</DialogTitle>
            <DialogDescription>
              Archived events are hidden from normal views and excluded from
              reports.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {isLoadingArchived ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading archived events...
              </div>
            ) : archivedEvents.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                No archived attendance events.
              </p>
            ) : (
              archivedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{ev.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatLongDate(ev.event_date)} &bull; {ev.status}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleRestoreArchivedEvent(ev)}
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    Restore
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Attendance Event History Modal */}
      <Dialog open={isHistoryModalOpen} onOpenChange={setIsHistoryModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Attendance Event History</DialogTitle>
            <DialogDescription>
              {activeEvent
                ? `Lifecycle log for ${activeEvent.title}`
                : "Recent lifecycle actions across attendance events."}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {isLoadingHistory ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading history...
              </div>
            ) : historyItems.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                No history entries recorded yet.
              </p>
            ) : (
              historyItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border bg-muted/20 px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {item.event_title}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {item.action}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    By {item.performed_by_name} &bull;{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                  {item.reason && (
                    <p className="mt-1 text-foreground">Reason: {item.reason}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {isFullScreenQrOpen && activeEvent && (
        <QrScannerPanel
          fullScreen
          autoStart
          eventId={activeEvent.id}
          eventTitle={activeEvent.title}
          eventDate={formatLongDate(activeEvent.event_date)}
          records={records}
          subjectByKey={subjectByKey}
          pendingSyncCount={pendingSyncRecordsCount}
          isOnline={isOnline}
          disabled={isEventClosed || !canCheckIn}
          onClose={() => setIsFullScreenQrOpen(false)}
          onSwitchToManual={() => {
            setIsFullScreenQrOpen(false);
            setCheckInMode("manual");
            setIsSearchSheetOpen(true);
          }}
          onOptimisticQrCheckIn={handleOptimisticQrCheckIn}
          onRecordSynced={(record) => {
            setRecords((prev) => {
              if (prev.some((r) => r.id === record.id)) return prev;
              const next = [record, ...prev];
              void idbSetCache(`attendance:records:${activeEvent.id}`, next);
              return next;
            });
          }}
        />
      )}
    </div>
  );
}
