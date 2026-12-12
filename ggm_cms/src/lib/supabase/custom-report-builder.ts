import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  BuilderGroupBy,
  BuilderWidgetConfig,
  BuilderWidgetFilters,
  BuilderWidgetResult,
} from "@/lib/reports/custom-builder-types";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import { personalLevelToAttendanceBucket } from "@/types/attendance";
import type { SatelliteChurchWithZones } from "@/types/people";

interface NormalizedRow {
  date: string | null;
  crossZone: string | null;
  church: string | null;
  level: string | null;
  eventType: string | null;
}

function buildZoneToChurchMap(
  churches: SatelliteChurchWithZones[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const c of churches) {
    for (const z of c.cross_zones) {
      map.set(z.name.toLowerCase(), c.name);
    }
  }
  return map;
}

function matchesDateFilters(
  isoDate: string | null,
  filters: BuilderWidgetFilters
): boolean {
  if (!isoDate) {
    return (
      !filters.dateFrom &&
      !filters.dateTo &&
      (!filters.month || filters.month === "all") &&
      (!filters.year || filters.year === "all")
    );
  }
  const dateOnly = isoDate.slice(0, 10);
  if (filters.dateFrom && dateOnly < filters.dateFrom) return false;
  if (filters.dateTo && dateOnly > filters.dateTo) return false;

  const [yStr, mStr] = dateOnly.split("-");
  if (filters.year && filters.year !== "all" && yStr !== filters.year) {
    return false;
  }
  if (filters.month && filters.month !== "all") {
    const monthNum = Number(mStr);
    if (monthNum !== Number(filters.month)) return false;
  }
  return true;
}

function matchesCommonFilters(
  row: NormalizedRow,
  filters: BuilderWidgetFilters
): boolean {
  if (!matchesDateFilters(row.date, filters)) return false;

  if (filters.crossZone && filters.crossZone !== "all") {
    if (
      (row.crossZone ?? "").toLowerCase() !== filters.crossZone.toLowerCase()
    ) {
      return false;
    }
  }

  if (filters.church && filters.church !== "all") {
    if ((row.church ?? "").toLowerCase() !== filters.church.toLowerCase()) {
      return false;
    }
  }

  if (filters.level && filters.level !== "all") {
    const bucket = personalLevelToAttendanceBucket(row.level);
    if (
      row.level !== filters.level &&
      bucket !== filters.level &&
      bucket !== personalLevelToAttendanceBucket(filters.level)
    ) {
      return false;
    }
  }

  if (filters.eventType && filters.eventType !== "all") {
    if (
      (row.eventType ?? "").toLowerCase() !== filters.eventType.toLowerCase()
    ) {
      return false;
    }
  }

  return true;
}

function formatMonthLabel(isoDate: string | null): string {
  if (!isoDate) return "Unknown Month";
  const [y, m] = isoDate.slice(0, 10).split("-");
  if (!y || !m) return "Unknown Month";
  const d = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(d.getTime())) return `${y}-${m}`;
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function aggregateRows(
  rows: NormalizedRow[],
  groupBy: BuilderGroupBy
): BuilderWidgetResult {
  const total = rows.length;
  if (groupBy === "None") {
    return {
      total,
      rows: [{ label: "Total", value: total }],
    };
  }

  const counts = new Map<string, number>();
  for (const r of rows) {
    let key = "Unspecified";
    if (groupBy === "Cross Zone") {
      key = r.crossZone?.trim() || "No Cross Zone";
    } else if (groupBy === "Church") {
      key = r.church?.trim() || "Unassigned Church";
    } else if (groupBy === "Level") {
      key =
        personalLevelToAttendanceBucket(r.level) ??
        r.level?.trim() ??
        "No Level";
    } else if (groupBy === "Event Type") {
      key = r.eventType?.trim() || "Unspecified Event";
    } else if (groupBy === "Month") {
      key = formatMonthLabel(r.date);
    }
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const aggregated = Array.from(counts.entries()).map(([label, value]) => ({
    label,
    value,
  }));

  if (groupBy !== "Month") {
    aggregated.sort((a, b) => b.value - a.value);
  }

  return {
    total,
    rows: aggregated,
  };
}

function formatEventTypeLabel(
  eventType: string | null,
  specialEventType: string | null
): string {
  if (specialEventType?.trim()) return specialEventType.trim();
  if (eventType === "sunday_service") return "Sunday Service";
  if (eventType === "gathering") return "Gathering";
  if (eventType === "special_event") return "Special Event";
  return eventType ?? "Event";
}

export async function executeBuilderWidgetQuery(
  supabase: SupabaseClient,
  widget: BuilderWidgetConfig,
  zoneToChurch: Map<string, string>
): Promise<BuilderWidgetResult> {
  const { dataSource, filters, groupBy } = widget;
  const rows: NormalizedRow[] = [];

  if (dataSource === "Attendance") {
    const [eventsRes, recordsRes] = await Promise.all([
      supabase
        .from("attendance_events")
        .select(
          "id, event_type, special_event_type, event_scope, event_owner, event_date, is_active, is_archived"
        )
        .eq("is_active", true)
        .eq("is_archived", false),
      supabase
        .from("attendance_records")
        .select("event_id, level, cross_zone, checked_in_at"),
    ]);

    const eventById = new Map<
      string,
      {
        event_type: string;
        special_event_type: string | null;
        event_scope: string | null;
        event_owner: string | null;
        event_date: string;
      }
    >();
    for (const ev of (eventsRes.data ?? []) as Array<{
      id: string;
      event_type: string;
      special_event_type: string | null;
      event_scope: string | null;
      event_owner: string | null;
      event_date: string;
    }>) {
      eventById.set(ev.id, ev);
    }

    for (const rec of (recordsRes.data ?? []) as Array<{
      event_id: string;
      level: string | null;
      cross_zone: string | null;
      checked_in_at: string;
    }>) {
      const ev = eventById.get(rec.event_id);
      if (!ev) continue;

      const resolvedChurch =
        (rec.cross_zone
          ? zoneToChurch.get(rec.cross_zone.toLowerCase())
          : null) ??
        (ev.event_scope === "Church" ? ev.event_owner : null) ??
        null;

      const evLabel = formatEventTypeLabel(
        ev.event_type,
        ev.special_event_type
      );

      // Allow filtering by either raw event_type or special_event_type
      const matchesFilterType =
        !filters.eventType ||
        filters.eventType === "all" ||
        ev.event_type.toLowerCase() === filters.eventType.toLowerCase() ||
        (ev.special_event_type ?? "").toLowerCase() ===
          filters.eventType.toLowerCase() ||
        evLabel.toLowerCase() === filters.eventType.toLowerCase();

      if (!matchesFilterType) continue;

      const row: NormalizedRow = {
        date: ev.event_date || rec.checked_in_at,
        crossZone: rec.cross_zone,
        church: resolvedChurch,
        level: rec.level,
        eventType: evLabel,
      };
      if (
        matchesCommonFilters(row, { ...filters, eventType: "all" })
      ) {
        rows.push(row);
      }
    }
    return aggregateRows(rows, groupBy);
  }

  if (dataSource === "Action Steps") {
    let query = supabase
      .from("person_action_steps")
      .select("action_step, created_at, people(cross_zone, level)")
      .is("deleted_at", null);

    if (filters.actionStepType && filters.actionStepType !== "all") {
      query = query.eq("action_step", filters.actionStepType);
    }

    const { data } = await query;
    for (const item of (data ?? []) as Array<{
      action_step: string;
      created_at: string;
      people:
        | { cross_zone?: string | null; level?: string | null }
        | Array<{ cross_zone?: string | null; level?: string | null }>
        | null;
    }>) {
      const rel = Array.isArray(item.people) ? item.people[0] : item.people;
      const cz = rel?.cross_zone ?? null;
      const row: NormalizedRow = {
        date: item.created_at,
        crossZone: cz,
        church: cz ? (zoneToChurch.get(cz.toLowerCase()) ?? null) : null,
        level: rel?.level ?? null,
        eventType: item.action_step,
      };
      if (matchesCommonFilters(row, { ...filters, eventType: "all" })) {
        rows.push(row);
      }
    }
    return aggregateRows(rows, groupBy);
  }

  if (dataSource === "Special Events") {
    const { data } = await supabase
      .from("attendance_events")
      .select(
        "event_type, special_event_type, event_scope, event_owner, event_date"
      )
      .eq("event_type", "special_event")
      .eq("is_active", true)
      .eq("is_archived", false);

    for (const ev of (data ?? []) as Array<{
      event_type: string;
      special_event_type: string | null;
      event_scope: string | null;
      event_owner: string | null;
      event_date: string;
    }>) {
      const cz = ev.event_scope === "Cross Zone" ? ev.event_owner : null;
      const church =
        ev.event_scope === "Church"
          ? ev.event_owner
          : cz
            ? (zoneToChurch.get(cz.toLowerCase()) ?? null)
            : null;
      const lvl = ev.event_scope === "Church Level" ? ev.event_owner : null;
      const row: NormalizedRow = {
        date: ev.event_date,
        crossZone: cz,
        church,
        level: lvl,
        eventType: ev.special_event_type ?? "Special Event",
      };
      if (matchesCommonFilters(row, filters)) {
        rows.push(row);
      }
    }
    return aggregateRows(rows, groupBy);
  }

  // People-based sources: Cross Zones, Church Levels, Members, Communities, Persons of Peace
  let peopleQuery = supabase
    .from("people")
    .select("cross_zone, level, status, created_at")
    .is("deleted_at", null);

  if (dataSource === "Members") {
    peopleQuery = peopleQuery.eq("status", "Member");
  } else if (dataSource === "Communities") {
    peopleQuery = peopleQuery.eq("status", "Community");
  } else if (dataSource === "Persons of Peace") {
    peopleQuery = peopleQuery.eq("status", "Person of Peace");
  }

  const { data: peopleData } = await peopleQuery;
  for (const p of (peopleData ?? []) as Array<{
    cross_zone: string | null;
    level: string | null;
    status: string | null;
    created_at: string;
  }>) {
    if (dataSource === "Cross Zones" && !p.cross_zone) {
      continue;
    }
    const row: NormalizedRow = {
      date: p.created_at,
      crossZone: p.cross_zone,
      church: p.cross_zone
        ? (zoneToChurch.get(p.cross_zone.toLowerCase()) ?? null)
        : null,
      level: p.level,
      eventType: p.status,
    };
    if (matchesCommonFilters(row, { ...filters, eventType: "all" })) {
      rows.push(row);
    }
  }

  return aggregateRows(rows, groupBy);
}

export async function executeCustomWidgetsQueries(
  supabase: SupabaseClient,
  widgets: Array<
    Pick<
      BuilderWidgetConfig,
      "id" | "dataSource" | "filters" | "groupBy"
    >
  >
): Promise<Record<string, BuilderWidgetResult>> {
  if (widgets.length === 0) return {};
  const churches = await getSatelliteChurchesWithZones(supabase);
  const zoneToChurch = buildZoneToChurchMap(churches);

  const entries = await Promise.all(
    widgets.map(async (w) => {
      const result = await executeBuilderWidgetQuery(
        supabase,
        w as BuilderWidgetConfig,
        zoneToChurch
      );
      return [w.id, result] as const;
    })
  );

  return Object.fromEntries(entries);
}
