import type { CalendarEvent } from "@/types/calendar";

export type RecurrenceFrequency =
  | "none"
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "custom";

export type MonthlyRecurrenceMode = "day_of_month" | "nth_weekday";
export type RecurrenceEndType = "never" | "until" | "count";

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number; // >= 1
  weekdays: number[]; // 0 (Sun) .. 6 (Sat)
  monthlyMode: MonthlyRecurrenceMode;
  nthWeek: 1 | 2 | 3 | 4 | -1; // -1 = last
  nthWeekday: number; // 0 (Sun) .. 6 (Sat)
  endType: RecurrenceEndType;
  untilDate: string | null; // YYYY-MM-DD in Asia/Manila
  count: number | null;
}

const WEEKDAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const NTH_LABELS: Record<number, string> = {
  1: "1st",
  2: "2nd",
  3: "3rd",
  4: "4th",
  [-1]: "Last",
};

const MAX_VIRTUAL_OCCURRENCES = 400;

/**
 * Formats an ISO timestamp into YYYY-MM-DD in Asia/Manila (UTC+08:00).
 */
export function toManilaDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Extracts HH:mm in Asia/Manila from an ISO timestamp.
 */
export function toManilaTimeHHmm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "08:00";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "08";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour === "24" ? "00" : hour}:${minute}`;
}

/**
 * Builds an ISO timestamp in Asia/Manila (+08:00) from YYYY-MM-DD and HH:mm.
 */
export function manilaDateTimeToIso(dateStr: string, timeHHmm: string): string {
  return new Date(`${dateStr}T${timeHHmm}:00+08:00`).toISOString();
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function getWeekdayOfDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

export function getNthWeekdayInMonth(
  year: number,
  month1To12: number,
  nthWeek: 1 | 2 | 3 | 4 | -1,
  weekday: number
): string | null {
  const daysInMonth = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  const matchingDays: number[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dow = new Date(Date.UTC(year, month1To12 - 1, day)).getUTCDay();
    if (dow === weekday) {
      matchingDays.push(day);
    }
  }
  const targetDay =
    nthWeek === -1
      ? matchingDays[matchingDays.length - 1]
      : matchingDays[nthWeek - 1];
  if (!targetDay) return null;
  return `${year}-${String(month1To12).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

export function getDefaultRecurrenceRule(startDateKey: string): RecurrenceRule {
  const dow = startDateKey ? getWeekdayOfDateKey(startDateKey) : 0;
  return {
    frequency: "none",
    interval: 1,
    weekdays: [dow],
    monthlyMode: "day_of_month",
    nthWeek: 1,
    nthWeekday: dow,
    endType: "never",
    untilDate: null,
    count: 10,
  };
}

export function parseRecurrenceRule(
  raw: string | null | undefined,
  fallbackDateKey = ""
): RecurrenceRule | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RecurrenceRule>;
    if (!parsed || !parsed.frequency || parsed.frequency === "none") {
      return null;
    }
    const base = getDefaultRecurrenceRule(fallbackDateKey);
    return {
      frequency: parsed.frequency,
      interval: Math.max(1, Number(parsed.interval) || 1),
      weekdays:
        Array.isArray(parsed.weekdays) && parsed.weekdays.length > 0
          ? Array.from(new Set(parsed.weekdays.map(Number))).filter(
              (n) => n >= 0 && n <= 6
            )
          : base.weekdays,
      monthlyMode:
        parsed.monthlyMode === "nth_weekday" ? "nth_weekday" : "day_of_month",
      nthWeek:
        parsed.nthWeek === 1 ||
        parsed.nthWeek === 2 ||
        parsed.nthWeek === 3 ||
        parsed.nthWeek === 4 ||
        parsed.nthWeek === -1
          ? parsed.nthWeek
          : 1,
      nthWeekday:
        typeof parsed.nthWeekday === "number" &&
        parsed.nthWeekday >= 0 &&
        parsed.nthWeekday <= 6
          ? parsed.nthWeekday
          : base.nthWeekday,
      endType:
        parsed.endType === "until" || parsed.endType === "count"
          ? parsed.endType
          : "never",
      untilDate: parsed.untilDate ?? null,
      count:
        typeof parsed.count === "number" && parsed.count > 0
          ? parsed.count
          : null,
    };
  } catch {
    return null;
  }
}

export function serializeRecurrenceRule(
  rule: RecurrenceRule | null | undefined
): string | null {
  if (!rule || rule.frequency === "none") return null;
  return JSON.stringify({
    ...rule,
    interval: Math.max(1, rule.interval || 1),
  });
}

export function describeRecurrenceRule(
  rule: RecurrenceRule | null | undefined
): string {
  if (!rule || rule.frequency === "none") return "Does not repeat";

  let base = "";
  switch (rule.frequency) {
    case "daily":
      base = rule.interval > 1 ? `Every ${rule.interval} days` : "Daily";
      break;
    case "weekly": {
      const days = [...rule.weekdays]
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_NAMES_SHORT[d])
        .join(", ");
      base = `Weekly${days ? ` on ${days}` : ""}`;
      break;
    }
    case "biweekly": {
      const days = [...rule.weekdays]
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_NAMES_SHORT[d])
        .join(", ");
      base = `Every 2 weeks${days ? ` on ${days}` : ""}`;
      break;
    }
    case "monthly":
      if (rule.monthlyMode === "nth_weekday") {
        base = `Monthly on the ${NTH_LABELS[rule.nthWeek] ?? "1st"} ${WEEKDAY_NAMES_SHORT[rule.nthWeekday] ?? "Sun"}`;
      } else {
        base = rule.interval > 1 ? `Every ${rule.interval} months` : "Monthly";
      }
      break;
    case "custom": {
      const days = [...rule.weekdays]
        .sort((a, b) => a - b)
        .map((d) => WEEKDAY_NAMES_SHORT[d])
        .join(", ");
      if (rule.monthlyMode === "nth_weekday" && rule.weekdays.length === 0) {
        base = `Monthly (${NTH_LABELS[rule.nthWeek]} ${WEEKDAY_NAMES_SHORT[rule.nthWeekday]})`;
      } else {
        base = `Every ${rule.interval} week(s)${days ? ` on ${days}` : ""}`;
      }
      break;
    }
  }

  if (rule.endType === "until" && rule.untilDate) {
    return `${base} until ${rule.untilDate}`;
  }
  if (rule.endType === "count" && rule.count) {
    return `${base} (${rule.count} times)`;
  }
  return base;
}

/**
 * Generates occurrence YYYY-MM-DD keys starting at `startDateKey` up to `windowEndKey`.
 */
export function generateOccurrenceDateKeys(
  startDateKey: string,
  rule: RecurrenceRule,
  windowEndKey: string,
  maxOccurrences = MAX_VIRTUAL_OCCURRENCES
): string[] {
  if (!startDateKey || rule.frequency === "none") {
    return startDateKey ? [startDateKey] : [];
  }

  const effectiveEndKey =
    rule.endType === "until" && rule.untilDate && rule.untilDate < windowEndKey
      ? rule.untilDate
      : windowEndKey;

  if (effectiveEndKey < startDateKey) {
    return [];
  }

  const maxCount =
    rule.endType === "count" && rule.count && rule.count > 0
      ? Math.min(rule.count, maxOccurrences)
      : maxOccurrences;

  const dates: string[] = [];
  const interval = Math.max(1, rule.interval || 1);

  if (rule.frequency === "daily") {
    let cur = startDateKey;
    while (cur <= effectiveEndKey && dates.length < maxCount) {
      dates.push(cur);
      cur = addDaysToDateKey(cur, interval);
    }
    return dates;
  }

  if (
    rule.frequency === "weekly" ||
    rule.frequency === "biweekly" ||
    rule.frequency === "custom"
  ) {
    const weekStep = rule.frequency === "biweekly" ? 2 : interval;
    const allowedWeekdays = new Set(
      rule.weekdays.length > 0
        ? rule.weekdays
        : [getWeekdayOfDateKey(startDateKey)]
    );

    const startDow = getWeekdayOfDateKey(startDateKey);
    const startSundayKey = addDaysToDateKey(startDateKey, -startDow);
    let weekSundayKey = startSundayKey;

    while (weekSundayKey <= effectiveEndKey && dates.length < maxCount) {
      for (let d = 0; d < 7; d += 1) {
        if (!allowedWeekdays.has(d)) continue;
        const candidate = addDaysToDateKey(weekSundayKey, d);
        if (candidate < startDateKey) continue;
        if (candidate > effectiveEndKey) break;
        dates.push(candidate);
        if (dates.length >= maxCount) break;
      }
      weekSundayKey = addDaysToDateKey(weekSundayKey, weekStep * 7);
    }
    return dates;
  }

  // Monthly
  const [startYear, startMonth, startDay] = startDateKey.split("-").map(Number);
  let monthOffset = 0;
  while (dates.length < maxCount && monthOffset < 240) {
    const totalMonths = (startYear * 12 + (startMonth - 1)) + monthOffset;
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;

    let candidate: string | null = null;
    if (rule.monthlyMode === "nth_weekday") {
      candidate = getNthWeekdayInMonth(y, m, rule.nthWeek, rule.nthWeekday);
    } else {
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const clampedDay = Math.min(startDay, daysInMonth);
      candidate = `${y}-${String(m).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
    }

    if (candidate) {
      if (candidate > effectiveEndKey) break;
      if (candidate >= startDateKey) {
        dates.push(candidate);
      }
    }
    monthOffset += interval;
  }

  return dates;
}

export function previewRecurrenceDates(
  startDateKey: string,
  rule: RecurrenceRule,
  limit = 6
): string[] {
  if (!startDateKey || rule.frequency === "none") return [];
  const horizonEnd = addDaysToDateKey(startDateKey, 730);
  return generateOccurrenceDateKeys(startDateKey, rule, horizonEnd, limit);
}

export function expandRecurringEventForRange(
  parentEvent: CalendarEvent,
  rangeStartIso: string,
  rangeEndIso: string,
  overridesByParentDate: Map<string, CalendarEvent>
): CalendarEvent[] {
  const startDateKey = toManilaDateKey(parentEvent.start_at);
  const rule = parseRecurrenceRule(parentEvent.recurrence_rule, startDateKey);
  if (!rule) return [parentEvent];

  const rangeStartKey = toManilaDateKey(rangeStartIso);
  const rangeEndKey = toManilaDateKey(rangeEndIso);
  const exceptions = new Set(parentEvent.recurrence_exceptions ?? []);

  const durationMs = Math.max(
    0,
    new Date(parentEvent.end_at).getTime() -
      new Date(parentEvent.start_at).getTime()
  );
  const startTimeHHmm = toManilaTimeHHmm(parentEvent.start_at);

  const occurrenceKeys = generateOccurrenceDateKeys(
    startDateKey,
    rule,
    rangeEndKey
  );

  const expanded: CalendarEvent[] = [];
  for (const dateKey of occurrenceKeys) {
    if (dateKey < rangeStartKey || dateKey > rangeEndKey) continue;
    if (exceptions.has(dateKey)) continue;
    if (overridesByParentDate.has(`${parentEvent.id}::${dateKey}`)) continue;

    const occStartIso = parentEvent.is_all_day
      ? manilaDateTimeToIso(dateKey, "00:00")
      : manilaDateTimeToIso(dateKey, startTimeHHmm);
    const occEndIso = parentEvent.is_all_day
      ? manilaDateTimeToIso(dateKey, "23:59")
      : new Date(new Date(occStartIso).getTime() + durationMs).toISOString();

    expanded.push({
      ...parentEvent,
      id: `${parentEvent.id}__${dateKey}`,
      start_at: occStartIso,
      end_at: occEndIso,
      is_recurring: true,
      series_id: parentEvent.id,
      occurrence_date: dateKey,
      is_virtual_occurrence: true,
    });
  }

  return expanded;
}
