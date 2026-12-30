"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Award,
  BarChart3,
  Database,
  Eye,
  Flag,
  HeartHandshake,
  Loader2,
  Lock,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { StartTourButton } from "@/components/tutorials/start-tour-button";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { ViewPersonModal } from "@/components/cross-zones/view-person-modal";
import { ChurchLevelPromoteModal } from "@/components/gatherings/church-level-promote-modal";
import {
  addExistingAttendeeToGatheringAction,
  createGatheringMinistryNoteAction,
  deleteGatheringMinistryNoteAction,
  fetchGatheringMinistryNotesAction,
  fetchGatheringWorkspaceAction,
  removePersonFromGatheringAction,
  searchExistingPeopleForGatheringAction,
  toggleGatheringFollowUpFlagAction,
  transferGatheringMemberAction,
} from "@/app/(dashboard)/gatherings/actions";
import { canManageGathering } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { IDB_CACHE_KEYS, idbGetCache, idbSetCache } from "@/lib/offline/idb";
import {
  recordCacheAccess,
  recordDetailedApiPerf,
  type QueryStepDetail,
} from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";
import type { UserRole } from "@/types/auth";
import {
  GATHERING_MINISTRY_NOTE_TYPES,
  type Gathering,
  type GatheringMinistryNote,
  type GatheringMinistryNoteType,
  type GatheringPersonRow,
  type Level,
  type Person,
  type SatelliteChurchWithZones,
} from "@/types/people";

type GatheringTab = "database" | "care" | "notes" | "overview";

interface GatheringsWorkspaceProps {
  userRole: UserRole;
  assignedLevel: Level | null;
  gatherings: Gathering[];
  churches: SatelliteChurchWithZones[];
  initialGatheringId: string;
  initialDate: string;
  initialPeople: GatheringPersonRow[];
  initialPresentIds?: string[];
}

export function GatheringsWorkspace({
  userRole,
  assignedLevel,
  gatherings,
  churches,
  initialGatheringId,
  initialDate,
  initialPeople,
}: GatheringsWorkspaceProps) {
  const [selectedGatheringId, setSelectedGatheringId] =
    React.useState(initialGatheringId);
  const [activeTab, setActiveTab] = React.useState<GatheringTab>("database");
  const [search, setSearch] = React.useState("");
  const [viewingPerson, setViewingPerson] =
    React.useState<GatheringPersonRow | null>(null);
  const [completingPerson, setCompletingPerson] =
    React.useState<GatheringPersonRow | null>(null);
  const [promotingPerson, setPromotingPerson] =
    React.useState<GatheringPersonRow | null>(null);

  const [people, setPeople] =
    React.useState<GatheringPersonRow[]>(initialPeople);
  const {
    isSandboxMode,
    sandboxPeople,
    sandboxGatheringPeople,
    addSandboxGatheringPerson,
  } = useTutorial();
  const [isLoading, setIsLoading] = React.useState(false);

  // Transfer & Remove from Gathering modals
  const [transferringPerson, setTransferringPerson] =
    React.useState<GatheringPersonRow | null>(null);
  const [targetGatheringId, setTargetGatheringId] = React.useState<string>("");
  const [isTransferring, setIsTransferring] = React.useState(false);

  const [removingPerson, setRemovingPerson] =
    React.useState<GatheringPersonRow | null>(null);
  const [isRemoving, setIsRemoving] = React.useState(false);

  const workspaceRequestIdRef = React.useRef(0);

  // Care & Follow-Ups filter
  const [careFilter, setCareFilter] = React.useState<
    "all" | "missing_contact" | "no_cross_zone" | "pending_profile" | "flagged"
  >("all");

  // Ministry Notes state
  const [notes, setNotes] = React.useState<GatheringMinistryNote[]>([]);
  const [isLoadingNotes, setIsLoadingNotes] = React.useState(false);
  const [noteType, setNoteType] =
    React.useState<GatheringMinistryNoteType>("Observation");
  const [notePersonId, setNotePersonId] = React.useState<string>("__general__");
  const [noteContent, setNoteContent] = React.useState("");
  const [isSavingNote, setIsSavingNote] = React.useState(false);

  // Add Member modal state (Existing Person vs Create New Member)
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isNewPersonModalOpen, setIsNewPersonModalOpen] = React.useState(false);
  const [existingSearch, setExistingSearch] = React.useState("");
  const [existingResults, setExistingResults] = React.useState<Person[]>([]);
  const [isSearchingExisting, setIsSearchingExisting] = React.useState(false);
  const [isAdding, setIsAdding] = React.useState(false);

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
    async (gId: string, forceRefresh = false) => {
      if (isSandboxMode) {
        setPeople(sandboxGatheringPeople);
        setIsLoading(false);
        return;
      }
      const requestId = ++workspaceRequestIdRef.current;
      const totalStart = performance.now();
      const cacheKey = IDB_CACHE_KEYS.gatherings(gId, initialDate);

      const cacheReadStart = performance.now();
      const cached = await idbGetCache<{
        people: GatheringPersonRow[];
        notes?: GatheringMinistryNote[];
      }>(cacheKey);
      const cacheReadMs = Number((performance.now() - cacheReadStart).toFixed(2));

      if (requestId !== workspaceRequestIdRef.current) return;
      if (cached?.data?.people) {
        recordCacheAccess(true, "gatherings:workspace");
        setPeople(cached.data.people);
        if (cached.data.notes) {
          setNotes(cached.data.notes);
        }
        setIsLoading(false);
        const ageMs = Date.now() - cached.updatedAt;
        if (!forceRefresh && ageMs < 5 * 60_000) {
          return;
        }
      } else {
        recordCacheAccess(false, "gatherings:workspace");
        setIsLoading(true);
      }

      const res = await fetchGatheringWorkspaceAction(gId, initialDate);
      if (requestId !== workspaceRequestIdRef.current) return;
      setIsLoading(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load gathering data.");
        return;
      }
      setPeople(res.data.people);
      setNotes(res.data.notes);

      const cacheWriteStart = performance.now();
      await idbSetCache(cacheKey, {
        people: res.data.people,
        notes: res.data.notes,
      });
      const cacheWriteMs = Number((performance.now() - cacheWriteStart).toFixed(2));

      const totalMs = Number((performance.now() - totalStart).toFixed(2));
      const serverPerf = res.data.perf;
      const stepDetails: QueryStepDetail[] = [
        ...(serverPerf?.steps ?? []),
        {
          name: "Transformations",
          durationMs: serverPerf?.transformationsMs ?? 0,
          rowsReturned: res.data.people.length,
          rowsProcessed: res.data.people.length,
          cacheStatus: "miss",
        },
        {
          name: "Cache Read",
          durationMs: cacheReadMs,
          rowsReturned: cached?.data?.people?.length ?? 0,
          rowsProcessed: cached?.data?.people?.length ?? 0,
          cacheStatus: cached?.data?.people ? "hit" : "miss",
        },
        {
          name: "Cache Write",
          durationMs: cacheWriteMs,
          rowsReturned: res.data.people.length,
          rowsProcessed: res.data.people.length,
          cacheStatus: "miss",
        },
      ];

      recordDetailedApiPerf({
        name: "gatherings:fetchWorkspace",
        kind: "query",
        durationMs: totalMs,
        supabaseCalls: serverPerf?.supabaseCalls ?? 3,
        supabaseTimeMs: serverPerf?.supabaseTimeMs ?? totalMs,
        appProcessingMs: serverPerf?.transformationsMs ?? 0,
        cacheReadMs,
        cacheWriteMs,
        stepDetails,
      });
    },
    [initialDate, isSandboxMode, sandboxGatheringPeople]
  );

  React.useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (isSandboxMode) {
        setPeople(sandboxGatheringPeople);
        setIsLoading(false);
      } else {
        setPeople(initialPeople);
        if (initialGatheringId) {
          void idbSetCache(
            IDB_CACHE_KEYS.gatherings(initialGatheringId, initialDate),
            { people: initialPeople }
          );
        }
      }
    });
    return () => {
      active = false;
    };
  }, [
    isSandboxMode,
    sandboxGatheringPeople,
    initialPeople,
    initialGatheringId,
    initialDate,
  ]);

  const loadNotes = React.useCallback(async (gId: string) => {
    setIsLoadingNotes(true);
    const res = await fetchGatheringMinistryNotesAction(gId);
    setIsLoadingNotes(false);
    if (res.success && res.data) {
      setNotes(res.data);
    }
  }, []);

  function handleSelectTab(tab: GatheringTab) {
    setActiveTab(tab);
    if (tab === "notes" && selectedGatheringId) {
      if (notes.length === 0) {
        void loadNotes(selectedGatheringId);
      }
    } else if (selectedGatheringId && people.length === 0) {
      void loadWorkspace(selectedGatheringId);
    }
  }

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "gatherings-workspace-realtime",
    tables: ["gathering_members", "gathering_ministry_notes", "people"],
    invalidateQueryKeys: [queryKeys.gatherings.all],
    onSync: async () => {
      await loadWorkspace(selectedGatheringId, true);
      if (activeTab === "notes") {
        await loadNotes(selectedGatheringId);
      }
    },
    statusMessage: "Church Levels Updated",
  });

  function handleSelectGathering(g: Gathering) {
    setSelectedGatheringId(g.id);
    setNotes([]);
    void loadWorkspace(g.id);
    if (activeTab === "notes") {
      void loadNotes(g.id);
    }
  }

  React.useEffect(() => {
    if (!isAddOpen) return;
    const trimmed = existingSearch.trim();
    if (isSandboxMode) {
      let active = true;
      void Promise.resolve().then(() => {
        if (!active) return;
        const existingMemberIds = new Set(
          sandboxGatheringPeople.map((p) => p.id)
        );
        const q = trimmed.toLowerCase();
        setExistingResults(
          sandboxPeople.filter((candidate) => {
            if (existingMemberIds.has(candidate.id)) return false;
            if (!q) return true;
            return (
              candidate.full_name.toLowerCase().includes(q) ||
              (candidate.cross_zone ?? "").toLowerCase().includes(q)
            );
          })
        );
        setIsSearchingExisting(false);
      });
      return () => {
        active = false;
      };
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingExisting(true);
      const res = await searchExistingPeopleForGatheringAction(
        trimmed,
        selectedGathering?.levels ?? []
      );
      if (cancelled) return;
      setIsSearchingExisting(false);
      if (res.success && res.data) {
        const existingMemberIds = new Set(people.map((p) => p.id));
        setExistingResults(
          res.data.filter((candidate) => !existingMemberIds.has(candidate.id))
        );
      }
    }, trimmed.length === 0 ? 0 : 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isAddOpen,
    existingSearch,
    selectedGathering,
    people,
    isSandboxMode,
    sandboxPeople,
    sandboxGatheringPeople,
  ]);

  async function handleSelectExistingPerson(person: Person) {
    if (!selectedGathering) return;
    if (isSandboxMode) {
      addSandboxGatheringPerson(person);
      toast.success(
        `Tutorial Sandbox: Added ${person.full_name} to ${selectedGathering.name} (not saved to production).`
      );
      setIsAddOpen(false);
      return;
    }
    setIsAdding(true);
    const res = await addExistingAttendeeToGatheringAction(
      selectedGathering.id,
      person.id
    );
    setIsAdding(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add member.");
      return;
    }
    toast.success(
      `Added ${person.full_name} to ${selectedGathering.name} database.`
    );
    setIsAddOpen(false);
    await loadWorkspace(selectedGathering.id);
  }

  async function handleToggleFlag(person: GatheringPersonRow) {
    if (!selectedGathering || !canManage) return;
    const nextFlag = !person.follow_up_flagged;
    const res = await toggleGatheringFollowUpFlagAction(
      selectedGathering.id,
      person.id,
      nextFlag
    );
    if (!res.success) {
      toast.error(res.error ?? "Failed to update follow-up flag.");
      return;
    }
    setPeople((prev) =>
      prev.map((p) =>
        p.id === person.id ? { ...p, follow_up_flagged: nextFlag } : p
      )
    );
    toast.success(
      nextFlag
        ? `Flagged ${person.full_name} for follow-up.`
        : `Cleared follow-up flag for ${person.full_name}.`
    );
  }

  function openTransferModal(person: GatheringPersonRow) {
    const firstOther = gatherings.find((g) => g.id !== selectedGatheringId);
    setTargetGatheringId(firstOther?.id ?? "");
    setTransferringPerson(person);
  }

  async function handleConfirmTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!transferringPerson || !selectedGathering || !targetGatheringId) return;
    setIsTransferring(true);
    const res = await transferGatheringMemberAction({
      personId: transferringPerson.id,
      fromGatheringId: selectedGathering.id,
      toGatheringId: targetGatheringId,
    });
    setIsTransferring(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to transfer member.");
      return;
    }
    const targetName =
      gatherings.find((g) => g.id === targetGatheringId)?.name ?? "gathering";
    toast.success(`Transferred ${transferringPerson.full_name} to ${targetName}.`);
    setPeople((prev) => prev.filter((p) => p.id !== transferringPerson.id));
    setTransferringPerson(null);
  }

  async function handleConfirmRemove() {
    if (!removingPerson || !selectedGathering) return;
    setIsRemoving(true);
    const res = await removePersonFromGatheringAction(
      selectedGathering.id,
      removingPerson.id
    );
    setIsRemoving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to remove member from gathering.");
      return;
    }
    toast.success(
      `Removed ${removingPerson.full_name} from ${selectedGathering.name}.`
    );
    setPeople((prev) => prev.filter((p) => p.id !== removingPerson.id));
    setRemovingPerson(null);
  }

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGathering || !noteContent.trim() || !canManage) return;
    setIsSavingNote(true);
    const res = await createGatheringMinistryNoteAction({
      gatheringId: selectedGathering.id,
      personId: notePersonId === "__general__" ? null : notePersonId,
      noteType,
      content: noteContent,
    });
    setIsSavingNote(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to save ministry note.");
      return;
    }
    setNoteContent("");
    setNotePersonId("__general__");
    toast.success("Ministry note saved.");
    await loadNotes(selectedGathering.id);
  }

  async function handleDeleteNote(noteId: string) {
    if (!canManage) return;
    const res = await deleteGatheringMinistryNoteAction(noteId);
    if (!res.success) {
      toast.error(res.error ?? "Failed to delete note.");
      return;
    }
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  }

  const filteredPeople = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        (p.cross_zone ?? "").toLowerCase().includes(q) ||
        (p.mobile_number ?? "").toLowerCase().includes(q)
    );
  }, [people, search]);

  const careItems = React.useMemo(() => {
    return people
      .map((p) => {
        const reasons: string[] = [];
        const missingContact = !p.mobile_number && !p.social_media;
        const noCrossZone = !p.cross_zone;
        const pendingProfile = Boolean(p.is_pending_profile);
        const flagged = Boolean(p.follow_up_flagged);

        if (flagged) reasons.push("Flagged for Follow-Up");
        if (pendingProfile) reasons.push("Pending Profile");
        if (missingContact) reasons.push("Missing Contact Info");
        if (noCrossZone) reasons.push("No Assigned Cross Zone");

        return {
          person: p,
          reasons,
          missingContact,
          noCrossZone,
          pendingProfile,
          flagged,
        };
      })
      .filter((item) => {
        if (item.reasons.length === 0) return false;
        if (careFilter === "missing_contact") return item.missingContact;
        if (careFilter === "no_cross_zone") return item.noCrossZone;
        if (careFilter === "pending_profile") return item.pendingProfile;
        if (careFilter === "flagged") return item.flagged;
        return true;
      });
  }, [people, careFilter]);

  const overviewStats = React.useMemo(() => {
    const connected = people.length;
    const assignedToZone = people.filter((p) => Boolean(p.cross_zone)).length;
    const notAssignedToZone = connected - assignedToZone;
    const communities = people.filter((p) => p.status === "Community").length;
    const personsOfPeace = people.filter(
      (p) => p.status === "Person of Peace"
    ).length;
    const members = people.filter((p) => p.status === "Member").length;
    return {
      connected,
      assignedToZone,
      notAssignedToZone,
      communities,
      personsOfPeace,
      members,
    };
  }, [people]);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 text-primary" />
              Church Levels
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
            Level-based ministry management for care, follow-ups, and ministry notes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!canManage && (
            <Badge variant="outline" className="w-fit gap-1.5">
              <Lock className="h-3 w-3" />
              View Only
            </Badge>
          )}
          <StartTourButton tourId="church_levels" />
        </div>
      </div>

      {/* Gathering Selector */}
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

      {/* Gathering Tabs (Database | Care & Follow-Ups | Ministry Notes | Overview) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "database"}
            onClick={() => handleSelectTab("database")}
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

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "care"}
            onClick={() => handleSelectTab("care")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              activeTab === "care"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <HeartHandshake className="h-4 w-4" />
            Care &amp; Follow-Ups ({careItems.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "notes"}
            onClick={() => handleSelectTab("notes")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              activeTab === "notes"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <NotebookPen className="h-4 w-4" />
            Ministry Notes
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "overview"}
            onClick={() => handleSelectTab("overview")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              activeTab === "overview"
                ? "bg-primary/10 text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <BarChart3 className="h-4 w-4" />
            Overview
          </button>
        </div>

        {canManage && activeTab === "database" && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-tour="cl-add-person"
            onClick={() => {
              emitTutorialAction("cl:add_person");
              setExistingSearch("");
              setIsAddOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Add Person
          </Button>
        )}
      </div>

      {/* TAB 1: DATABASE */}
      {activeTab === "database" && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, mobile, or Cross Zone..."
              className="pl-9"
            />
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading {selectedGathering?.name}...
            </div>
          ) : (
            <Card>
              <CardContent className="p-0">
                {filteredPeople.length === 0 ? (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    No people connected to {selectedGathering?.name} yet.
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards */}
                    <div className="divide-y divide-border md:hidden">
                      {filteredPeople.map((p) => (
                        <div key={p.id} className="space-y-2 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold">
                                  {p.full_name}
                                </p>
                                {p.is_pending_profile && (
                                  <Badge
                                    variant="outline"
                                    className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                                  >
                                    Pending Profile
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {p.mobile_number || "No mobile"} &bull;{" "}
                                {p.cross_zone ?? "No Cross Zone"}
                              </p>
                            </div>
                            <Badge variant="outline" className="text-[11px]">
                              {p.status}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Badge variant="secondary" className="text-[11px]">
                              {p.engagement_stage ?? "Gathering Attendee"}
                            </Badge>
                            <div className="flex items-center gap-1.5">
                              {!p.is_pending_profile && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => setViewingPerson(p)}
                                  title="View details"
                                  aria-label={`View ${p.full_name}`}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canManage && !p.is_pending_profile && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => {
                                    emitTutorialAction("cl:promote_opened");
                                    setPromotingPerson(p);
                                  }}
                                  title="Promote (Level, Role, Special Role)"
                                  aria-label={`Promote ${p.full_name}`}
                                >
                                  <Award className="h-3.5 w-3.5 text-primary" />
                                </Button>
                              )}
                              {canManage && !p.is_pending_profile && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => setCompletingPerson(p)}
                                  title="Edit info"
                                  aria-label={`Edit ${p.full_name}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canManage && p.is_pending_profile && (
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() => setCompletingPerson(p)}
                                >
                                  Complete Profile
                                </Button>
                              )}
                              {canManage && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => openTransferModal(p)}
                                  title="Transfer Gathering"
                                  aria-label={`Transfer ${p.full_name}`}
                                >
                                  <ArrowRightLeft className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canManage && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() => setRemovingPerson(p)}
                                  title="Remove From Gathering"
                                  aria-label={`Remove ${p.full_name} from gathering`}
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canManage && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={
                                    p.follow_up_flagged ? "default" : "outline"
                                  }
                                  className="h-7 text-xs"
                                  onClick={() => void handleToggleFlag(p)}
                                >
                                  <Flag className="h-3 w-3" />
                                  {p.follow_up_flagged ? "Flagged" : "Flag"}
                                </Button>
                              )}
                            </div>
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
                            <TableHead>Cross Zone</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Mobile Number</TableHead>
                            <TableHead>Engagement Stage</TableHead>
                            <TableHead className="w-52" />
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredPeople.map((p) => (
                            <TableRow key={p.id}>
                              <TableCell className="font-medium">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>{p.full_name}</span>
                                  {p.is_pending_profile && (
                                    <Badge
                                      variant="outline"
                                      className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400"
                                    >
                                      Pending Profile
                                    </Badge>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {p.cross_zone ?? "—"}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-xs">
                                  {p.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {p.mobile_number || "—"}
                              </TableCell>
                              <TableCell>
                                <Badge variant="secondary" className="text-xs">
                                  {p.engagement_stage ?? "Gathering Attendee"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  {!p.is_pending_profile && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      onClick={() => setViewingPerson(p)}
                                      title="View details"
                                      aria-label={`View ${p.full_name}`}
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canManage && !p.is_pending_profile && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      onClick={() => {
                                        emitTutorialAction("cl:promote_opened");
                                        setPromotingPerson(p);
                                      }}
                                      title="Promote (Level, Role, Special Role)"
                                      aria-label={`Promote ${p.full_name}`}
                                    >
                                      <Award className="h-3.5 w-3.5 text-primary" />
                                    </Button>
                                  )}
                                  {canManage && !p.is_pending_profile && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      onClick={() => setCompletingPerson(p)}
                                      title="Edit info"
                                      aria-label={`Edit ${p.full_name}`}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canManage && p.is_pending_profile && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-7 text-xs"
                                      onClick={() => setCompletingPerson(p)}
                                    >
                                      Complete Profile
                                    </Button>
                                  )}
                                  {canManage && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      onClick={() => openTransferModal(p)}
                                      title="Transfer Gathering"
                                      aria-label={`Transfer ${p.full_name}`}
                                    >
                                      <ArrowRightLeft className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canManage && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                      onClick={() => setRemovingPerson(p)}
                                      title="Remove From Gathering"
                                      aria-label={`Remove ${p.full_name} from gathering`}
                                    >
                                      <UserMinus className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                  {canManage && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={
                                        p.follow_up_flagged
                                          ? "default"
                                          : "outline"
                                      }
                                      className="h-7 text-xs"
                                      onClick={() => void handleToggleFlag(p)}
                                    >
                                      <Flag className="h-3 w-3" />
                                      {p.follow_up_flagged ? "Flagged" : "Flag"}
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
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
        </div>
      )}

      {/* TAB 2: CARE & FOLLOW-UPS */}
      {activeTab === "care" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All Attention Needed" },
                { id: "flagged", label: "Flagged for Follow-Up" },
                { id: "pending_profile", label: "Pending Profiles" },
                { id: "missing_contact", label: "Missing Contact Info" },
                { id: "no_cross_zone", label: "No Assigned Cross Zone" },
              ] as const
            ).map((f) => (
              <Button
                key={f.id}
                type="button"
                size="sm"
                variant={careFilter === f.id ? "default" : "outline"}
                onClick={() => setCareFilter(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>

          {careItems.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No people currently match this Care &amp; Follow-Up filter.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {careItems.map((item) => (
                <Card key={item.person.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">
                          {item.person.full_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.person.mobile_number || "No mobile"} &bull;{" "}
                          {item.person.cross_zone ?? "No Cross Zone"}
                        </p>
                      </div>
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {item.reasons.map((reason) => (
                        <Badge
                          key={reason}
                          variant="outline"
                          className="border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300"
                        >
                          {reason}
                        </Badge>
                      ))}
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => setViewingPerson(item.person)}
                        >
                          <Eye className="h-3 w-3" />
                          View
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => setCompletingPerson(item.person)}
                        >
                          <Pencil className="h-3 w-3" />
                          {item.pendingProfile ? "Complete Profile" : "Edit"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => {
                            setNotePersonId(item.person.id);
                            setNoteType("Follow-Up Reminder");
                            handleSelectTab("notes");
                          }}
                        >
                          <NotebookPen className="h-3 w-3" />
                          Add Note
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={item.flagged ? "default" : "outline"}
                          className="h-7 text-xs"
                          onClick={() => void handleToggleFlag(item.person)}
                        >
                          <Flag className="h-3 w-3" />
                          {item.flagged ? "Unflag" : "Flag"}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MINISTRY NOTES */}
      {activeTab === "notes" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {canManage && (
            <Card className="lg:col-span-5">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">
                  Add Ministry Note ({selectedGathering?.name})
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <form onSubmit={handleCreateNote} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Note Type</Label>
                    <Select
                      value={noteType}
                      onValueChange={(v) =>
                        setNoteType(v as GatheringMinistryNoteType)
                      }
                    >
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {GATHERING_MINISTRY_NOTE_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Person (Optional)</Label>
                    <Select
                      value={notePersonId}
                      onValueChange={setNotePersonId}
                    >
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__general__">
                          General Level Note
                        </SelectItem>
                        {people.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.full_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="gathering-note-content" className="text-xs">
                      Note
                    </Label>
                    <textarea
                      id="gathering-note-content"
                      rows={4}
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      placeholder="Record observations, ministry conversations, counseling notes, or follow-up reminders..."
                      className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      required
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isSavingNote}
                  >
                    {isSavingNote && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Save Ministry Note
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={canManage ? "lg:col-span-7" : "lg:col-span-12"}>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Ministry Notes Feed
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-0">
              {isLoadingNotes ? (
                <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading notes...
                </div>
              ) : notes.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
                  No ministry notes recorded for {selectedGathering?.name} yet.
                </p>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary" className="text-[11px]">
                          {note.note_type}
                        </Badge>
                        {note.person_name && (
                          <Badge variant="outline" className="text-[11px]">
                            {note.person_name}
                          </Badge>
                        )}
                      </div>
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteNote(note.id)}
                          aria-label="Delete note"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-sm">
                      {note.content}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {note.created_by_name ?? "Leader"} &bull;{" "}
                      {new Date(note.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Connected People", value: overviewStats.connected },
            {
              label: "Assigned to Cross Zone",
              value: overviewStats.assignedToZone,
            },
            {
              label: "Not Assigned to Cross Zone",
              value: overviewStats.notAssignedToZone,
            },
            { label: "Communities", value: overviewStats.communities },
            { label: "Persons of Peace", value: overviewStats.personsOfPeace },
            { label: "Members", value: overviewStats.members },
          ].map((stat) => (
            <Card key={stat.label}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  {stat.label}
                </p>
                <p className="mt-2 text-2xl font-bold tabular-nums">
                  {stat.value.toLocaleString()}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Person Modal (Add From Existing People vs Create New) */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Add Person to {selectedGathering?.name}
            </DialogTitle>
            <DialogDescription>
              Search existing People records or create a new person.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={existingSearch}
                  data-tour="cl-existing-search"
                  onChange={(e) => {
                    setExistingSearch(e.target.value);
                    if (e.target.value.trim().length > 0) {
                      emitTutorialAction("cl:add_from_cross_zone");
                    }
                  }}
                  placeholder="Search by Name, Cross Zone, or Mobile..."
                  className="pl-9"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setIsAddOpen(false);
                  setIsNewPersonModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                New Person
              </Button>
            </div>

            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {existingSearch.trim().length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Type a name, mobile number, or Cross Zone to search.
                </p>
              ) : isSearchingExisting ? (
                <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Searching...
                </div>
              ) : existingResults.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No matching people found.
                </p>
              ) : (
                <>
                  {existingResults.length >= 20 && (
                    <p className="px-1 text-[11px] text-muted-foreground">
                      Showing top 20 matches
                    </p>
                  )}
                  {existingResults.map((person) => {
                    const alreadyInGathering = people.some(
                      (p) => p.id === person.id
                    );
                    return (
                      <div
                        key={person.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {person.full_name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {person.level} &bull;{" "}
                            {person.cross_zone ?? "No Cross Zone"} &bull;{" "}
                            {person.mobile_number || "No mobile"}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={alreadyInGathering ? "secondary" : "outline"}
                          disabled={isAdding || alreadyInGathering}
                          onClick={() =>
                            void handleSelectExistingPerson(person)
                          }
                        >
                          {alreadyInGathering ? "Added" : "Add"}
                        </Button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create New Person */}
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
          if (isSandboxMode) {
            addSandboxGatheringPerson(person);
            return;
          }
          await addExistingAttendeeToGatheringAction(
            selectedGathering.id,
            person.id
          );
        }}
        onSuccess={() => {
          if (selectedGathering) {
            void loadWorkspace(selectedGathering.id);
          }
        }}
      />

      {/* Church Levels Promote Modal (Level | Role | Special Role) */}
      <ChurchLevelPromoteModal
        key={`cl-promote-${promotingPerson?.id ?? "closed"}`}
        person={promotingPerson}
        actorRole={userRole}
        crossZones={allCrossZones}
        open={Boolean(promotingPerson)}
        onOpenChange={(open) => {
          if (!open) setPromotingPerson(null);
        }}
        onSuccess={() => {
          if (selectedGathering) {
            void loadWorkspace(selectedGathering.id);
          }
        }}
      />

      {/* View Person Details & Journey Modal */}
      <ViewPersonModal
        person={viewingPerson}
        open={Boolean(viewingPerson)}
        onOpenChange={(open) => {
          if (!open) setViewingPerson(null);
        }}
        canEdit={canManage}
        userRole={userRole}
        onEdit={(person) => {
          setViewingPerson(null);
          setCompletingPerson(
            people.find((p) => p.id === person.id) ??
              ({ ...person, attendance_count: 0 } as GatheringPersonRow)
          );
        }}
      />

      {/* Complete / Edit Person Profile Modal */}
      <PersonFormModal
        key={`gathering-complete-${completingPerson?.id ?? "none"}`}
        open={Boolean(completingPerson)}
        onOpenChange={(open) => {
          if (!open) setCompletingPerson(null);
        }}
        allowNoCrossZone
        defaultCrossZone={completingPerson?.cross_zone ?? null}
        availableCrossZones={allCrossZones}
        person={
          completingPerson
            ? ({
                ...completingPerson,
                age: completingPerson.age ?? null,
                gender: completingPerson.gender ?? null,
                mobile_number: completingPerson.mobile_number ?? null,
                social_media: completingPerson.social_media ?? null,
                cross_zone: completingPerson.cross_zone ?? null,
                status: completingPerson.status ?? "Community",
                regular_attendee_date:
                  completingPerson.regular_attendee_date ?? null,
                salvation_shared_date:
                  completingPerson.salvation_shared_date ?? null,
                accepted_christ_date:
                  completingPerson.accepted_christ_date ?? null,
                current_action_step:
                  completingPerson.current_action_step ?? null,
                deleted_at: null,
                created_at: "",
                updated_at: "",
              } as Person)
            : null
        }
        onSuccess={() => {
          setCompletingPerson(null);
          if (selectedGathering) {
            void loadWorkspace(selectedGathering.id);
          }
        }}
      />

      {/* Transfer Gathering Modal */}
      <Dialog
        open={Boolean(transferringPerson)}
        onOpenChange={(open) => {
          if (!open) setTransferringPerson(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Transfer Gathering</DialogTitle>
            <DialogDescription>
              Move {transferringPerson?.full_name} from{" "}
              <strong>{selectedGathering?.name}</strong> to another gathering.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmTransfer} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="transfer-target-gathering" className="text-xs">
                Target Gathering
              </Label>
              <Select
                value={targetGatheringId}
                onValueChange={setTargetGatheringId}
              >
                <SelectTrigger id="transfer-target-gathering">
                  <SelectValue placeholder="Select gathering" />
                </SelectTrigger>
                <SelectContent>
                  {gatherings
                    .filter((g) => g.id !== selectedGatheringId)
                    .map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <p className="text-xs text-muted-foreground">
              Attendance history, ministry notes, journey history, and profile
              information are preserved.
            </p>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTransferringPerson(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isTransferring || !targetGatheringId}
              >
                {isTransferring && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Confirm Transfer
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove From Gathering Confirmation Modal */}
      <Dialog
        open={Boolean(removingPerson)}
        onOpenChange={(open) => {
          if (!open) setRemovingPerson(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove From Gathering</DialogTitle>
            <DialogDescription>
              Remove <strong>{removingPerson?.full_name}</strong> from{" "}
              <strong>{selectedGathering?.name}</strong>?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              This only removes their membership from this gathering. Their
              person record, Cross Zone membership, attendance history, and
              action steps are preserved.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRemovingPerson(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isRemoving}
                onClick={() => void handleConfirmRemove()}
              >
                {isRemoving && <Loader2 className="h-4 w-4 animate-spin" />}
                Remove From Gathering
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
