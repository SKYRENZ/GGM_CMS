"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Download,
  Lock,
  MoreVertical,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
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
import { PeopleTable } from "@/components/cross-zones/people-table";
import { PersonFormModal } from "@/components/cross-zones/person-form-modal";
import { ViewPersonModal } from "@/components/cross-zones/view-person-modal";
import { DeletePersonDialog } from "@/components/cross-zones/delete-person-dialog";
import { MonthlyReportModal } from "@/components/cross-zones/monthly-report-modal";
import {
  ListFooterControls,
  ListScrollViewport,
  useListSlice,
} from "@/components/ui/list-container";
import {
  ACTION_STEPS,
  CROSS_ZONES,
  LEVELS,
  STATUSES,
  type ActionStep,
  type CrossZone,
  type Level,
  type Person,
  type PersonStatus,
} from "@/types/people";
import type { UserRole } from "@/types/auth";
import { canEditPeopleRecord, canModifyRecords } from "@/lib/auth/permissions";
import { fetchPeopleAction } from "@/app/(dashboard)/cross-zones/actions";

interface CrossZonesWorkspaceProps {
  userRole: UserRole;
  assignedCrossZone: CrossZone;
  assignedLevel: Level | null;
}

function resolveInitialZone(
  zoneParam: string | null,
  fallbackZone: CrossZone
): CrossZone {
  if (zoneParam && (CROSS_ZONES as readonly string[]).includes(zoneParam)) {
    return zoneParam as CrossZone;
  }
  return fallbackZone;
}

const EMPTY_COUNTS = Object.fromEntries(
  CROSS_ZONES.map((z) => [z, 0])
) as Record<CrossZone, number>;

export function CrossZonesWorkspace({
  userRole,
  assignedCrossZone,
  assignedLevel,
}: CrossZonesWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialZone = resolveInitialZone(
    searchParams.get("zone"),
    userRole === "admin" || userRole === "pastor"
      ? CROSS_ZONES[0]
      : assignedCrossZone
  );

  const [selectedZone, setSelectedZone] =
    React.useState<CrossZone>(initialZone);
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

  const [isReportOpen, setIsReportOpen] = React.useState(false);
  const [people, setPeople] = React.useState<Person[]>([]);
  const [counts, setCounts] =
    React.useState<Record<CrossZone, number>>(EMPTY_COUNTS);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Modal states
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingPerson, setEditingPerson] = React.useState<Person | null>(null);
  const [viewingPerson, setViewingPerson] = React.useState<Person | null>(null);
  const [deletingPerson, setDeletingPerson] = React.useState<Person | null>(
    null
  );

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadPeople = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    const result = await fetchPeopleAction({
      cross_zone: selectedZone,
      search: debouncedSearch,
      level: levelFilter,
      status: statusFilter,
      action_step: actionStepFilter,
    });

    if (!result.success || !result.data) {
      const msg = result.error ?? "Failed to fetch Cross Zone records.";
      setErrorMessage(msg);
      toast.error(msg);
      setIsLoading(false);
      return;
    }

    setPeople(result.data.people);
    setCounts(result.data.counts);
    setIsLoading(false);
  }, [selectedZone, debouncedSearch, levelFilter, statusFilter, actionStepFilter]);

  React.useEffect(() => {
    let cancelled = false;

    async function run() {
      const result = await fetchPeopleAction({
        cross_zone: selectedZone,
        search: debouncedSearch,
        level: levelFilter,
        status: statusFilter,
        action_step: actionStepFilter,
      });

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
      setCounts(result.data.counts);
      setIsLoading(false);
    }

    run();

    return () => {
      cancelled = true;
    };
  }, [selectedZone, debouncedSearch, levelFilter, statusFilter, actionStepFilter]);

  function handleSelectZone(zone: CrossZone) {
    setSelectedZone(zone);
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
    setEditingPerson(null);
    setIsFormOpen(true);
  }

  function handleOpenEdit(person: Person) {
    setEditingPerson(person);
    setIsFormOpen(true);
  }

  const canAddRecords = canModifyRecords(userRole);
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

  const listSlice = useListSlice(
    people,
    `${selectedZone}-${debouncedSearch}-${levelFilter}-${statusFilter}-${actionStepFilter}`
  );

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-20 sm:space-y-6 sm:pb-0">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h1 className="text-xl font-bold tracking-tight sm:text-3xl">
            Cross Zones
          </h1>
          {/* Mobile inline selected zone + count */}
          <div className="flex items-center gap-1.5 sm:hidden">
            <span className="text-sm font-semibold text-primary">
              {selectedZone}
            </span>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
              {people.length}
            </span>
          </div>
        </div>

        {/* Mobile More Actions (⋮) */}
        <div className="relative sm:hidden">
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
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    setIsReportOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent cursor-pointer"
                >
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                  <span>Monthly Report</span>
                </button>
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

      <p className="hidden text-sm text-muted-foreground sm:block">
        Manage people across evangelized communities, track spiritual levels,
        and update ministry statuses.
      </p>

      {/* Two-column Cross Zones layout */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        {/* Left Panel: Cross Zones Navigation Menu */}
        <CrossZoneNav
          selectedZone={selectedZone}
          onSelectZone={handleSelectZone}
          counts={counts}
        />

        {/* Main Content */}
        <section className="min-w-0 flex-1 space-y-3 sm:space-y-4">
          {/* Desktop Zone Title & Primary Action */}
          <div className="hidden flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold tracking-tight">
                  {selectedZone}
                </h2>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
                  {people.length} {people.length === 1 ? "person" : "people"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Showing active records in {selectedZone}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsReportOpen(true)}
              >
                <BarChart3 className="h-4 w-4" />
                Monthly Report
              </Button>
              {canAddRecords ? (
                <Button onClick={handleOpenAdd}>
                  <Plus className="h-4 w-4" />
                  Add Person
                </Button>
              ) : (
                <Badge variant="outline" className="gap-1.5 py-1.5 text-xs">
                  <Lock className="h-3.5 w-3.5" />
                  View only (Member)
                </Badge>
              )}
            </div>
          </div>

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

          {/* Desktop Search & Visible Filters */}
          <div className="hidden flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs md:flex lg:flex-row lg:items-center">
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
            mode={listSlice.mode}
            hasMore={listSlice.hasMore}
            onLoadMore={listSlice.loadMore}
          >
            <PeopleTable
              people={listSlice.visibleItems}
              isLoading={isLoading}
              canEditPerson={canEditPerson}
              onView={(person) => setViewingPerson(person)}
              onEdit={handleOpenEdit}
              onDelete={(person) => setDeletingPerson(person)}
            />
          </ListScrollViewport>

          {!isLoading && (
            <ListFooterControls
              mode={listSlice.mode}
              pageSize={listSlice.pageSize}
              currentPage={listSlice.currentPage}
              totalPages={listSlice.totalPages}
              totalItems={listSlice.totalItems}
              visibleCount={listSlice.visibleItems.length}
              hasMore={listSlice.hasMore}
              onPageChange={listSlice.setPage}
              onPageSizeChange={listSlice.setPageSize}
              onLoadMore={listSlice.loadMore}
            />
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
        lockLevel={false}
        person={editingPerson}
        onSuccess={loadPeople}
      />

      {/* View Person / Journey Profile Drawer */}
      <ViewPersonModal
        key={viewingPerson?.id ?? "none"}
        person={viewingPerson}
        open={Boolean(viewingPerson)}
        canEdit={viewingPerson ? canEditPerson(viewingPerson) : false}
        onOpenChange={(open) => {
          if (!open) setViewingPerson(null);
        }}
        onEdit={handleOpenEdit}
        onDelete={(person) => setDeletingPerson(person)}
        onJourneyUpdated={loadPeople}
      />

      {/* Dynamic Monthly Report Modal */}
      <MonthlyReportModal
        key={`${selectedZone}-${isReportOpen}`}
        open={isReportOpen}
        onOpenChange={setIsReportOpen}
        defaultCrossZone={selectedZone}
      />

      {/* Mobile Floating Action Button (+ Add Person) */}
      {canAddRecords && (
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
      />
    </div>
  );
}
