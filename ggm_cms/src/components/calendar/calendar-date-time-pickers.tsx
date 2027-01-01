"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const WEEKDAYS_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES_STEP_5 = [
  "00",
  "05",
  "10",
  "15",
  "20",
  "25",
  "30",
  "35",
  "40",
  "45",
  "50",
  "55",
] as const;

function useIsMobile() {
  return React.useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia("(max-width: 767px)");
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false
  );
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function parse24h(hhmm: string): { hour12: number; minute: string; period: "AM" | "PM" } {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) {
    return { hour12: 9, minute: "00", period: "AM" };
  }
  const period: "AM" | "PM" = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return {
    hour12,
    minute: String(Math.max(0, Math.min(59, m))).padStart(2, "0"),
    period,
  };
}

function to24h(hour12: number, minute: string, period: "AM" | "PM"): string {
  let h = hour12 % 12;
  if (period === "PM") h += 12;
  const minNum = Math.max(0, Math.min(59, Number(minute) || 0));
  return `${String(h).padStart(2, "0")}:${String(minNum).padStart(2, "0")}`;
}

interface ResponsiveDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (nextDate: string) => void;
}

export function ResponsiveDatePicker({
  id,
  value,
  onChange,
}: ResponsiveDatePickerProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const portalRef = React.useRef<HTMLDivElement>(null);
  const [popoverCoords, setPopoverCoords] = React.useState<{
    top: number;
    left: number;
  }>({ top: 0, left: 0 });

  const parsedSelected = React.useMemo(() => {
    if (!value) return new Date();
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [value]);

  const [viewYear, setViewYear] = React.useState(parsedSelected.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(
    parsedSelected.getMonth() + 1
  );

  React.useEffect(() => {
    if (!open || isMobile) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!portalRef.current || !portalRef.current.contains(target))
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isMobile]);

  function openPicker() {
    setViewYear(parsedSelected.getFullYear());
    setViewMonth(parsedSelected.getMonth() + 1);
    if (!isMobile && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const popWidth = 288;
      const popHeight = 320;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < popHeight && rect.top > popHeight
          ? Math.max(8, rect.top - popHeight - 6)
          : Math.min(window.innerHeight - popHeight - 8, rect.bottom + 6);
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - popWidth - 8)
      );
      setPopoverCoords({ top, left });
    }
    setOpen(true);
  }

  const todayStr = toIsoDate(new Date());
  const firstDay = new Date(viewYear, viewMonth - 1, 1);
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const startOffset = firstDay.getDay();
  const totalSlots = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const d = new Date(viewYear, viewMonth - 1, 1 - startOffset + i);
    cells.push({
      dateStr: toIsoDate(d),
      dayNum: d.getDate(),
      inMonth: d.getMonth() + 1 === viewMonth,
    });
  }

  const monthTitle = new Date(viewYear, viewMonth - 1, 1).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" }
  );

  const displayLabel = value
    ? parsedSelected.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Select date";

  const calendarContent = (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={() => {
            if (viewMonth === 1) {
              setViewYear((y) => y - 1);
              setViewMonth(12);
            } else {
              setViewMonth((m) => m - 1);
            }
          }}
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-xs font-semibold">{monthTitle}</span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={() => {
            if (viewMonth === 12) {
              setViewYear((y) => y + 1);
              setViewMonth(1);
            } else {
              setViewMonth((m) => m + 1);
            }
          }}
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS_SHORT.map((w) => (
          <span
            key={w}
            className="text-[10px] font-semibold uppercase text-muted-foreground"
          >
            {w}
          </span>
        ))}
        {cells.map((c) => {
          const isSelected = c.dateStr === value;
          const isToday = c.dateStr === todayStr;
          return (
            <button
              key={c.dateStr}
              type="button"
              onClick={() => {
                onChange(c.dateStr);
                setOpen(false);
              }}
              className={cn(
                "flex items-center justify-center rounded-md text-xs font-medium transition-colors cursor-pointer",
                isMobile ? "h-10" : "h-8",
                isSelected
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : isToday
                    ? "border border-primary/50 bg-primary/10 text-primary"
                    : c.inMonth
                      ? "hover:bg-muted text-foreground"
                      : "text-muted-foreground/45 hover:bg-muted/50"
              )}
            >
              {c.dayNum}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-border pt-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          onClick={() => {
            onChange(todayStr);
            setOpen(false);
          }}
        >
          Today
        </Button>
        {isMobile && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-3 text-xs"
            onClick={() => setOpen(false)}
          >
            Done
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <Button
        id={id}
        type="button"
        variant="outline"
        onClick={() => (open ? setOpen(false) : openPicker())}
        className="h-9 w-full justify-start gap-2 px-3 text-xs font-normal"
      >
        <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">{displayLabel}</span>
      </Button>

      {open &&
        !isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={portalRef}
            data-date-picker-portal="true"
            style={{
              top: popoverCoords.top,
              left: popoverCoords.left,
              pointerEvents: "auto",
            }}
            className="pointer-events-auto fixed z-[120] w-72 rounded-xl border border-border bg-popover p-3 shadow-2xl"
          >
            {calendarContent}
          </div>,
          document.body
        )}

      {open && isMobile && (
        <div
          data-date-picker-portal="true"
          style={{ pointerEvents: "auto" }}
          className="pointer-events-auto fixed inset-0 z-[120] flex items-end"
        >
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full rounded-t-2xl border-t border-border bg-card p-4 pb-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Select Date</span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {calendarContent}
          </div>
        </div>
      )}
    </div>
  );
}

interface ResponsiveTimePickerProps {
  id?: string;
  value: string; // HH:mm (24h) or ""
  onChange: (nextTime: string) => void;
  placeholder?: string;
}

export function ResponsiveTimePicker({
  id,
  value,
  onChange,
  placeholder = "Select time...",
}: ResponsiveTimePickerProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = React.useState(false);
  const [typedInput, setTypedInput] = React.useState("");
  const containerRef = React.useRef<HTMLDivElement>(null);
  const portalRef = React.useRef<HTMLDivElement>(null);
  const [popoverCoords, setPopoverCoords] = React.useState<{
    top: number;
    left: number;
  }>({ top: 0, left: 0 });

  const { hour12, minute, period } = React.useMemo(
    () => parse24h(value),
    [value]
  );

  React.useEffect(() => {
    if (!open || isMobile) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!portalRef.current || !portalRef.current.contains(target))
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isMobile]);

  function openPicker() {
    setTypedInput(value.trim() ? formatTime12h(value) : "");
    if (!isMobile && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const popWidth = 288;
      const popHeight = 290;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow < popHeight && rect.top > popHeight
          ? Math.max(8, rect.top - popHeight - 6)
          : Math.min(window.innerHeight - popHeight - 8, rect.bottom + 6);
      const left = Math.max(
        8,
        Math.min(rect.right - popWidth, window.innerWidth - popWidth - 8)
      );
      setPopoverCoords({ top, left });
    }
    setOpen(true);
  }

  function commitTyped(raw: string) {
    const match = raw
      .trim()
      .match(/^(\d{1,2})(?::(\d{1,2}))?\s*(am|pm)?$/i);
    if (!match) return;
    let h = Number(match[1]);
    const m = Math.max(0, Math.min(59, Number(match[2] ?? "0")));
    const ap = match[3]?.toUpperCase();
    if (ap === "AM" || ap === "PM") {
      if (h < 1 || h > 12) return;
      onChange(to24h(h, String(m).padStart(2, "0"), ap));
    } else if (h >= 0 && h <= 23) {
      h = Math.max(0, Math.min(23, h));
      onChange(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
      );
    }
  }

  const timeContent = (
    <div className="space-y-3">
      {/* Direct Typing + AM/PM */}
      <div className="flex items-center gap-2">
        <Input
          value={typedInput}
          onChange={(e) => {
            setTypedInput(e.target.value);
            commitTyped(e.target.value);
          }}
          placeholder="e.g. 9:30 AM"
          className="h-8 flex-1 text-xs"
        />
        <div className="inline-flex rounded-md border border-border p-0.5">
          {(["AM", "PM"] as const).map((ap) => (
            <button
              key={ap}
              type="button"
              onClick={() => {
                const next = to24h(hour12, minute, ap);
                onChange(next);
                setTypedInput(formatTime12h(next));
              }}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                period === ap
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {ap}
            </button>
          ))}
        </div>
      </div>

      {/* Hour & Minute Selectors */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
            Hour
          </p>
          <div className="grid grid-cols-3 gap-1">
            {HOURS_12.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => {
                  const next = to24h(h, minute, period);
                  onChange(next);
                  setTypedInput(formatTime12h(next));
                }}
                className={cn(
                  "rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  hour12 === h
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/40 hover:bg-muted"
                )}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
            Minute
          </p>
          <div className="grid grid-cols-3 gap-1">
            {MINUTES_STEP_5.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  const next = to24h(hour12, m, period);
                  onChange(next);
                  setTypedInput(formatTime12h(next));
                }}
                className={cn(
                  "rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  minute === m
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/40 hover:bg-muted"
                )}
              >
                :{m}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end border-t border-border pt-2">
        <Button
          type="button"
          size="sm"
          className="h-7 px-3 text-xs"
          onClick={() => setOpen(false)}
        >
          Done
        </Button>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <Button
        id={id}
        type="button"
        variant="outline"
        onClick={() => (open ? setOpen(false) : openPicker())}
        className="h-9 w-full justify-start gap-2 px-3 text-xs font-normal"
      >
        <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span
          className={cn(
            "truncate tabular-nums",
            !value.trim() && "text-muted-foreground"
          )}
        >
          {value.trim() ? formatTime12h(value) : placeholder}
        </span>
      </Button>

      {open &&
        !isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={portalRef}
            data-date-picker-portal="true"
            style={{
              top: popoverCoords.top,
              left: popoverCoords.left,
              pointerEvents: "auto",
            }}
            className="pointer-events-auto fixed z-[120] w-72 rounded-xl border border-border bg-popover p-3 shadow-2xl"
          >
            {timeContent}
          </div>,
          document.body
        )}

      {open && isMobile && (
        <div
          data-date-picker-portal="true"
          style={{ pointerEvents: "auto" }}
          className="pointer-events-auto fixed inset-0 z-[120] flex items-end"
        >
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full rounded-t-2xl border-t border-border bg-card p-4 pb-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Select Time</span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {timeContent}
          </div>
        </div>
      )}
    </div>
  );
}
