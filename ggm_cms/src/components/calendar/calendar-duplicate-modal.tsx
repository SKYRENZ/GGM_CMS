"use client";

import * as React from "react";
import { AlertTriangle, Copy, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  ResponsiveDatePicker,
  ResponsiveTimePicker,
} from "@/components/calendar/calendar-date-time-pickers";
import { CalendarRecurrenceEditor } from "@/components/calendar/calendar-recurrence-editor";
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
  checkCalendarConflictsAction,
  duplicateCalendarEventAction,
} from "@/app/(dashboard)/calendar/actions";
import {
  addDaysToDateKey,
  generateOccurrenceDateKeys,
  getDefaultRecurrenceRule,
  serializeRecurrenceRule,
  toManilaDateKey,
  toManilaTimeHHmm,
  type RecurrenceRule,
} from "@/lib/calendar/recurrence";
import { cn } from "@/lib/utils";
import type { CalendarConflictWarning, CalendarEvent } from "@/types/calendar";

type DuplicateMode = "single" | "multiple" | "recurring";

interface CalendarDuplicateModalProps {
  event: CalendarEvent | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDuplicated: () => Promise<void> | void;
}

export function CalendarDuplicateModal({
  event,
  open,
  onOpenChange,
  onDuplicated,
}: CalendarDuplicateModalProps) {
  const baseDate = event ? toManilaDateKey(event.start_at) : "";
  const nextWeek = baseDate ? addDaysToDateKey(baseDate, 7) : "";
  const [mode, setMode] = React.useState<DuplicateMode>("single");
  const [title, setTitle] = React.useState(() => event?.title ?? "");
  const [venue, setVenue] = React.useState(() => event?.venue ?? "");
  const [description, setDescription] = React.useState(
    () => event?.description ?? ""
  );
  const [isAllDay, setIsAllDay] = React.useState(() =>
    Boolean(event?.is_all_day)
  );
  const [startTime, setStartTime] = React.useState(() =>
    event && !event.is_all_day ? toManilaTimeHHmm(event.start_at) : ""
  );
  const [endTime, setEndTime] = React.useState(() =>
    event && !event.is_all_day ? toManilaTimeHHmm(event.end_at) : ""
  );
  const [singleDate, setSingleDate] = React.useState(nextWeek);
  const [multiDates, setMultiDates] = React.useState<string[]>(() =>
    nextWeek ? [nextWeek] : []
  );
  const [pickerDate, setPickerDate] = React.useState(() =>
    nextWeek ? addDaysToDateKey(nextWeek, 7) : ""
  );
  const [recurrenceRule, setRecurrenceRule] = React.useState<RecurrenceRule>(
    () => ({
      ...getDefaultRecurrenceRule(nextWeek),
      frequency: "weekly",
    })
  );
  const [conflicts, setConflicts] = React.useState<CalendarConflictWarning[]>(
    []
  );
  const [isSaving, setIsSaving] = React.useState(false);

  const targetDates = React.useMemo(() => {
    if (mode === "single") return singleDate ? [singleDate] : [];
    if (mode === "multiple") return Array.from(new Set(multiDates)).sort();
    if (recurrenceRule.frequency === "none") {
      return singleDate ? [singleDate] : [];
    }
    return generateOccurrenceDateKeys(
      singleDate,
      recurrenceRule,
      addDaysToDateKey(singleDate, 90),
      12
    );
  }, [mode, singleDate, multiDates, recurrenceRule]);

  const handleCheckConflicts = async () => {
    if (!event || targetDates.length === 0) return;
    const res = await checkCalendarConflictsAction({
      dates: targetDates,
      title,
      venue: venue || null,
      startTime: isAllDay ? null : startTime,
      endTime: isAllDay ? null : endTime,
      isAllDay,
      churchIds:
        event.church_ids ??
        (event.satellite_church_id ? [event.satellite_church_id] : []),
    });
    if (res.success && res.data) {
      setConflicts(res.data);
      if (res.data.length === 0) {
        toast.success("No scheduling conflicts detected.");
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    if (!title.trim()) {
      toast.error("Event title is required.");
      return;
    }
    if (targetDates.length === 0) {
      toast.error("Select at least one target date.");
      return;
    }
    if (!isAllDay && startTime && endTime && endTime <= startTime) {
      toast.error("End time must be after start time.");
      return;
    }

    setIsSaving(true);
    try {
      const serializedRule =
        mode === "recurring" ? serializeRecurrenceRule(recurrenceRule) : null;
      const res = await duplicateCalendarEventAction({
        input: {
          title: title.trim(),
          description: description.trim() || null,
          venue: venue.trim() || null,
          date: targetDates[0]!,
          startTime: isAllDay ? null : startTime || null,
          endTime: isAllDay ? null : endTime || null,
          isAllDay,
          eventType: event.event_type,
          programId: event.program_id ?? null,
          programName: event.program_name ?? null,
          scope: event.scope,
          ownerId: event.owner_id,
          satelliteChurchId: event.satellite_church_id,
          satelliteChurchIds: event.church_ids,
          crossZoneName: event.cross_zone_name,
          ministryLevel: event.ministry_level,
          ministryLevels: event.ministry_levels,
        },
        dates: targetDates,
        recurrenceRule: serializedRule,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to duplicate event.");
        return;
      }

      toast.success(
        mode === "recurring"
          ? "Created recurring series from duplicated event."
          : `Duplicated event to ${targetDates.length} date(s).`
      );
      onOpenChange(false);
      await onDuplicated();
    } finally {
      setIsSaving(false);
    }
  };

  if (!event) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="themed-scrollbar max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        onInteractOutside={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest?.("[data-date-picker-portal='true']")) {
            e.preventDefault();
          }
        }}
        onFocusOutside={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest?.("[data-date-picker-portal='true']")) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-4 w-4 text-primary" />
            Duplicate Event
          </DialogTitle>
          <DialogDescription>
            Copy &ldquo;{event.title}&rdquo; to new date(s) or a recurring
            series without modifying the original event.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Copy Mode Selector */}
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border/60 bg-muted/20 p-1">
            {(
              [
                { id: "single", label: "One Date" },
                { id: "multiple", label: "Multiple Dates" },
                { id: "recurring", label: "Recurring Series" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={cn(
                  "rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                  mode === opt.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Editable Event Details */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="dup-title">Event Title</Label>
              <Input
                id="dup-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {mode === "single" && (
              <div className="space-y-1.5">
                <Label>Target Date</Label>
                <ResponsiveDatePicker
                  value={singleDate}
                  onChange={setSingleDate}
                />
              </div>
            )}

            {mode === "multiple" && (
              <div className="space-y-2">
                <Label>Selected Dates ({multiDates.length})</Label>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <ResponsiveDatePicker
                      value={pickerDate}
                      onChange={setPickerDate}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    onClick={() => {
                      if (!pickerDate) return;
                      if (!multiDates.includes(pickerDate)) {
                        setMultiDates((prev) => [...prev, pickerDate].sort());
                      }
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Date
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {multiDates.map((d) => (
                    <Badge
                      key={d}
                      variant="secondary"
                      className="gap-1 py-1 text-xs"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() =>
                          setMultiDates((prev) => prev.filter((x) => x !== d))
                        }
                        className="ml-0.5 text-muted-foreground hover:text-destructive"
                      >
                        {multiDates.length > 1 ? (
                          <X className="h-3 w-3" />
                        ) : (
                          <Trash2 className="h-3 w-3 opacity-40" />
                        )}
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {mode === "recurring" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Series Start Date</Label>
                  <ResponsiveDatePicker
                    value={singleDate}
                    onChange={setSingleDate}
                  />
                </div>
                <CalendarRecurrenceEditor
                  startDate={singleDate}
                  value={recurrenceRule}
                  onChange={setRecurrenceRule}
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => setIsAllDay(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                <span>All-day / Time not specified</span>
              </label>

              {!isAllDay && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label>Start Time</Label>
                    <ResponsiveTimePicker
                      value={startTime}
                      onChange={setStartTime}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>End Time</Label>
                    <ResponsiveTimePicker
                      value={endTime}
                      onChange={setEndTime}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dup-venue">Venue (Optional)</Label>
              <Input
                id="dup-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Venue"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dup-desc">Description (Optional)</Label>
              <Input
                id="dup-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes..."
              />
            </div>
          </div>

          {/* Conflict Detection Preview */}
          <div className="space-y-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCheckConflicts()}
              className="w-full text-xs"
            >
              Check Conflicts ({targetDates.length} date
              {targetDates.length === 1 ? "" : "s"})
            </Button>

            {conflicts.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <p className="flex items-center gap-1.5 font-semibold text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Possible Scheduling Conflicts (will not block saving)
                </p>
                {conflicts.map((c, idx) => (
                  <p key={`${c.date}-${idx}`} className="text-[11px]">
                    • <strong>{c.date}</strong>: {c.reason} (
                    {c.conflictingTitle})
                  </p>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Duplicating..." : "Save Duplicate(s)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
