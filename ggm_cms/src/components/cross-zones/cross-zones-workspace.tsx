"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  Lock,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

  // Debounce search input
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
  const lockLevelToAssigned = false;

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    levelFilter !== "all" ||
    statusFilter !== "all" ||
    actionStepFilter !== "all";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Cross Zones
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage people across evangelized communities, track spiritual levels,
          and update ministry statuses.
        </p>
      </div>

      {/* Two-column Cross Zones layout */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left Panel: Cross Zones Navigation Menu */}
        <CrossZoneNav
          selectedZone={selectedZone}
          onSelectZone={handleSelectZone}
          counts={counts}
        />

        {/* Main Content */}
        <section className="min-w-0 flex-1 space-y-4">
          {/* Zone Title & Add Person CTA */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5">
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

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsReportOpen(true)}
                className="w-full sm:w-auto"
              >
                <BarChart3 className="h-4 w-4" />
                Monthly Report
              </Button>
              {canAddRecords ? (
                <Button onClick={handleOpenAdd} className="w-full sm:w-auto">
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

          {/* Search & Filters Bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center">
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

            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
              <Select
                value={levelFilter}
                onValueChange={(val) => setLevelFilter(val as Level | "all")}
              >
                <SelectTrigger
                  className="w-full sm:w-[155px]"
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
                  className="w-full sm:w-[160px]"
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
                  className="col-span-2 w-full sm:col-span-1 sm:w-[180px]"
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
                  className="col-span-2 sm:col-span-1"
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

          {/* People Responsive Table */}
          <PeopleTable
            people={people}
            isLoading={isLoading}
            canEditPerson={canEditPerson}
            onView={(person) => setViewingPerson(person)}
            onEdit={handleOpenEdit}
            onDelete={(person) => setDeletingPerson(person)}
          />
        </section>
      </div>

      {/* Add / Edit Person Modal */}
      <PersonFormModal
        key={`${editingPerson?.id ?? "new"}-${selectedZone}-${isFormOpen}`}
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingPerson(null);
        }}
        defaultCrossZone={selectedZone}
        defaultLevel={lockLevelToAssigned ? assignedLevel : null}
        lockLevel={lockLevelToAssigned}
        person={editingPerson}
        onSuccess={loadPeople}
      />

      {/* View Person / Journey Profile Modal */}
      <ViewPersonModal
        key={viewingPerson?.id ?? "none"}
        person={viewingPerson}
        open={Boolean(viewingPerson)}
        canEdit={viewingPerson ? canEditPerson(viewingPerson) : false}
        onOpenChange={(open) => {
          if (!open) setViewingPerson(null);
        }}
        onEdit={handleOpenEdit}
        onJourneyUpdated={loadPeople}
      />

      {/* Dynamic Monthly Report Modal */}
      <MonthlyReportModal
        key={`${selectedZone}-${isReportOpen}`}
        open={isReportOpen}
        onOpenChange={setIsReportOpen}
        defaultCrossZone={selectedZone}
      />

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
