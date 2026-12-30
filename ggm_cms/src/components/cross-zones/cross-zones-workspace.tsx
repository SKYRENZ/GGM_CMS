"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Database,
  Download,
  Footprints,
  Lock,
  MoreVertical,
  NotebookPen,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { CrossZoneNav } from "@/components/cross-zones/cross-zone-nav";
import { ChurchManagementModal } from "@/components/cross-zones/church-management-modal";
import { PeopleTable } from "@/components/cross-zones/people-table";
import { ActionStepsTab } from "@/components/cross-zones/action-steps-tab";
import { MonthlySummaryTab } from "@/components/cross-zones/monthly-summary-tab";
import { PersonFormModal } from "@/components/cross-zones/person-form-modal";
import { ViewPersonModal } from "@/components/cross-zones/view-person-modal";
import { DeletePersonDialog } from "@/components/cross-zones/delete-person-dialog";
import { ManageProgressModal } from "@/components/cross-zones/manage-progress-modal";
import { StartTourButton } from "@/components/tutorials/start-tour-button";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
import {
  ListFooterControls,
  ListScrollViewport,
} from "@/components/ui/list-container";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import {
  useListPreferences,
  type ListDisplayMode,
  type PageSizeOption,
} from "@/hooks/use-list-preferences";
import {
  ACTION_STEPS,
  LEVELS,
  STATUSES,
  type ActionStep,
  type CrossZone,
  type Level,
  type Person,
  type PersonStatus,
  type SatelliteChurchWithZones,
} from "@/types/people";
import type { UserRole } from "@/types/auth";
import {
  canBulkImport,
  canCustomExport,
  canEditPeopleRecord,
  canManageChurches,
  canModifyRecords,
} from "@/lib/auth/permissions";
import {
  fetchChurchesWithZonesAction,
  fetchPeopleAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { IDB_CACHE_KEYS, idbGetCache, idbSetCache } from "@/lib/offline/idb";
import { recordCacheAccess, trackClientQuery } from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";

interface CrossZonesWorkspaceProps {
  userRole: UserRole;
  assignedCrossZone: CrossZone;
  assignedLevel: Level | null;
  initialZone: CrossZone;
  initialChurches: SatelliteChurchWithZones[];
  initialPeople: Person[];
  initialTotalCount: number;
  initialCounts: Record<CrossZone, number>;
}

export function CrossZonesWorkspace({
  userRole,
  assignedCrossZone,
  assignedLevel,
  initialZone,
  initialChurches,
  initialPeople,
  initialTotalCount,
  initialCounts,
}: CrossZonesWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [churches, setChurches] =
    React.useState<SatelliteChurchWithZones[]>(initialChurches);
  const [isChurchManagementOpen, setIsChurchManagementOpen] =
    React.useState(false);
  const [selectedZone, setSelectedZone] =
    React.useState<CrossZone>(initialZone);

  const initialTabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = React.useState<
    "database" | "action-steps" | "monthly-summary"
  >(
    initialTabParam === "action-steps" || initialTabParam === "monthly-summary"
      ? initialTabParam
      : "database"
  );

  function handleSelectTab(
    tab: "database" | "action-steps" | "monthly-summary"
  ) {
    setActiveTab(tab);
    if (tab === "action-steps") {
      emitTutorialAction("cz:record_action_step");
    } else if (tab === "monthly-summary") {
      emitTutorialAction("cz:submit_monthly_summary");
    }
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/cross-zones?${params.toString()}`, { scroll: false });
  }
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [levelFilter, setLevelFilter] = React.useState<Level | "all">("all");
  const [statusFilter, setStatusFilter] = React.useState<PersonStatus | "all">(
    "all"
  );
  const [actionStepFilter, setActionStepFilter] = React.useState<
    ActionStep | "all"
  >("all");

  // Mobile Filter Bottom Sheet draft states
  const [isFilterSheetOpen, setIsFilterSheetOpen] = React.useState(false);
  const [draftLevel, setDraftLevel] = React.useState<Level | "all">("all");
  const [draftStatus, setDraftStatus] = React.useState<PersonStatus | "all">(
    "all"
  );
  const [draftActionStep, setDraftActionStep] = React.useState<
    ActionStep | "all"
  >("all");

  // Mobile More Actions menu
  const [isMoreMenuOpen, setIsMoreMenuOpen] = React.useState(false);

  const { isSandboxMode, sandboxPeople } = useTutorial();
  const { preferences, updatePreferences } = useListPreferences();
  const [currentPage, setCurrentPage] = React.useState(1);
  const [people, setPeople] = React.useState<Person[]>(initialPeople);
  const [totalCount, setTotalCount] = React.useState<number>(initialTotalCount);
  const [counts, setCounts] =
    React.useState<Record<CrossZone, number>>(initialCounts);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const hasSkippedInitialFetch = React.useRef(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Modal states
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingPerson, setEditingPerson] = React.useState<Person | null>(null);
  const [viewingPerson, setViewingPerson] = React.useState<Person | null>(null);
  const [deletingPerson, setDeletingPerson] = React.useState<Person | null>(
    null
  );
  const [managingProgressPerson, setManagingProgressPerson] =
    React.useState<Person | null>(null);
  const canManageProgress = canModifyRecords(userRole);
  const progressZoneOptions = React.useMemo(
    () => churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
    [churches]
  );

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setCurrentPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const effectiveLimit =
    preferences.mode === "infinite" ? 10 : preferences.pageSize;
  const effectiveOffset =
    preferences.mode === "infinite" ? 0 : (currentPage - 1) * preferences.pageSize;

  const loadPeople = React.useCallback(async () => {
    if (isSandboxMode) {
      setIsLoading(false);
      return;
    }
    const cacheKey = IDB_CACHE_KEYS.people(
      `${selectedZone}:${debouncedSearch}:${levelFilter}:${statusFilter}:${actionStepFilter}:${effectiveLimit}:${effectiveOffset}`
    );
    const cached = await idbGetCache<{
      people: Person[];
      totalCount: number;
      counts: Record<CrossZone, number>;
    }>(cacheKey);
    if (cached?.data) {
      recordCacheAccess(true, "cross-zones:people");
      setPeople(cached.data.people);
      setTotalCount(cached.data.totalCount);
      setCounts(cached.data.counts);
      setIsLoading(false);
    } else {
      recordCacheAccess(false, "cross-zones:people");
      setIsLoading(true);
    }
    setErrorMessage(null);

    const result = await trackClientQuery(
      "cross-zones:fetchPeople",
      () =>
        fetchPeopleAction({
          cross_zone: selectedZone,
          search: debouncedSearch,
          level: levelFilter,
          status: statusFilter,
          action_step: actionStepFilter,
          limit: effectiveLimit,
          offset: effectiveOffset,
        }),
      { supabaseCalls: 2 }
    );

    if (!result.success || !result.data) {
      const msg = result.error ?? "Failed to fetch Cross Zone records.";
      setErrorMessage(msg);
      toast.error(msg);
      setIsLoading(false);
      return;
    }

    setPeople(result.data.people);
    setTotalCount(result.data.totalCount);
    setCounts(result.data.counts);
    setIsLoading(false);
    void idbSetCache(cacheKey, {
      people: result.data.people,
      totalCount: result.data.totalCount,
      counts: result.data.counts,
    });
  }, [
    isSandboxMode,
    selectedZone,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
    effectiveLimit,
    effectiveOffset,
  ]);

  React.useEffect(() => {
    if (isSandboxMode) return;
    if (!hasSkippedInitialFetch.current) {
      hasSkippedInitialFetch.current = true;
      const initialCacheKey = IDB_CACHE_KEYS.people(
        `${initialZone}:${debouncedSearch}:${levelFilter}:${statusFilter}:${actionStepFilter}:${effectiveLimit}:${effectiveOffset}`
      );
      void idbSetCache(initialCacheKey, {
        people: initialPeople,
        totalCount: initialTotalCount,
        counts: initialCounts,
      });
      return;
    }

    let cancelled = false;

    async function run() {
      const cacheKey = IDB_CACHE_KEYS.people(
        `${selectedZone}:${debouncedSearch}:${levelFilter}:${statusFilter}:${actionStepFilter}:${effectiveLimit}:${effectiveOffset}`
      );
      const cached = await idbGetCache<{
        people: Person[];
        totalCount: number;
        counts: Record<CrossZone, number>;
      }>(cacheKey);
      if (cancelled) return;

      if (cached?.data) {
        recordCacheAccess(true, "cross-zones:people");
        setErrorMessage(null);
        setPeople(cached.data.people);
        setTotalCount(cached.data.totalCount);
        setCounts(cached.data.counts);
        setIsLoading(false);
        const ageMs = Date.now() - cached.updatedAt;
        if (ageMs < 5 * 60_000) {
          return;
        }
      } else {
        recordCacheAccess(false, "cross-zones:people");
        setIsLoading(true);
      }

      const result = await trackClientQuery(
        "cross-zones:fetchPeople",
        () =>
          fetchPeopleAction({
            cross_zone: selectedZone,
            search: debouncedSearch,
            level: levelFilter,
            status: statusFilter,
            action_step: actionStepFilter,
            limit: effectiveLimit,
            offset: effectiveOffset,
          }),
        { supabaseCalls: 2 }
      );

      if (cancelled) return;

      if (!result.success || !result.data) {
        const msg = result.error ?? "Failed to fetch Cross Zone records.";
        setErrorMessage(msg);
        toast.error(msg);
        setIsLoading(false);
        return;
      }

      setErrorMessage(null);
      setPeople(result.data.people);
      setTotalCount(result.data.totalCount);
      setCounts(result.data.counts);
      setIsLoading(false);
      void idbSetCache(cacheKey, {
        people: result.data.people,
        totalCount: result.data.totalCount,
        counts: result.data.counts,
      });
    }

    run();

    return () => {
      cancelled = true;
    };
  }, [
    selectedZone,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
    effectiveLimit,
    effectiveOffset,
  ]);

  const hasMoreInfinite =
    preferences.mode === "infinite" && people.length < totalCount;

  const handleLoadMore = React.useCallback(async () => {
    if (isLoadingMore || isLoading || !hasMoreInfinite) return;
    setIsLoadingMore(true);

    const result = await fetchPeopleAction({
      cross_zone: selectedZone,
      search: debouncedSearch,
      level: levelFilter,
      status: statusFilter,
      action_step: actionStepFilter,
      limit: 10,
      offset: people.length,
    });

    if (!result.success || !result.data) {
      toast.error(result.error ?? "Failed to load more records.");
      setIsLoadingMore(false);
      return;
    }

    const nextBatch = result.data.people;
    setPeople((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const uniqueNew = nextBatch.filter((p) => !existingIds.has(p.id));
      return [...prev, ...uniqueNew];
    });
    setTotalCount(result.data.totalCount);
    setCounts(result.data.counts);
    setIsLoadingMore(false);
  }, [
    isLoadingMore,
    isLoading,
    hasMoreInfinite,
    selectedZone,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
    people.length,
  ]);

  function handleSelectZone(zone: CrossZone) {
    setSelectedZone(zone);
    emitTutorialAction("cz:open_zone");
    setCurrentPage(1);
    const params = new URLSearchParams(searchParams.toString());
    params.set("zone", zone);
    router.replace(`/cross-zones?${params.toString()}`, { scroll: false });
  }

  function handleResetFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setLevelFilter("all");
    setStatusFilter("all");
    setActionStepFilter("all");
    setCurrentPage(1);
  }

  function handleModeChange(nextMode: ListDisplayMode) {
    if (nextMode === preferences.mode) return;
    updatePreferences({ mode: nextMode });
    setCurrentPage(1);
  }

  function handlePageSizeChange(nextSize: PageSizeOption) {
    updatePreferences({ pageSize: nextSize });
    setCurrentPage(1);
  }

  function openMobileFilterSheet() {
    setDraftLevel(levelFilter);
    setDraftStatus(statusFilter);
    setDraftActionStep(actionStepFilter);
    setIsFilterSheetOpen(true);
  }

  function applyMobileFilters() {
    setLevelFilter(draftLevel);
    setStatusFilter(draftStatus);
    setActionStepFilter(draftActionStep);
    setIsFilterSheetOpen(false);
  }

  function clearMobileFilters() {
    setDraftLevel("all");
    setDraftStatus("all");
    setDraftActionStep("all");
    setLevelFilter("all");
    setStatusFilter("all");
    setActionStepFilter("all");
    setIsFilterSheetOpen(false);
  }

  function handleOpenAdd() {
    emitTutorialAction("cz:add_person");
    setEditingPerson(null);
    setIsFormOpen(true);
  }

  function handleOpenEdit(person: Person) {
    setEditingPerson(person);
    setIsFormOpen(true);
  }

  const canAddRecords = canModifyRecords(userRole);
  const hasChurchManagementAccess = canManageChurches(userRole);

  const availableCrossZones = React.useMemo(
    () => churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
    [churches]
  );

  const selectedChurchName = React.useMemo(
    () =>
      churches.find((c) =>
        c.cross_zones.some((z) => z.name === selectedZone)
      )?.name ?? null,
    [churches, selectedZone]
  );

  const selectedZoneLeader = React.useMemo(() => {
    for (const church of churches) {
      const match = church.cross_zones.find((z) => z.name === selectedZone);
      if (match) return match.leader_name ?? null;
    }
    return null;
  }, [churches, selectedZone]);

  const refreshChurchesAndCounts = React.useCallback(async () => {
    const res = await trackClientQuery(
      "cross-zones:fetchChurches",
      () => fetchChurchesWithZonesAction(false),
      { supabaseCalls: 2 }
    );
    if (res.success && res.data) {
      setChurches(res.data);
      void idbSetCache(IDB_CACHE_KEYS.crossZones, res.data);
      const nextZones = res.data.flatMap((c) => c.cross_zones.map((z) => z.name));
      if (nextZones.length > 0 && !nextZones.includes(selectedZone)) {
        setSelectedZone(nextZones[0]);
      }
    }
    await loadPeople();
  }, [loadPeople, selectedZone]);

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "cross-zones-workspace-realtime",
    tables: [
      "people",
      "person_action_steps",
      "cross_zone_monthly_summaries",
      "cross_zones",
      "satellite_churches",
    ],
    invalidateQueryKeys: [queryKeys.people.all, queryKeys.crossZones.all],
    onSync: refreshChurchesAndCounts,
    statusMessage: "Cross Zones Updated",
  });
  const canEditPerson = React.useCallback(
    (person: Person) =>
      canEditPeopleRecord(
        {
          role: userRole,
          assigned_cross_zone: assignedCrossZone,
          assigned_level: assignedLevel,
        },
        person.cross_zone,
        person.level
      ),
    [userRole, assignedCrossZone, assignedLevel]
  );

  const activeSheetFilterCount =
    (levelFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0) +
    (actionStepFilter !== "all" ? 1 : 0);

  const hasActiveFilters =
    searchInput.trim().length > 0 || activeSheetFilterCount > 0;

  const filteredSandboxPeople = React.useMemo(() => {
    if (!isSandboxMode) return [];
    const q = debouncedSearch.trim().toLowerCase();
    return sandboxPeople.filter((p) => {
      if (levelFilter !== "all" && p.level !== levelFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (
        actionStepFilter !== "all" &&
        p.current_action_step !== actionStepFilter
      ) {
        return false;
      }
      if (q) {
        const matchesName = p.full_name.toLowerCase().includes(q);
        const matchesMobile = (p.mobile_number ?? "").toLowerCase().includes(q);
        if (!matchesName && !matchesMobile) return false;
      }
      return true;
    });
  }, [
    isSandboxMode,
    sandboxPeople,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
  ]);

  const displayedPeople = isSandboxMode ? filteredSandboxPeople : people;
  const displayedTotalCount = isSandboxMode
    ? filteredSandboxPeople.length
    : totalCount;
  const effectiveLoading = isSandboxMode ? false : isLoading;

  const totalPages = Math.max(
    1,
    Math.ceil(displayedTotalCount / preferences.pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);

  return (
    <div className="w-full space-y-2.5 pb-20 sm:space-y-3 sm:pb-0">
      {/* Mobile Header (hidden on desktop for data-first density) */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="text-lg font-bold tracking-tight">{selectedZone}</h1>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
            {displayedTotalCount} {displayedTotalCount === 1 ? "person" : "people"}
          </span>
        </div>

        {/* Mobile More Actions (⋮) */}
        <div className="relative">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsMoreMenuOpen((prev) => !prev)}
            aria-label="More actions"
          >
            <MoreVertical className="h-4 w-4" />
          </Button>

          {isMoreMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsMoreMenuOpen(false)}
              />
              <div className="absolute right-0 top-10 z-40 w-52 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
                <button
                  type="button"
                  disabled
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-muted-foreground opacity-60 cursor-not-allowed"
                >
                  <span className="flex items-center gap-2.5">
                    <Download className="h-4 w-4" />
                    Export Data
                  </span>
                  <Lock className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-muted-foreground opacity-60 cursor-not-allowed"
                >
                  <span className="flex items-center gap-2.5">
                    <Printer className="h-4 w-4" />
                    Print Report
                  </span>
                  <Lock className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Two-column Cross Zones layout */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
        {/* Left Panel: Cross Zones Navigation Menu */}
        <div data-tour="cz-zone-selector">
          <CrossZoneNav
            churches={churches}
            selectedZone={selectedZone}
            onSelectZone={handleSelectZone}
            counts={counts}
            canManageChurches={hasChurchManagementAccess}
            onOpenChurchManagement={() => setIsChurchManagementOpen(true)}
          />
        </div>

        {/* Main Content */}
        <section className="min-w-0 flex-1 space-y-2.5">
          {/* Compact Desktop Zone Header */}
          <div className="hidden items-center justify-between gap-3 sm:flex">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="text-lg font-bold tracking-tight">
                {selectedZone}
              </h2>
              {selectedChurchName && (
                <Badge variant="outline" className="text-xs font-medium">
                  {selectedChurchName}
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">
                Cross Zone Leader:{" "}
                <span className="font-medium text-foreground">
                  {selectedZoneLeader ?? "Unassigned"}
                </span>
              </span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
                {displayedTotalCount} {displayedTotalCount === 1 ? "Person" : "People"}
              </span>
              {recentUpdateLabel && (
                <Badge
                  variant="secondary"
                  className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                >
                  {recentUpdateLabel}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              <StartTourButton tourId="cross_zones" />
              {activeTab === "database" && canCustomExport(userRole) && (
                <Button variant="outline" size="sm" asChild>
                  <Link href="/cross-zones/export">
                    <Download className="h-3.5 w-3.5" />
                    Custom Export
                  </Link>
                </Button>
              )}
              {activeTab === "database" && canBulkImport(userRole) && (
                <Button variant="outline" size="sm" asChild>
                  <Link href="/bulk-import">
                    <Upload className="h-3.5 w-3.5" />
                    Import
                  </Link>
                </Button>
              )}
              {activeTab === "database" &&
                (canAddRecords ? (
                  <Button
                    size="sm"
                    data-tour="cz-add-person"
                    onClick={handleOpenAdd}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Person
                  </Button>
                ) : (
                  <Badge variant="outline" className="gap-1.5 py-1 text-xs">
                    <Lock className="h-3 w-3" />
                    View only (Member)
                  </Badge>
                ))}
            </div>
          </div>

          {/* Lightweight Underline Tab Navigation */}
          <div
            className="flex items-center gap-4 overflow-x-auto border-b border-border"
            role="tablist"
            aria-label="Cross Zone workspace tabs"
          >
            {(
              [
                {
                  id: "database",
                  label: "Database",
                  icon: Database,
                },
                {
                  id: "action-steps",
                  label: "Action Steps",
                  icon: Footprints,
                },
                {
                  id: "monthly-summary",
                  label: "Monthly Summary",
                  icon: NotebookPen,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  data-tour={`cz-tab-${tab.id}`}
                  aria-selected={isSelected}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-1 py-2 text-xs font-medium transition-colors sm:text-sm ${
                    isSelected
                      ? "border-primary text-foreground font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === "action-steps" && (
            <ActionStepsTab
              key={selectedZone}
              selectedZone={selectedZone}
              canModify={canAddRecords}
              onUpdated={() => void loadPeople()}
            />
          )}

          {activeTab === "monthly-summary" && (
            <MonthlySummaryTab
              key={selectedZone}
              selectedZone={selectedZone}
              canModify={canAddRecords}
            />
          )}

          {activeTab === "database" && (
            <>

          {/* Mobile Search + Single Filter Button */}
          <div className="flex items-center gap-2 md:hidden">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search name or mobile..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
                aria-label="Search people"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={openMobileFilterSheet}
              className="shrink-0 gap-1.5"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Filter</span>
              {activeSheetFilterCount > 0 && (
                <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
                  {activeSheetFilterCount}
                </span>
              )}
            </Button>
          </div>

          {/* Desktop Search & Visible Filters (Compact Data-First Bar) */}
          <div className="hidden flex-col gap-2 rounded-lg border border-border bg-card p-2.5 shadow-xs md:flex lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search by name, mobile, or social media..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
                aria-label="Search people"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                value={levelFilter}
                onValueChange={(val) => setLevelFilter(val as Level | "all")}
              >
                <SelectTrigger
                  className="w-[145px]"
                  aria-label="Filter by level"
                >
                  <SelectValue placeholder="All Levels" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Levels</SelectItem>
                  {LEVELS.map((lvl) => (
                    <SelectItem key={lvl} value={lvl}>
                      {lvl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) =>
                  setStatusFilter(val as PersonStatus | "all")
                }
              >
                <SelectTrigger
                  className="w-[155px]"
                  aria-label="Filter by status"
                >
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  {STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={actionStepFilter}
                onValueChange={(val) =>
                  setActionStepFilter(val as ActionStep | "all")
                }
              >
                <SelectTrigger
                  className="w-[175px]"
                  aria-label="Filter by action step"
                >
                  <SelectValue placeholder="All Action Steps" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Action Steps</SelectItem>
                  {ACTION_STEPS.map((step) => (
                    <SelectItem key={step} value={step}>
                      {step}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              )}

              {/* View Mode Switcher: Pagination vs Infinite Scroll */}
              <div className="ml-auto inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleModeChange("pagination")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    preferences.mode === "pagination"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Pagination
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange("infinite")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    preferences.mode === "infinite"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Infinite Scroll
                </button>
              </div>
            </div>
          </div>

          {/* Mobile View Mode Switcher */}
          <div className="flex items-center justify-between gap-2 md:hidden">
            <span className="text-xs text-muted-foreground">View mode</span>
            <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => handleModeChange("pagination")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  preferences.mode === "pagination"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Pagination
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("infinite")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  preferences.mode === "infinite"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Infinite Scroll
              </button>
            </div>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">Unable to load Cross Zone data</p>
                <p className="text-xs opacity-90">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* People Responsive List / Table */}
          <ListScrollViewport
            mode={preferences.mode}
            hasMore={hasMoreInfinite}
            onLoadMore={handleLoadMore}
          >
            <PeopleTable
              people={displayedPeople}
              isLoading={effectiveLoading}
              canEditPerson={canEditPerson}
              onView={(person) => setViewingPerson(person)}
              onEdit={handleOpenEdit}
              onDelete={(person) => setDeletingPerson(person)}
              onPromote={
                canManageProgress
                  ? (person) => setManagingProgressPerson(person)
                  : undefined
              }
            />
          </ListScrollViewport>

          {!effectiveLoading && (
            <ListFooterControls
              mode={preferences.mode}
              pageSize={preferences.pageSize}
              currentPage={safePage}
              totalPages={totalPages}
              totalItems={displayedTotalCount}
              visibleCount={displayedPeople.length}
              hasMore={hasMoreInfinite}
              onPageChange={(next) =>
                setCurrentPage(Math.max(1, Math.min(next, totalPages)))
              }
              onPageSizeChange={handlePageSizeChange}
              onLoadMore={handleLoadMore}
            />
          )}
            </>
          )}
        </section>
      </div>

      {/* Mobile Filter Bottom Sheet */}
      {isFilterSheetOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setIsFilterSheetOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">Filters</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsFilterSheetOpen(false)}
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="mobile-filter-level">Level</Label>
                <Select
                  value={draftLevel}
                  onValueChange={(val) => setDraftLevel(val as Level | "all")}
                >
                  <SelectTrigger id="mobile-filter-level">
                    <SelectValue placeholder="All Levels" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Levels</SelectItem>
                    {LEVELS.map((lvl) => (
                      <SelectItem key={lvl} value={lvl}>
                        {lvl}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mobile-filter-status">Status</Label>
                <Select
                  value={draftStatus}
                  onValueChange={(val) =>
                    setDraftStatus(val as PersonStatus | "all")
                  }
                >
                  <SelectTrigger id="mobile-filter-status">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    {STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mobile-filter-step">Action Step</Label>
                <Select
                  value={draftActionStep}
                  onValueChange={(val) =>
                    setDraftActionStep(val as ActionStep | "all")
                  }
                >
                  <SelectTrigger id="mobile-filter-step">
                    <SelectValue placeholder="All Action Steps" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Action Steps</SelectItem>
                    {ACTION_STEPS.map((step) => (
                      <SelectItem key={step} value={step}>
                        {step}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearMobileFilters}
                >
                  Clear Filters
                </Button>
                <Button type="button" onClick={applyMobileFilters}>
                  Apply Filters
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Person Modal */}
      <PersonFormModal
        key={`${editingPerson?.id ?? "new"}-${selectedZone}-${isFormOpen}`}
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingPerson(null);
        }}
        defaultCrossZone={selectedZone}
        availableCrossZones={availableCrossZones}
        lockLevel={false}
        person={editingPerson}
        onSuccess={() => {
          emitTutorialAction("cz:person_saved");
          void loadPeople();
        }}
      />

      {hasChurchManagementAccess && (
        <ChurchManagementModal
          open={isChurchManagementOpen}
          onOpenChange={setIsChurchManagementOpen}
          onChanged={refreshChurchesAndCounts}
          userRole={userRole}
        />
      )}

      {/* View Person / Journey Profile Drawer */}
      <ViewPersonModal
        key={viewingPerson?.id ?? "none"}
        person={viewingPerson}
        open={Boolean(viewingPerson)}
        userRole={userRole}
        canEdit={viewingPerson ? canEditPerson(viewingPerson) : false}
        onOpenChange={(open) => {
          if (!open) setViewingPerson(null);
        }}
        onEdit={handleOpenEdit}
        onDelete={(person) => setDeletingPerson(person)}
        onJourneyUpdated={loadPeople}
      />

      {/* Mobile Floating Action Button (+ Add Person, Database tab only) */}
      {activeTab === "database" && canAddRecords && (
        <Button
          type="button"
          onClick={handleOpenAdd}
          size="icon"
          aria-label="Add Person"
          title="Add Person"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 h-14 w-14 rounded-full shadow-lg sm:hidden"
        >
          <Plus className="h-6 w-6" />
        </Button>
      )}

      {/* Delete Confirmation Dialog */}
      <DeletePersonDialog
        person={deletingPerson}
        open={Boolean(deletingPerson)}
        onOpenChange={(open) => {
          if (!open) setDeletingPerson(null);
        }}
        onSuccess={loadPeople}
        isAdmin={userRole === "admin"}
      />

      {/* Manage Progress Modal (Journey, Personal Level, Cross Zone Transfer — No Account Creation) */}
      <ManageProgressModal
        key={managingProgressPerson?.id ?? "closed"}
        person={managingProgressPerson}
        churches={churches}
        crossZones={progressZoneOptions}
        open={Boolean(managingProgressPerson)}
        onOpenChange={(open) => {
          if (!open) setManagingProgressPerson(null);
        }}
        onSuccess={loadPeople}
      />
    </div>
  );
}
