"use client";

import * as React from "react";
import {
  Calendar,
  Clock,
  Globe,
  Loader2,
  Lock,
  LockOpen,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Route,
  Sparkles,
  StickyNote,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { QrIdCard } from "@/components/attendance/qr-id-card";
import {
  ActionStepBadge,
  LevelBadge,
  StatusBadge,
} from "@/components/cross-zones/status-badge";
import {
  ACTION_STEP_DELETE_REASONS,
  ACTION_STEPS,
  isActionStepWithinEditWindow,
  type ActionStep,
  type ActionStepDeleteReason,
  type Person,
  type PersonActionStep,
  type PersonGatheringAttendanceItem,
  type PersonGatheringMembershipItem,
} from "@/types/people";
import type { UserRole } from "@/types/auth";
import {
  canBypassActionStepLock,
  canModifyActionStep,
} from "@/lib/auth/permissions";
import {
  createPersonActionStepAction,
  deletePersonActionStepAction,
  fetchPersonActionStepsAction,
  fetchPersonJourneyAction,
  unlockPersonActionStepAction,
  updatePersonActionStepAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { cn } from "@/lib/utils";

interface ViewPersonModalProps {
  person: Person | null;
  open: boolean;
  userRole?: UserRole;
  canEdit: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (person: Person) => void;
  onDelete?: (person: Person) => void;
  onJourneyUpdated?: () => void;
}

type ProfileTab = "details" | "journey" | "notes" | "history";

function formatDate(iso: string | null | undefined) {
  if (!iso) return "Not recorded";
  const parsed = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "2-digit",
  });
}

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

export function ViewPersonModal({
  person,
  open,
  userRole = "member",
  canEdit,
  onOpenChange,
  onEdit,
  onDelete,
  onJourneyUpdated,
}: ViewPersonModalProps) {
  const [activeTab, setActiveTab] = React.useState<ProfileTab>("details");
  const [steps, setSteps] = React.useState<PersonActionStep[]>([]);
  const [gatheringAttendances, setGatheringAttendances] = React.useState<
    PersonGatheringAttendanceItem[]
  >([]);
  const [gatheringMemberships, setGatheringMemberships] = React.useState<
    PersonGatheringMembershipItem[]
  >([]);
  const [journeyFilter, setJourneyFilter] = React.useState<
    "all" | "gatherings" | "action_steps" | "milestones"
  >("all");
  const [isLoadingSteps, setIsLoadingSteps] = React.useState(false);

  // Add / Edit Action Step inline form
  const [showStepForm, setShowStepForm] = React.useState(false);
  const [editingStepId, setEditingStepId] = React.useState<string | null>(null);
  const [stepName, setStepName] = React.useState<ActionStep>(ACTION_STEPS[0]);
  const [stepDate, setStepDate] = React.useState(getTodayDateString);
  const [stepRemarks, setStepRemarks] = React.useState("");
  const [isSavingStep, setIsSavingStep] = React.useState(false);
  const [localCurrentStep, setLocalCurrentStep] =
    React.useState<ActionStep | null>(person?.current_action_step ?? null);

  // Soft delete & Admin unlock inline states
  const [deletingStepId, setDeletingStepId] = React.useState<string | null>(
    null
  );
  const [deleteReason, setDeleteReason] =
    React.useState<ActionStepDeleteReason>(ACTION_STEP_DELETE_REASONS[0]);
  const [deleteOtherNote, setDeleteOtherNote] = React.useState("");
  const [isDeletingStep, setIsDeletingStep] = React.useState(false);

  const [unlockingStepId, setUnlockingStepId] = React.useState<string | null>(
    null
  );
  const [unlockReason, setUnlockReason] = React.useState("");
  const [isUnlockingStep, setIsUnlockingStep] = React.useState(false);

  React.useEffect(() => {
    if (!open || !person) return;
    let cancelled = false;

    async function load() {
      if (!person) return;
      setIsLoadingSteps(true);
      const res = await fetchPersonJourneyAction(person.id);
      if (cancelled) return;
      if (res.success && res.data) {
        setSteps(res.data.steps);
        setGatheringAttendances(res.data.gatherings);
        setGatheringMemberships(res.data.memberships);
      }
      setIsLoadingSteps(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [open, person]);

  type JourneyTimelineItem =
    | {
        kind: "gathering_added";
        id: string;
        date: string;
        membership: PersonGatheringMembershipItem;
      }
    | {
        kind: "gathering";
        id: string;
        date: string;
        gathering: PersonGatheringAttendanceItem;
      }
    | {
        kind: "action_step";
        id: string;
        date: string;
        step: PersonActionStep;
      }
    | {
        kind: "milestone";
        id: string;
        date: string;
        label: string;
      };

  const journeyItems = React.useMemo<JourneyTimelineItem[]>(() => {
    if (!person) return [];
    const items: JourneyTimelineItem[] = [];

    for (const m of gatheringMemberships) {
      items.push({
        kind: "gathering_added",
        id: `gathering-added-${m.id}`,
        date: m.added_at.slice(0, 10),
        membership: m,
      });
    }

    for (const g of gatheringAttendances) {
      items.push({
        kind: "gathering",
        id: `gathering-${g.id}`,
        date: g.gathering_date,
        gathering: g,
      });
    }

    for (const s of steps) {
      items.push({
        kind: "action_step",
        id: `step-${s.id}`,
        date: s.action_date,
        step: s,
      });
    }

    if (person.regular_attendee_date) {
      items.push({
        kind: "milestone",
        id: "milestone-regular",
        date: person.regular_attendee_date,
        label: "Became Regular Attendee",
      });
    }
    if (person.salvation_shared_date) {
      items.push({
        kind: "milestone",
        id: "milestone-gospel",
        date: person.salvation_shared_date,
        label: "Gospel Shared",
      });
    }
    if (person.accepted_christ_date) {
      items.push({
        kind: "milestone",
        id: "milestone-christ",
        date: person.accepted_christ_date,
        label: "Accepted Christ",
      });
    }

    return items
      .filter((item) => {
        if (journeyFilter === "gatherings") {
          return item.kind === "gathering" || item.kind === "gathering_added";
        }
        if (journeyFilter === "action_steps") return item.kind === "action_step";
        if (journeyFilter === "milestones") return item.kind === "milestone";
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [
    person,
    gatheringMemberships,
    gatheringAttendances,
    steps,
    journeyFilter,
  ]);

  if (!person) return null;

  function openAddStepForm() {
    setEditingStepId(null);
    setStepName(ACTION_STEPS[0]);
    setStepDate(getTodayDateString());
    setStepRemarks("");
    setShowStepForm(true);
  }

  function openEditStepForm(step: PersonActionStep) {
    setEditingStepId(step.id);
    setStepName(step.action_step);
    setStepDate(step.action_date);
    setStepRemarks(step.remarks ?? "");
    setShowStepForm(true);
  }

  async function handleSaveStep(e: React.FormEvent) {
    e.preventDefault();
    if (!person) return;

    setIsSavingStep(true);
    try {
      const res = editingStepId
        ? await updatePersonActionStepAction(editingStepId, person.id, {
            action_step: stepName,
            action_date: stepDate,
            remarks: stepRemarks,
          })
        : await createPersonActionStepAction(person.id, {
            action_step: stepName,
            action_date: stepDate,
            remarks: stepRemarks,
          });

      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to save action step.");
        return;
      }

      const refreshed = await fetchPersonActionStepsAction(person.id);
      if (refreshed.success && refreshed.data) {
        setSteps(refreshed.data);
      }

      setLocalCurrentStep(res.data.current_action_step);
      setShowStepForm(false);
      setEditingStepId(null);
      toast.success(
        editingStepId ? "Action step updated." : "Action step added to journey."
      );
      onJourneyUpdated?.();
    } finally {
      setIsSavingStep(false);
    }
  }

  async function handleConfirmDeleteStep(stepId: string) {
    if (!person) return;
    const finalReason =
      deleteReason === "Other"
        ? deleteOtherNote.trim()
          ? `Other: ${deleteOtherNote.trim()}`
          : ""
        : deleteReason;

    if (!finalReason) {
      toast.error("Please enter a deletion reason.");
      return;
    }

    setIsDeletingStep(true);
    try {
      const res = await deletePersonActionStepAction(
        stepId,
        person.id,
        finalReason
      );
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to delete action step.");
        return;
      }

      setSteps((prev) => prev.filter((s) => s.id !== stepId));
      setLocalCurrentStep(res.data.current_action_step);
      setDeletingStepId(null);
      setDeleteOtherNote("");
      toast.success("Action step removed and recorded in audit log.");
      onJourneyUpdated?.();
    } finally {
      setIsDeletingStep(false);
    }
  }

  async function handleConfirmUnlockStep(stepId: string) {
    if (!person) return;
    if (!unlockReason.trim()) {
      toast.error("Please provide a reason to unlock this record.");
      return;
    }

    setIsUnlockingStep(true);
    try {
      const res = await unlockPersonActionStepAction(
        stepId,
        person.id,
        unlockReason
      );
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to unlock action step.");
        return;
      }

      setSteps((prev) =>
        prev.map((s) => (s.id === stepId ? res.data! : s))
      );
      setUnlockingStepId(null);
      setUnlockReason("");
      toast.success("Action step unlocked and recorded in audit log.");
    } finally {
      setIsUnlockingStep(false);
    }
  }

  const tabs: { id: ProfileTab; label: string; icon: React.ReactNode }[] = [
    { id: "details", label: "Details", icon: <User className="h-3.5 w-3.5" /> },
    { id: "journey", label: "Journey", icon: <Route className="h-3.5 w-3.5" /> },
    {
      id: "notes",
      label: "Notes",
      icon: <StickyNote className="h-3.5 w-3.5" />,
    },
    { id: "history", label: "History", icon: <Clock className="h-3.5 w-3.5" /> },
  ];

  const stepsWithRemarks = steps.filter(
    (s) => s.remarks && s.remarks.trim().length > 0
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="inset-0 flex h-[100dvh] max-h-[100dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col rounded-none border-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border sm:p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>{person.full_name}</DialogTitle>
              <DialogDescription>
                {person.age} yrs old &bull; {person.gender} &bull;{" "}
                {person.cross_zone}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/50 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === "journey" && steps.length > 0 && (
                <span className="ml-0.5 rounded-full bg-background/20 px-1.5 py-0.2 text-[10px]">
                  {steps.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="min-h-0 flex-1 overflow-y-auto pr-1 sm:max-h-[55vh]">
          {activeTab === "details" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={person.status} />
                <LevelBadge level={person.level} />
                <ActionStepBadge step={localCurrentStep} />
              </div>

              <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <MapPin className="h-4 w-4" />
                    Cross Zone
                  </span>
                  <span className="font-medium">{person.cross_zone}</span>
                </div>

                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Phone className="h-4 w-4" />
                    Mobile Number
                  </span>
                  <span className="font-medium">
                    {person.mobile_number || "Not provided"}
                  </span>
                </div>

                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Globe className="h-4 w-4" />
                    Social Media
                  </span>
                  <span className="max-w-[220px] truncate font-medium">
                    {person.social_media || "Not provided"}
                  </span>
                </div>
              </div>

              {/* Milestones */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Discipleship Milestones
                </h4>
                <div className="divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm">
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-muted-foreground">
                      Regular Attendee Date
                    </span>
                    <span className="font-medium">
                      {formatDate(person.regular_attendee_date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-muted-foreground">
                      Gospel Shared Date
                    </span>
                    <span className="font-medium">
                      {formatDate(person.salvation_shared_date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-muted-foreground">
                      Accepted Christ Date
                    </span>
                    <span className="font-medium">
                      {formatDate(person.accepted_christ_date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="text-muted-foreground">
                      Current Action Step
                    </span>
                    <ActionStepBadge step={localCurrentStep} />
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Attendance QR Card
                </h4>
                <QrIdCard
                  identityKind="person"
                  identityId={person.id}
                  fullName={person.full_name}
                  personalLevel={person.level}
                  compact
                />
              </div>
            </div>
          )}

          {activeTab === "journey" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold">
                    Ministry Journey Timeline
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Newest step automatically updates Current Action Step.
                  </p>
                </div>
                {canEdit && !showStepForm && (
                  <Button size="sm" onClick={openAddStepForm}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Action Step
                  </Button>
                )}
              </div>

              {showStepForm && (
                <form
                  onSubmit={handleSaveStep}
                  className="space-y-3 rounded-xl border border-border bg-muted/30 p-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="step-name">Action Step</Label>
                      <Select
                        value={stepName}
                        onValueChange={(val) => setStepName(val as ActionStep)}
                      >
                        <SelectTrigger id="step-name">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ACTION_STEPS.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="step-date">Action Date</Label>
                      <Input
                        id="step-date"
                        type="date"
                        value={stepDate}
                        onChange={(e) => setStepDate(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="step-remarks">Remarks</Label>
                    <textarea
                      id="step-remarks"
                      rows={2}
                      placeholder="e.g. First home visitation completed..."
                      value={stepRemarks}
                      onChange={(e) => setStepRemarks(e.target.value)}
                      className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowStepForm(false);
                        setEditingStepId(null);
                      }}
                      disabled={isSavingStep}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={isSavingStep}>
                      {isSavingStep && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      {editingStepId ? "Update Step" : "Save Action Step"}
                    </Button>
                  </div>
                </form>
              )}

              {/* Journey Filters */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "gatherings", label: "Gatherings" },
                    { id: "action_steps", label: "Action Steps" },
                    { id: "milestones", label: "Milestones" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setJourneyFilter(f.id)}
                    className={cn(
                      "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      journeyFilter === f.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-accent"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {isLoadingSteps ? (
                <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading journey...
                </div>
              ) : journeyItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  No journey events recorded for this filter.
                </div>
              ) : (
                <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-px before:bg-border">
                  {journeyItems.map((item) => {
                    if (item.kind === "gathering_added") {
                      const m = item.membership;
                      const label = `Added to ${m.gathering_name} Gathering`;
                      return (
                        <div
                          key={item.id}
                          className="relative rounded-lg border border-border bg-card p-3.5 shadow-xs"
                        >
                          <span className="absolute -left-[17px] top-4 h-2.5 w-2.5 rounded-full border-2 border-card bg-indigo-500" />
                          <p className="text-xs font-medium text-muted-foreground">
                            {formatDate(m.added_at)}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                            {label}
                          </p>
                        </div>
                      );
                    }

                    if (item.kind === "gathering") {
                      const g = item.gathering;
                      return (
                        <div
                          key={item.id}
                          className="relative rounded-lg border border-border bg-card p-3.5 shadow-xs"
                        >
                          <span className="absolute -left-[17px] top-4 h-2.5 w-2.5 rounded-full border-2 border-card bg-sky-500" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-1">
                              <p className="text-xs font-medium text-muted-foreground">
                                {formatDate(g.gathering_date)}
                              </p>
                              <p className="flex items-center gap-1.5 text-sm font-semibold">
                                <Sparkles className="h-3.5 w-3.5 text-sky-500" />
                                Attended {g.gathering_name} Gathering
                              </p>
                            </div>
                            {g.is_first_time && (
                              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                First Time
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (item.kind === "milestone") {
                      return (
                        <div
                          key={item.id}
                          className="relative rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5 shadow-xs"
                        >
                          <span className="absolute -left-[17px] top-4 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
                          <p className="text-xs font-medium text-muted-foreground">
                            {formatDate(item.date)}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            {item.label}
                          </p>
                        </div>
                      );
                    }

                    const step = item.step;
                    const withinWindow = isActionStepWithinEditWindow(
                      step.created_at
                    );
                    const isUnlocked = Boolean(step.unlocked_at);
                    const isLocked = !withinWindow && !isUnlocked;
                    const canModifyThisStep =
                      canEdit && canModifyActionStep(userRole, step);
                    const canAdminUnlock =
                      canEdit && isLocked && canBypassActionStepLock(userRole);

                    return (
                      <div
                        key={step.id}
                        className="relative rounded-lg border border-border bg-card p-3.5 shadow-xs"
                      >
                        <span className="absolute -left-[17px] top-4 h-2.5 w-2.5 rounded-full border-2 border-card bg-primary" />
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-medium text-muted-foreground">
                                {formatDate(step.action_date)}
                              </p>
                              {isLocked && (
                                <span
                                  title="This record is older than 30 days and can no longer be modified."
                                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                                >
                                  <Lock className="h-2.5 w-2.5" />
                                  Locked
                                </span>
                              )}
                              {isUnlocked && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                  <LockOpen className="h-2.5 w-2.5" />
                                  Unlocked
                                </span>
                              )}
                            </div>
                            <ActionStepBadge step={step.action_step} />
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {canAdminUnlock && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs text-amber-600 hover:text-amber-700 dark:text-amber-400"
                                onClick={() => {
                                  setDeletingStepId(null);
                                  setUnlockingStepId(step.id);
                                  setUnlockReason("");
                                }}
                                title="Unlock record for correction"
                              >
                                <LockOpen className="h-3 w-3" />
                                Unlock
                              </Button>
                            )}
                            {canModifyThisStep && (
                              <>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => openEditStepForm(step)}
                                  title="Edit action step"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={() => {
                                    setUnlockingStepId(null);
                                    setDeletingStepId(step.id);
                                    setDeleteReason(
                                      ACTION_STEP_DELETE_REASONS[0]
                                    );
                                    setDeleteOtherNote("");
                                  }}
                                  title="Delete action step"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>

                        {step.remarks && (
                          <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">
                            {step.remarks}
                          </p>
                        )}

                        {isLocked && !canBypassActionStepLock(userRole) && (
                          <p className="mt-2 text-[11px] text-muted-foreground">
                            This record is older than 30 days and can no longer
                            be modified.
                          </p>
                        )}

                        {/* Inline Unlock Confirmation (Admin/Pastor) */}
                        {unlockingStepId === step.id && (
                          <div className="mt-3 space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
                            <p className="text-xs font-semibold">
                              Unlock Record (Audited)
                            </p>
                            <Input
                              placeholder="Reason for unlocking this >30-day record..."
                              value={unlockReason}
                              onChange={(e) => setUnlockReason(e.target.value)}
                              className="h-8 text-xs"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => setUnlockingStepId(null)}
                                disabled={isUnlockingStep}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() =>
                                  void handleConfirmUnlockStep(step.id)
                                }
                                disabled={isUnlockingStep}
                              >
                                {isUnlockingStep && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                Confirm Unlock
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* Inline Soft Delete Confirmation with Required Reason */}
                        {deletingStepId === step.id && (
                          <div className="mt-3 space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
                            <p className="text-xs font-semibold text-destructive">
                              Remove Action Step (Soft Delete)
                            </p>
                            <div className="space-y-1.5">
                              <Label className="text-[11px]">
                                Deletion Reason (Required)
                              </Label>
                              <Select
                                value={deleteReason}
                                onValueChange={(val) =>
                                  setDeleteReason(val as ActionStepDeleteReason)
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {ACTION_STEP_DELETE_REASONS.map((r) => (
                                    <SelectItem key={r} value={r}>
                                      {r}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            {deleteReason === "Other" && (
                              <Input
                                placeholder="Specify reason..."
                                value={deleteOtherNote}
                                onChange={(e) =>
                                  setDeleteOtherNote(e.target.value)
                                }
                                className="h-8 text-xs"
                              />
                            )}
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => setDeletingStepId(null)}
                                disabled={isDeletingStep}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() =>
                                  void handleConfirmDeleteStep(step.id)
                                }
                                disabled={isDeletingStep}
                              >
                                {isDeletingStep && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                Confirm Delete
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "notes" && (
            <div className="space-y-3">
              {stepsWithRemarks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  No remarks or ministry notes recorded yet.
                </div>
              ) : (
                stepsWithRemarks.map((step) => (
                  <div
                    key={step.id}
                    className="rounded-lg border border-border bg-muted/20 p-3.5 text-sm"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <ActionStepBadge step={step.action_step} />
                      <span className="text-xs text-muted-foreground">
                        {formatDate(step.action_date)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-foreground/90">
                      {step.remarks}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-3 text-sm">
              <div className="divide-y divide-border rounded-lg border border-border bg-muted/30">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    Record Created
                  </span>
                  <span className="font-medium">
                    {formatDate(person.created_at)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    Last Updated
                  </span>
                  <span className="font-medium">
                    {formatDate(person.updated_at)}
                  </span>
                </div>
              </div>

              {steps.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Recorded Action Steps ({steps.length})
                  </h4>
                  <div className="divide-y divide-border rounded-lg border border-border">
                    {steps.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between px-3.5 py-2 text-xs"
                      >
                        <span className="font-medium">{s.action_step}</span>
                        <span className="text-muted-foreground">
                          {formatDate(s.action_date)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="flex-row flex-wrap items-center justify-end gap-2 border-t border-border pt-3 sm:border-0 sm:pt-0">
          {canEdit && onDelete && (
            <Button
              type="button"
              variant="outline"
              className="mr-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => {
                onOpenChange(false);
                onDelete(person);
              }}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {canEdit && (
            <Button
              onClick={() => {
                onOpenChange(false);
                onEdit(person);
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit Person
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
