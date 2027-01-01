"use client";

import * as React from "react";
import { Repeat } from "lucide-react";
import { ResponsiveDatePicker } from "@/components/calendar/calendar-date-time-pickers";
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
  describeRecurrenceRule,
  getDefaultRecurrenceRule,
  getWeekdayOfDateKey,
  previewRecurrenceDates,
  type MonthlyRecurrenceMode,
  type RecurrenceEndType,
  type RecurrenceFrequency,
  type RecurrenceRule,
} from "@/lib/calendar/recurrence";
import { cn } from "@/lib/utils";

const WEEKDAY_BUTTONS = [
  { value: 0, label: "S", title: "Sunday" },
  { value: 1, label: "M", title: "Monday" },
  { value: 2, label: "T", title: "Tuesday" },
  { value: 3, label: "W", title: "Wednesday" },
  { value: 4, label: "T", title: "Thursday" },
  { value: 5, label: "F", title: "Friday" },
  { value: 6, label: "S", title: "Saturday" },
] as const;

interface CalendarRecurrenceEditorProps {
  startDate: string; // YYYY-MM-DD
  value: RecurrenceRule;
  onChange: (next: RecurrenceRule) => void;
}

export function CalendarRecurrenceEditor({
  startDate,
  value,
  onChange,
}: CalendarRecurrenceEditorProps) {
  const previewDates = React.useMemo(
    () => previewRecurrenceDates(startDate, value, 5),
    [startDate, value]
  );

  const handleFrequencyChange = (freq: RecurrenceFrequency) => {
    if (freq === "none") {
      onChange({ ...getDefaultRecurrenceRule(startDate), frequency: "none" });
      return;
    }
    const dow = startDate ? getWeekdayOfDateKey(startDate) : 0;
    onChange({
      ...value,
      frequency: freq,
      interval: freq === "biweekly" ? 2 : Math.max(1, value.interval || 1),
      weekdays: value.weekdays.length > 0 ? value.weekdays : [dow],
      nthWeekday: value.nthWeekday ?? dow,
    });
  };

  const toggleWeekday = (dow: number) => {
    const exists = value.weekdays.includes(dow);
    const next = exists
      ? value.weekdays.filter((d) => d !== dow)
      : [...value.weekdays, dow].sort((a, b) => a - b);
    onChange({
      ...value,
      weekdays: next.length > 0 ? next : [dow],
    });
  };

  return (
    <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5 text-xs font-semibold">
          <Repeat className="h-3.5 w-3.5 text-primary" />
          Recurrence
        </Label>
        {value.frequency !== "none" && (
          <span className="truncate text-[11px] text-muted-foreground">
            {describeRecurrenceRule(value)}
          </span>
        )}
      </div>

      <Select
        value={value.frequency}
        onValueChange={(v) => handleFrequencyChange(v as RecurrenceFrequency)}
      >
        <SelectTrigger className="h-9 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Does not repeat</SelectItem>
          <SelectItem value="daily">Daily</SelectItem>
          <SelectItem value="weekly">Weekly</SelectItem>
          <SelectItem value="biweekly">Biweekly (Every 2 weeks)</SelectItem>
          <SelectItem value="monthly">Monthly</SelectItem>
          <SelectItem value="custom">Custom</SelectItem>
        </SelectContent>
      </Select>

      {value.frequency !== "none" && (
        <div className="space-y-3 pt-1">
          {/* Custom Interval */}
          {value.frequency === "custom" && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Repeat every</span>
              <Input
                type="number"
                min={1}
                max={52}
                value={value.interval}
                onChange={(e) =>
                  onChange({
                    ...value,
                    interval: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="h-8 w-16 text-center text-xs"
              />
              <span className="text-muted-foreground">week(s)</span>
            </div>
          )}

          {/* Weekday Multi-Select */}
          {(value.frequency === "weekly" ||
            value.frequency === "biweekly" ||
            value.frequency === "custom") && (
            <div className="space-y-1.5">
              <span className="text-[11px] text-muted-foreground">
                Repeat on
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_BUTTONS.map((btn) => {
                  const active = value.weekdays.includes(btn.value);
                  return (
                    <button
                      key={btn.value}
                      type="button"
                      title={btn.title}
                      onClick={() => toggleWeekday(btn.value)}
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Monthly Mode */}
          {value.frequency === "monthly" && (
            <div className="space-y-2">
              <Select
                value={value.monthlyMode}
                onValueChange={(v) =>
                  onChange({
                    ...value,
                    monthlyMode: v as MonthlyRecurrenceMode,
                  })
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="day_of_month">
                    Same day of month
                  </SelectItem>
                  <SelectItem value="nth_weekday">
                    Specific weekday of month (e.g., 1st Sunday)
                  </SelectItem>
                </SelectContent>
              </Select>

              {value.monthlyMode === "nth_weekday" && (
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    value={String(value.nthWeek)}
                    onValueChange={(v) =>
                      onChange({
                        ...value,
                        nthWeek: Number(v) as 1 | 2 | 3 | 4 | -1,
                      })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1st</SelectItem>
                      <SelectItem value="2">2nd</SelectItem>
                      <SelectItem value="3">3rd</SelectItem>
                      <SelectItem value="4">4th</SelectItem>
                      <SelectItem value="-1">Last</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select
                    value={String(value.nthWeekday)}
                    onValueChange={(v) =>
                      onChange({ ...value, nthWeekday: Number(v) })
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Sunday</SelectItem>
                      <SelectItem value="1">Monday</SelectItem>
                      <SelectItem value="2">Tuesday</SelectItem>
                      <SelectItem value="3">Wednesday</SelectItem>
                      <SelectItem value="4">Thursday</SelectItem>
                      <SelectItem value="5">Friday</SelectItem>
                      <SelectItem value="6">Saturday</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* End Condition */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="text-[11px] text-muted-foreground">Ends</span>
              <Select
                value={value.endType}
                onValueChange={(v) =>
                  onChange({ ...value, endType: v as RecurrenceEndType })
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="never">No end date</SelectItem>
                  <SelectItem value="until">On date</SelectItem>
                  <SelectItem value="count">After occurrences</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {value.endType === "until" && (
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">
                  End date
                </span>
                <ResponsiveDatePicker
                  value={value.untilDate || startDate}
                  onChange={(d) => onChange({ ...value, untilDate: d })}
                />
                {value.untilDate && startDate && value.untilDate < startDate && (
                  <p className="text-[11px] text-destructive">
                    End date must be on or after start date ({startDate}).
                  </p>
                )}
              </div>
            )}

            {value.endType === "count" && (
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">
                  Occurrences
                </span>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={value.count ?? 10}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      count: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="h-8 text-xs"
                />
              </div>
            )}
          </div>

          {/* Occurrence Preview */}
          {previewDates.length > 0 && (
            <div className="rounded border border-border/60 bg-background/60 px-2.5 py-2 text-[11px]">
              <span className="font-medium text-foreground">
                Next occurrences:{" "}
              </span>
              <span className="text-muted-foreground">
                {previewDates
                  .map((d) =>
                    new Date(`${d}T00:00:00`).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  )
                  .join(" • ")}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
