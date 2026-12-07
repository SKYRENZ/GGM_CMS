"use client";

import * as React from "react";
import {
  CalendarCheck,
  Check,
  Database,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Save,
  Search,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PersonFormModal } from "@/components/cross-zones/person-form-modal";
import {
  addExistingAttendeeToGatheringAction,
  assignPersonCrossZoneAction,
  fetchGatheringWorkspaceAction,
  saveGatheringAttendanceAction,
  searchExistingPeopleForGatheringAction,
} from "@/app/(dashboard)/gatherings/actions";
import { canManageGathering } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import type { UserRole } from "@/types/auth";
import {
  type Gathering,
  type GatheringPersonRow,
  type Level,
  type Person,
  type SatelliteChurchWithZones,
} from "@/types/people";

interface GatheringsWorkspaceProps {
  userRole: UserRole;
  assignedLevel: Level | null;
  gatherings: Gathering[];
  churches: SatelliteChurchWithZones[];
  initialGatheringId: string;
  initialDate: string;
  initialPeople: GatheringPersonRow[];
  initialPresentIds: string[];
}

export function GatheringsWorkspace({
  userRole,
  assignedLevel,
  gatherings,
  churches,
  initialGatheringId,
  initialDate,
  initialPeople,
  initialPresentIds,
}: GatheringsWorkspaceProps) {
  const [selectedGatheringId, setSelectedGatheringId] =
    React.useState(initialGatheringId);
  const [activeTab, setActiveTab] = React.useState<"database" | "attendance">(
    "attendance"
  );
  const [attendanceDate, setAttendanceDate] = React.useState(initialDate);
  const [search, setSearch] = React.useState("");

  const [people, setPeople] =
    React.useState<GatheringPersonRow[]>(initialPeople);
  const [presentIds, setPresentIds] = React.useState<Set<string>>(
    () => new Set(initialPresentIds)
  );
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSavingAttendance, setIsSavingAttendance] = React.useState(false);

  // Add Attendee modal state (Existing Person vs Create New Attendee)
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isNewPersonModalOpen, setIsNewPersonModalOpen] = React.useState(false);
  const [existingSearch, setExistingSearch] = React.useState("");
  const [existingResults, setExistingResults] = React.useState<Person[]>([]);
  const [isSearchingExisting, setIsSearchingExisting] = React.useState(false);
  const [isAdding, setIsAdding] = React.useState(false);

  // Assign Cross Zone modal state
  const [assigningPerson, setAssigningPerson] =
    React.useState<GatheringPersonRow | null>(null);
  const [targetZone, setTargetZone] = React.useState<string>("");
  const [isAssigning, setIsAssigning] = React.useState(false);

  const selectedGathering = React.useMemo(
    () =>
      gatherings.find((g) => g.id === selectedGatheringId) ?? gatherings[0],
    [gatherings, selectedGatheringId]
  );

  const canManage = selectedGathering
    ? canManageGathering(
        { role: userRole, assigned_level: assignedLevel },
        selectedGathering.levels
      )
    : false;

  const allCrossZones = React.useMemo(
    () => churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
    [churches]
  );

  const loadWorkspace = React.useCallback(
    async (gId: string, date: string) => {
      setIsLoading(true);
      const res = await fetchGatheringWorkspaceAction(gId, date);
      setIsLoading(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load gathering data.");
        return;
      }
      setPeople(res.data.people);
      setPresentIds(new Set(res.data.presentIds));
    },
    []
  );

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "gatherings-workspace-realtime",
    tables: ["gathering_attendance", "gathering_members", "people"],
    onSync: () => loadWorkspace(selectedGatheringId, attendanceDate),
    statusMessage: "Attendance Updated",
  });

  function handleSelectGathering(g: Gathering) {
    setSelectedGatheringId(g.id);
    void loadWorkspace(g.id, attendanceDate);
  }

  function handleDateChange(nextDate: string) {
    setAttendanceDate(nextDate);
    if (selectedGathering) {
      void loadWorkspace(selectedGathering.id, nextDate);
    }
  }

  function togglePresent(personId: string) {
    if (!canManage) return;
    setPresentIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });
  }

  async function handleSaveAttendance() {
    if (!selectedGathering || !canManage) return;
    setIsSavingAttendance(true);
    const res = await saveGatheringAttendanceAction(
      selectedGathering.id,
      attendanceDate,
      Array.from(presentIds)
    );
    setIsSavingAttendance(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to save attendance.");
      return;
    }
    toast.success(
      `Saved ${res.data.presentCount} present (${res.data.firstTimeCount} new) for ${selectedGathering.name}.`
    );
    await loadWorkspace(selectedGathering.id, attendanceDate);
  }

  React.useEffect(() => {
    if (!isAddOpen) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingExisting(true);
      const res = await searchExistingPeopleForGatheringAction(existingSearch);
      if (cancelled) return;
      setIsSearchingExisting(false);
      if (res.success && res.data) {
        setExistingResults(res.data);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isAddOpen, existingSearch]);

  async function handleSelectExistingPerson(person: Person) {
    if (!selectedGathering) return;
    setIsAdding(true);
    const res = await addExistingAttendeeToGatheringAction(
      selectedGathering.id,
      person.id,
      activeTab === "attendance" ? attendanceDate : undefined
    );
    setIsAdding(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add attendee.");
      return;
    }
    toast.success(
      activeTab === "attendance"
        ? `Added ${person.full_name} and marked present for ${attendanceDate}.`
        : `Added ${person.full_name} to ${selectedGathering.name} database.`
    );
    setIsAddOpen(false);
    await loadWorkspace(selectedGathering.id, attendanceDate);
  }

  async function handleAssignZone() {
    if (!assigningPerson || !targetZone) return;
    setIsAssigning(true);
    const res = await assignPersonCrossZoneAction(
      assigningPerson.id,
      targetZone
    );
    setIsAssigning(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to assign Cross Zone.");
      return;
    }
    toast.success(
      `Connected ${assigningPerson.full_name} to ${targetZone} Cross Zone.`
    );
    setAssigningPerson(null);
    setTargetZone("");
    if (selectedGathering) {
      await loadWorkspace(selectedGathering.id, attendanceDate);
    }
  }

  const filteredPeople = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        (p.mobile_number ?? "").toLowerCase().includes(q) ||
        (p.cross_zone ?? "").toLowerCase().includes(q)
    );
  }, [people, search]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 text-primary" />
              Gatherings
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
          <p className="text-xs text-muted-foreground sm:text-sm">
            Level-based evangelistic attendance and Cross Zone integration
            pipeline.
          </p>
        </div>

        {!canManage && (
          <Badge variant="outline" className="w-fit gap-1.5">
            <Lock className="h-3 w-3" />
            View Only
          </Badge>
        )}
      </div>

      {/* Gathering Type Selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {gatherings.map((g) => {
          const isActive = g.id === selectedGathering?.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => handleSelectGathering(g)}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm",
                isActive
                  ? "border-primary bg-primary text-primary-foreground shadow-xs"
                  : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <span>{g.name}</span>
            </button>
          );
        })}
      </div>

      {/* Workspace Tabs (Attendance / Database) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2">
        <div className="flex items-center gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "attendance"}
            onClick={() => setActiveTab("attendance")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              activeTab === "attendance"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <CalendarCheck className="h-4 w-4" />
            Attendance
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "database"}
            onClick={() => setActiveTab("database")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              activeTab === "database"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Database className="h-4 w-4" />
            Database ({people.length})
          </button>
        </div>

        {canManage && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setExistingSearch("");
              setIsAddOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Add Attendee
          </Button>
        )}
      </div>

      {/* Search + Date Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, mobile, or Cross Zone..."
            className="pl-9"
          />
        </div>

        {activeTab === "attendance" && (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={attendanceDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-40"
              aria-label="Gathering date"
            />
            {canManage && (
              <Button
                type="button"
                onClick={() => void handleSaveAttendance()}
                disabled={isSavingAttendance || isLoading}
              >
                {isSavingAttendance ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save ({presentIds.size})
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading {selectedGathering?.name} Gathering...
        </div>
      ) : activeTab === "attendance" ? (
        /* ATTENDANCE TAB: Mobile-first tap-to-check-in */
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {selectedGathering?.name} Gathering &bull; {attendanceDate}
              </span>
              <span className="font-semibold text-foreground">
                {presentIds.size} Present
              </span>
            </div>

            {filteredPeople.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                No attendees found for {selectedGathering?.name}. Tap &ldquo;Add
                Attendee&rdquo; to register someone.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {filteredPeople.map((person) => {
                  const isPresent = presentIds.has(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      disabled={!canManage}
                      onClick={() => togglePresent(person.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors",
                        canManage ? "cursor-pointer" : "cursor-default",
                        isPresent
                          ? "bg-primary/5 hover:bg-primary/10"
                          : "hover:bg-accent/50"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors",
                            isPresent
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted-foreground/40 bg-background"
                          )}
                        >
                          {isPresent && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {person.full_name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {person.cross_zone ?? "No Cross Zone"} &bull;{" "}
                            {person.engagement_stage ?? "Gathering Attendee"}
                          </p>
                        </div>
                      </div>

                      <Badge
                        variant={isPresent ? "default" : "outline"}
                        className="shrink-0 text-[11px]"
                      >
                        {isPresent ? "Present" : "Tap"}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        /* DATABASE TAB */
        <Card>
          <CardContent className="p-0">
            {filteredPeople.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No people connected to {selectedGathering?.name} yet.
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="divide-y divide-border md:hidden">
                  {filteredPeople.map((p) => (
                    <div key={p.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm">{p.full_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {p.level} &bull; {p.mobile_number || "No mobile"}
                          </p>
                        </div>
                        <Badge variant="secondary" className="tabular-nums">
                          Attendance: {p.attendance_count}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="outline" className="text-[11px]">
                            {p.engagement_stage ?? "Gathering Attendee"}
                          </Badge>
                          <Badge
                            variant={p.cross_zone ? "secondary" : "outline"}
                            className="text-[11px]"
                          >
                            {p.cross_zone ?? "No Cross Zone"}
                          </Badge>
                        </div>
                        {canManage && !p.cross_zone && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              setAssigningPerson(p);
                              setTargetZone(allCrossZones[0] ?? "");
                            }}
                          >
                            <MapPin className="h-3 w-3" />
                            Assign Zone
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Level</TableHead>
                        <TableHead>Engagement Stage</TableHead>
                        <TableHead>Cross Zone</TableHead>
                        <TableHead>Mobile Number</TableHead>
                        <TableHead className="text-right">
                          Attendance Count
                        </TableHead>
                        {canManage && <TableHead className="w-32" />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPeople.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">
                            {p.full_name}
                          </TableCell>
                          <TableCell>{p.level}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {p.engagement_stage ?? "Gathering Attendee"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {p.cross_zone ? (
                              <span>{p.cross_zone}</span>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-xs text-muted-foreground"
                              >
                                No Cross Zone
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {p.mobile_number || "—"}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {p.attendance_count}
                          </TableCell>
                          {canManage && (
                            <TableCell className="text-right">
                              {!p.cross_zone && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => {
                                    setAssigningPerson(p);
                                    setTargetZone(allCrossZones[0] ?? "");
                                  }}
                                >
                                  Assign Zone
                                </Button>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Add Attendee Modal (Add From Existing People or Create New Attendee) */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Add Attendee to {selectedGathering?.name}
            </DialogTitle>
            <DialogDescription>
              Search existing People records or create a new attendee using the
              standard People form.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Add From Existing People
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsAddOpen(false);
                  setIsNewPersonModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Create New Attendee
              </Button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={existingSearch}
                onChange={(e) => setExistingSearch(e.target.value)}
                placeholder="Search by name, Cross Zone, or mobile..."
                className="pl-9"
              />
            </div>

            <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {isSearchingExisting ? (
                <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  Searching People database...
                </div>
              ) : existingResults.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No matching people found. Click &ldquo;Create New
                  Attendee&rdquo; above.
                </div>
              ) : (
                existingResults.map((person) => {
                  const alreadyInGathering = people.some(
                    (gp) => gp.id === person.id
                  );
                  return (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {person.full_name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {person.level} &bull;{" "}
                          {person.cross_zone ?? "No Cross Zone"}
                          {person.mobile_number
                            ? ` • ${person.mobile_number}`
                            : ""}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={alreadyInGathering ? "secondary" : "outline"}
                        disabled={isAdding}
                        onClick={() => void handleSelectExistingPerson(person)}
                      >
                        {alreadyInGathering
                          ? activeTab === "attendance"
                            ? "Check In"
                            : "Added"
                          : "Add"}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create New Attendee (Reuses Cross Zone PersonFormModal with Optional Cross Zone) */}
      <PersonFormModal
        key={`gathering-new-${selectedGathering?.id}-${isNewPersonModalOpen}`}
        open={isNewPersonModalOpen}
        onOpenChange={setIsNewPersonModalOpen}
        allowNoCrossZone
        defaultCrossZone={null}
        availableCrossZones={allCrossZones}
        defaultLevel={selectedGathering?.levels[0] ?? "Youth"}
        onCreatedPerson={async (person) => {
          if (!selectedGathering) return;
          await addExistingAttendeeToGatheringAction(
            selectedGathering.id,
            person.id,
            activeTab === "attendance" ? attendanceDate : undefined
          );
        }}
        onSuccess={() => {
          if (selectedGathering) {
            void loadWorkspace(selectedGathering.id, attendanceDate);
          }
        }}
      />

      {/* Assign Cross Zone Modal */}
      <Dialog
        open={Boolean(assigningPerson)}
        onOpenChange={(open) => {
          if (!open) setAssigningPerson(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Connect to Cross Zone</DialogTitle>
            <DialogDescription>
              Assign {assigningPerson?.full_name} to a Cross Zone without
              creating a duplicate record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="assign-zone-select">Cross Zone</Label>
            <Select value={targetZone} onValueChange={setTargetZone}>
              <SelectTrigger id="assign-zone-select">
                <SelectValue placeholder="Select Cross Zone" />
              </SelectTrigger>
              <SelectContent>
                {allCrossZones.map((z) => (
                  <SelectItem key={z} value={z}>
                    {z}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAssigningPerson(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isAssigning || !targetZone}
              onClick={() => void handleAssignZone()}
            >
              {isAssigning && <Loader2 className="h-4 w-4 animate-spin" />}
              Assign Cross Zone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
