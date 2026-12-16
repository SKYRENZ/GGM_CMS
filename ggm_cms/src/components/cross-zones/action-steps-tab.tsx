"use client";

import * as React from "react";
import {
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Search,
  Square,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  ActionStepBadge,
  LevelBadge,
  StatusBadge,
} from "@/components/cross-zones/status-badge";
import {
  ACTION_STEPS,
  LEVELS,
  STATUSES,
  type ActionStep,
  type CrossZone,
  type Level,
  type Person,
  type PersonStatus,
} from "@/types/people";
import {
  bulkUpdateActionStepsAction,
  fetchActionStepsPeopleAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { useSyncStatus } from "@/components/providers/query-provider";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";

interface ActionStepsTabProps {
  selectedZone: CrossZone;
  canModify: boolean;
  onUpdated?: () => void;
}

export function ActionStepsTab({
  selectedZone,
  canModify,
  onUpdated,
}: ActionStepsTabProps) {
  const [people, setPeople] = React.useState<Person[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const { runWithBackgroundSync } = useSyncStatus();
  const { isSandboxMode, sandboxPeople, addSandboxActionStep } = useTutorial();

  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [levelFilter, setLevelFilter] = React.useState<Level | "all">("all");
  const [statusFilter, setStatusFilter] = React.useState<PersonStatus | "all">(
    "all"
  );
  const [actionStepFilter, setActionStepFilter] = React.useState<
    ActionStep | "all"
  >("all");

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  const [targetActionStep, setTargetActionStep] = React.useState<ActionStep | null>(
    null
  );
  const [actionDate, setActionDate] = React.useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [remarks, setRemarks] = React.useState<string>("");

  // Mobile Bottom Sheet state
  const [isMobileSheetOpen, setIsMobileSheetOpen] = React.useState(false);
  const [showMobileDatePicker, setShowMobileDatePicker] = React.useState(false);
  const [showMobileAdvanced, setShowMobileAdvanced] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadPeople = React.useCallback(async () => {
    if (isSandboxMode) {
      setIsLoading(false);
      return;
    }
    const res = await fetchActionStepsPeopleAction({
      cross_zone: selectedZone,
      search: debouncedSearch,
      level: levelFilter,
      status: statusFilter,
      action_step: actionStepFilter,
    });
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to load people for Action Steps.");
      setIsLoading(false);
      return;
    }
    setPeople(res.data);
    setIsLoading(false);
  }, [
    isSandboxMode,
    selectedZone,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
  ]);

  React.useEffect(() => {
    if (isSandboxMode) {
      return;
    }
    let cancelled = false;
    async function run() {
      const res = await fetchActionStepsPeopleAction({
        cross_zone: selectedZone,
        search: debouncedSearch,
        level: levelFilter,
        status: statusFilter,
        action_step: actionStepFilter,
      });
      if (cancelled) return;
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load people for Action Steps.");
        setIsLoading(false);
        return;
      }
      setPeople(res.data);
      setIsLoading(false);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [
    isSandboxMode,
    selectedZone,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
  ]);

  const displayedPeople = React.useMemo(() => {
    if (!isSandboxMode) return people;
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
    people,
    sandboxPeople,
    debouncedSearch,
    levelFilter,
    statusFilter,
    actionStepFilter,
  ]);

  const effectiveLoading = isSandboxMode ? false : isLoading;

  const visibleIds = React.useMemo(
    () => displayedPeople.map((p) => p.id),
    [displayedPeople]
  );
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  function togglePerson(id: string) {
    const willSelect = !selectedIds.has(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    if (willSelect) {
      emitTutorialAction("cz:action_step_select_person");
    }
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const id of visibleIds) next.delete(id);
      } else {
        for (const id of visibleIds) next.add(id);
      }
      return next;
    });
  }

  function handleResetFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setLevelFilter("all");
    setStatusFilter("all");
    setActionStepFilter("all");
  }

  async function handleApplyUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!canModify) return;

    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      toast.error("Please select at least one person.");
      return;
    }
    const chosenStep = targetActionStep ?? ACTION_STEPS[0];
    if (!actionDate) {
      toast.error("Action date is required.");
      return;
    }

    if (isSandboxMode) {
      for (const id of ids) {
        addSandboxActionStep(id, chosenStep, actionDate, remarks);
      }
      emitTutorialAction("cz:action_step_saved");
      setSelectedIds(new Set());
      setRemarks("");
      setIsMobileSheetOpen(false);
      setShowMobileDatePicker(false);
      setShowMobileAdvanced(false);
      toast.success(
        `Tutorial Sandbox: Updated "${chosenStep}" for ${ids.length} ${
          ids.length === 1 ? "person" : "people"
        }.`
      );
      onUpdated?.();
      return;
    }

    // Optimistic UI update immediately
    const idSet = new Set(ids);
    setPeople((prev) =>
      prev.map((p) =>
        idSet.has(p.id) ? { ...p, current_action_step: chosenStep } : p
      )
    );
    setSelectedIds(new Set());
    setRemarks("");
    setIsMobileSheetOpen(false);
    setShowMobileDatePicker(false);
    setShowMobileAdvanced(false);

    toast.success(
      `Updated Action Step to "${chosenStep}" for ${ids.length} ${
        ids.length === 1 ? "person" : "people"
      }.`
    );

    void runWithBackgroundSync({
      action: () =>
        bulkUpdateActionStepsAction(ids, selectedZone, {
          action_step: chosenStep,
          action_date: actionDate,
          remarks,
        }),
      offlineKind: "action_step_add",
      offlinePayload: {
        personIds: ids,
        crossZone: selectedZone,
        action_step: chosenStep,
        action_date: actionDate,
        remarks,
      },
      onSynced: () => {
        emitTutorialAction("cz:action_step_saved");
        void loadPeople();
        onUpdated?.();
      },
      onQueuedOffline: () => {
        toast.info("Action Step saved offline — will sync when connected.");
      },
      onError: (msg) => {
        toast.error(msg);
        void loadPeople();
      },
    });
  }

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    levelFilter !== "all" ||
    statusFilter !== "all" ||
    actionStepFilter !== "all";

  return (
    <div className="space-y-2.5 pb-4">
      {/* Compact Filters + Select All Bar */}
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2.5 shadow-xs lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search name or mobile..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
            aria-label="Search people for action steps"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={levelFilter}
            onValueChange={(val) => setLevelFilter(val as Level | "all")}
          >
            <SelectTrigger className="w-[135px]" aria-label="Filter by level">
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
            onValueChange={(val) => setStatusFilter(val as PersonStatus | "all")}
          >
            <SelectTrigger className="w-[150px]" aria-label="Filter by status">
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
              className="w-[165px]"
              aria-label="Filter by current action step"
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

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleSelectAll}
            disabled={displayedPeople.length === 0 || !canModify}
            className="ml-auto"
          >
            {allVisibleSelected ? (
              <>
                <CheckSquare className="h-3.5 w-3.5 text-primary" />
                Deselect All
              </>
            ) : (
              <>
                <Square className="h-3.5 w-3.5" />
                Select All ({displayedPeople.length})
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Primary Content: People Selection List */}
      {effectiveLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : displayedPeople.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <Users className="h-8 w-8 text-muted-foreground" />
          <h3 className="mt-3 text-sm font-semibold">No matching people</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Adjust your filters or add people in the Database tab.
          </p>
        </div>
      ) : (
        <div
          data-tour="cz-action-steps-list"
          className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs"
        >
          {displayedPeople.map((person) => {
            const isChecked = selectedIds.has(person.id);
            return (
              <label
                key={person.id}
                className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40 ${
                  isChecked ? "bg-primary/5" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => togglePerson(person.id)}
                    disabled={!canModify}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {person.full_name}
                    </span>
                    <LevelBadge level={person.level} />
                    <StatusBadge status={person.status} />
                  </div>
                </div>

                <div className="shrink-0">
                  <ActionStepBadge step={person.current_action_step} />
                </div>
              </label>
            );
          })}
        </div>
      )}

      {/* Mobile Compact Sticky Bar (only count + Update Action Step button) */}
      {canModify && selectedIds.size > 0 && (
        <div className="sticky bottom-3 z-30 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-card/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md sm:hidden">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tabular-nums">
              {selectedIds.size} Selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setShowMobileDatePicker(false);
              setShowMobileAdvanced(false);
              setIsMobileSheetOpen(true);
            }}
          >
            Update Action Step
          </Button>
        </div>
      )}

      {/* Mobile Bottom Sheet for Bulk Action Step Update */}
      {canModify && isMobileSheetOpen && (
        <div className="fixed inset-0 z-50 sm:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => !isSaving && setIsMobileSheetOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                Update {selectedIds.size}{" "}
                {selectedIds.size === 1 ? "Person" : "People"}
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsMobileSheetOpen(false)}
                disabled={isSaving}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleApplyUpdate} className="space-y-4">
              {/* Step 4: Large Touch-Friendly Action Step Buttons */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Choose Action Step
                </Label>
                <div className="grid grid-cols-1 gap-2">
                  {ACTION_STEPS.map((step) => {
                    const selected = targetActionStep === step;
                    return (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setTargetActionStep(step)}
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition-colors ${
                          selected
                            ? "border-primary bg-primary/10 text-primary font-semibold"
                            : "border-border bg-background text-foreground hover:bg-muted/50"
                        }`}
                      >
                        <span>{step}</span>
                        {selected && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 5: Date (only shown after selecting an action step; picker hidden unless user taps Change) */}
              {targetActionStep && (
                <div className="space-y-3 border-t border-border pt-3">
                  <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">Date:</span>
                      <span className="font-medium">
                        {actionDate === new Date().toISOString().slice(0, 10)
                          ? `Today (${actionDate})`
                          : actionDate}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMobileDatePicker((prev) => !prev)}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      {showMobileDatePicker ? "Done" : "Change"}
                    </button>
                  </div>

                  {showMobileDatePicker && (
                    <Input
                      type="date"
                      value={actionDate}
                      onChange={(e) => setActionDate(e.target.value)}
                      disabled={isSaving}
                      className="h-11"
                      required
                    />
                  )}

                  {/* Advanced Options (Remarks hidden by default) */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowMobileAdvanced((prev) => !prev)}
                      className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      {showMobileAdvanced ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      Advanced Options
                    </button>

                    {showMobileAdvanced && (
                      <div className="mt-2 space-y-1.5">
                        <Label
                          htmlFor="mobile-action-remarks"
                          className="text-xs text-muted-foreground"
                        >
                          Remarks (Optional)
                        </Label>
                        <textarea
                          id="mobile-action-remarks"
                          rows={2}
                          placeholder="Optional notes..."
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                          disabled={isSaving}
                          maxLength={1000}
                          className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>
                    )}
                  </div>

                  {/* Step 6: Apply Update */}
                  <Button
                    type="submit"
                    className="h-11 w-full text-sm font-semibold"
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Applying Update...
                      </>
                    ) : (
                      "Apply Update"
                    )}
                  </Button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Desktop Sticky Bottom Bulk Action Toolbar (visible when >= 1 person is selected) */}
      {canModify && selectedIds.size > 0 && (
        <div
          data-tour="cz-action-steps-save"
          className="sticky bottom-3 z-30 hidden rounded-xl border border-primary/30 bg-card/95 p-3 shadow-xl backdrop-blur-md sm:block"
        >
          <form onSubmit={handleApplyUpdate} className="space-y-2.5">
            {/* Top row: Selected count + Quick Action Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground tabular-nums">
                  {selectedIds.size}{" "}
                  {selectedIds.size === 1 ? "Person" : "People"} Selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </button>
              </div>

              {/* Quick Action Buttons */}
              <div className="flex flex-wrap items-center gap-1">
                {ACTION_STEPS.map((step) => {
                  const active = targetActionStep === step;
                  return (
                    <button
                      key={step}
                      type="button"
                      onClick={() => setTargetActionStep(step)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-primary bg-primary/15 text-primary font-semibold"
                          : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {step}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom row: Action Step + Date + Remarks + Apply Update */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
              <div className="space-y-1 sm:col-span-3">
                <Label
                  htmlFor="sticky-action-step"
                  className="text-[11px] text-muted-foreground"
                >
                  Action Step
                </Label>
                <Select
                  value={targetActionStep ?? ACTION_STEPS[0]}
                  onValueChange={(val) =>
                    setTargetActionStep(val as ActionStep)
                  }
                  disabled={isSaving}
                >
                  <SelectTrigger id="sticky-action-step" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTION_STEPS.map((step) => (
                      <SelectItem key={step} value={step}>
                        {step}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 sm:col-span-3">
                <Label
                  htmlFor="sticky-action-date"
                  className="text-[11px] text-muted-foreground"
                >
                  Date
                </Label>
                <Input
                  id="sticky-action-date"
                  type="date"
                  value={actionDate}
                  onChange={(e) => setActionDate(e.target.value)}
                  disabled={isSaving}
                  className="h-9"
                  required
                />
              </div>

              <div className="space-y-1 sm:col-span-4">
                <Label
                  htmlFor="sticky-action-remarks"
                  className="text-[11px] text-muted-foreground"
                >
                  Remarks
                </Label>
                <Input
                  id="sticky-action-remarks"
                  placeholder="Optional"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  disabled={isSaving}
                  maxLength={1000}
                  className="h-9"
                />
              </div>

              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  className="h-9 w-full"
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Apply Update"
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
