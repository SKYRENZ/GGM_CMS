"use client";

import * as React from "react";
import {
  Calendar,
  Clock,
  Globe,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Route,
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
import {
  ActionStepBadge,
  LevelBadge,
  StatusBadge,
} from "@/components/cross-zones/status-badge";
import {
  ACTION_STEPS,
  type ActionStep,
  type Person,
  type PersonActionStep,
} from "@/types/people";
import {
  createPersonActionStepAction,
  fetchPersonActionStepsAction,
  updatePersonActionStepAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { cn } from "@/lib/utils";

interface ViewPersonModalProps {
  person: Person | null;
  open: boolean;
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
  canEdit,
  onOpenChange,
  onEdit,
  onDelete,
  onJourneyUpdated,
}: ViewPersonModalProps) {
  const [activeTab, setActiveTab] = React.useState<ProfileTab>("details");
  const [steps, setSteps] = React.useState<PersonActionStep[]>([]);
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

  React.useEffect(() => {
    if (!open || !person) return;
    let cancelled = false;

    async function load() {
      if (!person) return;
      setIsLoadingSteps(true);
      const res = await fetchPersonActionStepsAction(person.id);
      if (cancelled) return;
      if (res.success && res.data) {
        setSteps(res.data);
      }
      setIsLoadingSteps(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [open, person]);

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
                      Salvation Shared Date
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

              {isLoadingSteps ? (
                <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading journey...
                </div>
              ) : steps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                  No action steps recorded yet.
                </div>
              ) : (
                <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-px before:bg-border">
                  {steps.map((step) => (
                    <div
                      key={step.id}
                      className="relative rounded-lg border border-border bg-card p-3.5 shadow-xs"
                    >
                      <span className="absolute -left-[17px] top-4 h-2.5 w-2.5 rounded-full border-2 border-card bg-primary" />
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground">
                            {formatDate(step.action_date)}
                          </p>
                          <ActionStepBadge step={step.action_step} />
                        </div>
                        {canEdit && (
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
                        )}
                      </div>
                      {step.remarks && (
                        <p className="mt-2 text-sm text-foreground/90 whitespace-pre-wrap">
                          {step.remarks}
                        </p>
                      )}
                    </div>
                  ))}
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
