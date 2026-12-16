import type { SupabaseClient } from "@supabase/supabase-js";
import { canCustomExport, getReportScope } from "@/lib/auth/permissions";
import {
  EXPORT_DATA_SOURCES,
  type CustomExportConfig,
  type CustomExportQueryResponse,
  type CustomExportResultRow,
  type ExportFilterCondition,
} from "@/lib/export/custom-export-types";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import type { UserProfile } from "@/types/auth";

function parseNameParts(fullName: string | null | undefined): {
  first_name: string;
  middle_name: string;
  last_name: string;
} {
  const raw = (fullName ?? "").trim();
  if (!raw) return { first_name: "", middle_name: "", last_name: "" };

  // Handle "Last, First Middle" format
  if (raw.includes(",")) {
    const [lastPart, restPart] = raw.split(",").map((s) => s.trim());
    const tokens = (restPart ?? "").split(/\s+/).filter(Boolean);
    return {
      first_name: tokens[0] ?? "",
      middle_name: tokens.length > 1 ? tokens.slice(1).join(" ") : "",
      last_name: lastPart ?? "",
    };
  }

  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return { first_name: parts[0], middle_name: "", last_name: "" };
  }
  if (parts.length === 2) {
    return { first_name: parts[0], middle_name: "", last_name: parts[1] };
  }
  return {
    first_name: parts[0],
    middle_name: parts.slice(1, -1).join(" "),
    last_name: parts[parts.length - 1],
  };
}

function toIsoDateOnly(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val).trim();
  if (!str) return "";
  return str.slice(0, 10);
}

function matchesFilter(
  row: CustomExportResultRow,
  filter: ExportFilterCondition
): boolean {
  const raw = row[filter.field];
  const str =
    raw === null || raw === undefined
      ? ""
      : typeof raw === "boolean"
        ? raw
          ? "Yes"
          : "No"
        : String(raw).trim();
  const normalized = str.toLowerCase();
  const target = (filter.value ?? "").trim().toLowerCase();

  switch (filter.operator) {
    case "is":
      return normalized === target;
    case "is_not":
      return normalized !== target;
    case "contains":
      return normalized.includes(target);
    case "does_not_contain":
      return !normalized.includes(target);
    case "is_empty":
      return str.length === 0;
    case "is_not_empty":
      return str.length > 0;
    case "date_before": {
      const d = toIsoDateOnly(raw);
      return Boolean(d && filter.value && d < filter.value);
    }
    case "date_after": {
      const d = toIsoDateOnly(raw);
      return Boolean(d && filter.value && d > filter.value);
    }
    case "date_between": {
      const d = toIsoDateOnly(raw);
      if (!d) return false;
      if (filter.value && d < filter.value) return false;
      if (filter.valueEnd && d > filter.valueEnd) return false;
      return true;
    }
    default:
      return true;
  }
}

function compareValues(
  a: unknown,
  b: unknown,
  direction: "asc" | "desc"
): number {
  const dir = direction === "desc" ? -1 : 1;
  if (a === b) return 0;
  if (a === null || a === undefined || a === "") return 1 * dir;
  if (b === null || b === undefined || b === "") return -1 * dir;

  if (typeof a === "number" && typeof b === "number") {
    return (a - b) * dir;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true }) * dir;
}

export async function executeCustomExportQuery(
  supabase: SupabaseClient,
  profile: UserProfile,
  config: CustomExportConfig,
  options: { previewOnly?: boolean } = {}
): Promise<CustomExportQueryResponse> {
  if (!canCustomExport(profile.role)) {
    throw new Error("You do not have permission to use Custom Export.");
  }

  const churches = await getSatelliteChurchesWithZones(supabase);
  const scope = getReportScope(profile);

  // Determine authorized Satellite Churches & Cross Zones on the backend
  let authorizedChurchIds: Set<string> | null = null;
  if (profile.role === "level_pastor" || profile.role === "level_head") {
    let lockedId = scope.lockedChurchId;
    if (!lockedId) {
      lockedId =
        churches.find((c) =>
          c.cross_zones.some((z) => z.name === profile.assigned_cross_zone)
        )?.id ?? "__unassigned__";
    }
    authorizedChurchIds = new Set([lockedId]);
  }

  const authorizedChurches = authorizedChurchIds
    ? churches.filter((c) => authorizedChurchIds.has(c.id))
    : churches;

  const authorizedZoneNames = new Set<string>();
  const churchByZone = new Map<string, string>();
  const leaderByZone = new Map<string, string>();

  for (const ch of authorizedChurches) {
    for (const z of ch.cross_zones) {
      authorizedZoneNames.add(z.name);
      churchByZone.set(z.name, ch.name);
      const leaderLabel =
        z.leader_names && z.leader_names.length > 0
          ? z.leader_names.join(", ")
          : z.leader_name ?? "";
      leaderByZone.set(z.name, leaderLabel);
    }
  }

  // Intersect requested scope with authorized scope
  let targetZones: Set<string> = new Set(authorizedZoneNames);
  if (config.scopeMode === "churches" && config.selectedChurchIds.length > 0) {
    const selectedSet = new Set(config.selectedChurchIds);
    targetZones = new Set(
      authorizedChurches
        .filter((c) => selectedSet.has(c.id))
        .flatMap((c) => c.cross_zones.map((z) => z.name))
    );
  } else if (
    config.scopeMode === "zones" &&
    config.selectedCrossZones.length > 0
  ) {
    targetZones = new Set(
      config.selectedCrossZones.filter((z) => authorizedZoneNames.has(z))
    );
  }

  const targetZoneList = Array.from(targetZones);
  const targetLevels =
    config.scopeMode === "levels" && config.selectedLevels.length > 0
      ? config.selectedLevels
      : null;

  const isChurchScoped = authorizedChurchIds !== null;
  let rawRows: CustomExportResultRow[] = [];

  if (config.dataSource === "people") {
    if (targetZoneList.length > 0 || !isChurchScoped) {
      let query = supabase
        .from("people")
        .select(
          "id, full_name, age, gender, mobile_number, social_media, cross_zone, level, status, engagement_stage, leadership_role, special_roles, is_pending_profile, regular_attendee_date, salvation_shared_date, accepted_christ_date, current_action_step, created_at, updated_at"
        )
        .is("deleted_at", null)
        .limit(5000);

      if (
        isChurchScoped ||
        config.scopeMode === "churches" ||
        config.scopeMode === "zones"
      ) {
        query =
          targetZoneList.length > 0
            ? query.in("cross_zone", targetZoneList)
            : query.eq("cross_zone", "__none__");
      }
      if (targetLevels) {
        query = query.in("level", targetLevels);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Failed to export People: ${error.message}`);
      }

      rawRows = (data ?? []).map((p) => {
        const zone = (p.cross_zone as string | null) ?? "";
        const nameParts = parseNameParts(p.full_name as string);
        return {
          full_name: p.full_name,
          ...nameParts,
          mobile_number: p.mobile_number ?? "",
          social_media: p.social_media ?? "",
          age: p.age ?? null,
          gender: p.gender ?? "",
          satellite_church: zone ? churchByZone.get(zone) ?? "" : "",
          cross_zone: zone,
          level: p.level ?? "",
          status: p.status ?? "",
          engagement_stage: p.engagement_stage ?? "",
          assigned_leader: zone ? leaderByZone.get(zone) ?? "" : "",
          leadership_role: p.leadership_role ?? "",
          special_roles: Array.isArray(p.special_roles)
            ? p.special_roles.join(", ")
            : "",
          current_action_step: p.current_action_step ?? "",
          salvation_shared_date: toIsoDateOnly(p.salvation_shared_date),
          accepted_christ_date: toIsoDateOnly(p.accepted_christ_date),
          regular_attendee_date: toIsoDateOnly(p.regular_attendee_date),
          is_person_of_peace:
            p.status === "Person of Peace" ||
            p.engagement_stage === "Person of Peace",
          is_member:
            p.status === "Member" || p.engagement_stage === "Member",
          is_pending_profile: Boolean(p.is_pending_profile),
          created_at: toIsoDateOnly(p.created_at),
          updated_at: toIsoDateOnly(p.updated_at),
        };
      });
    }
  } else if (config.dataSource === "action_steps") {
    if (targetZoneList.length > 0 || !isChurchScoped) {
      let peopleQuery = supabase
        .from("people")
        .select("id, full_name, cross_zone, level, status")
        .is("deleted_at", null);

      if (
        isChurchScoped ||
        config.scopeMode === "churches" ||
        config.scopeMode === "zones"
      ) {
        peopleQuery =
          targetZoneList.length > 0
            ? peopleQuery.in("cross_zone", targetZoneList)
            : peopleQuery.eq("cross_zone", "__none__");
      }
      if (targetLevels) {
        peopleQuery = peopleQuery.in("level", targetLevels);
      }

      const [peopleRes, stepsRes] = await Promise.all([
        peopleQuery,
        supabase
          .from("person_action_steps")
          .select("id, person_id, action_step, action_date, notes, created_at")
          .is("deleted_at", null)
          .order("action_date", { ascending: false })
          .limit(8000),
      ]);

      if (peopleRes.error) {
        throw new Error(`Failed to load people: ${peopleRes.error.message}`);
      }
      if (stepsRes.error) {
        throw new Error(`Failed to load action steps: ${stepsRes.error.message}`);
      }

      const peopleMap = new Map(
        (peopleRes.data ?? []).map((p) => [p.id as string, p])
      );

      for (const s of stepsRes.data ?? []) {
        const person = peopleMap.get(s.person_id as string);
        if (!person) continue;
        const zone = (person.cross_zone as string | null) ?? "";
        rawRows.push({
          full_name: person.full_name,
          satellite_church: zone ? churchByZone.get(zone) ?? "" : "",
          cross_zone: zone,
          level: person.level ?? "",
          status: person.status ?? "",
          assigned_leader: zone ? leaderByZone.get(zone) ?? "" : "",
          action_step: s.action_step,
          action_date: toIsoDateOnly(s.action_date),
          notes: s.notes ?? "",
          created_at: toIsoDateOnly(s.created_at),
        });
      }
    }
  } else if (config.dataSource === "monthly_summaries") {
    if (targetZoneList.length > 0) {
      const { data, error } = await supabase
        .from("cross_zone_monthly_summaries")
        .select(
          "id, cross_zone, year, month, previous_update, challenges, next_plan, action_steps, prayer_requests, updated_at"
        )
        .in("cross_zone", targetZoneList)
        .order("year", { ascending: false })
        .order("month", { ascending: false })
        .limit(2000);

      if (error) {
        throw new Error(`Failed to export Monthly Summaries: ${error.message}`);
      }

      rawRows = (data ?? []).map((s) => {
        const zone = s.cross_zone as string;
        const monthLabel = new Date(
          Number(s.year),
          Number(s.month) - 1,
          1
        ).toLocaleDateString("en-US", { month: "long", year: "numeric" });
        return {
          satellite_church: churchByZone.get(zone) ?? "",
          cross_zone: zone,
          assigned_leader: leaderByZone.get(zone) ?? "",
          period: monthLabel,
          year: Number(s.year),
          month: Number(s.month),
          previous_update: s.previous_update ?? "",
          challenges: s.challenges ?? "",
          next_plan: s.next_plan ?? "",
          action_steps: s.action_steps ?? "",
          prayer_requests: s.prayer_requests ?? "",
          updated_at: toIsoDateOnly(s.updated_at),
        };
      });
    }
  } else if (config.dataSource === "attendance_records") {
    if (targetZoneList.length > 0 || !isChurchScoped) {
      let query = supabase
        .from("attendance_records")
        .select(
          "id, person_name, cross_zone, level, check_in_method, checked_in_at, attendance_events(title, event_type, event_date, event_scope)"
        )
        .order("checked_in_at", { ascending: false })
        .limit(8000);

      if (
        isChurchScoped ||
        config.scopeMode === "churches" ||
        config.scopeMode === "zones"
      ) {
        query =
          targetZoneList.length > 0
            ? query.in("cross_zone", targetZoneList)
            : query.eq("cross_zone", "__none__");
      }
      if (targetLevels) {
        query = query.in("level", targetLevels);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(`Failed to export Attendance Records: ${error.message}`);
      }

      rawRows = (data ?? []).map((r) => {
        const zone = (r.cross_zone as string | null) ?? "";
        const evRel = Array.isArray(r.attendance_events)
          ? r.attendance_events[0]
          : r.attendance_events;
        const ev = evRel as {
          title?: string;
          event_type?: string;
          event_date?: string;
          event_scope?: string | null;
        } | null;
        return {
          person_name: r.person_name ?? "",
          satellite_church: zone ? churchByZone.get(zone) ?? "" : "",
          cross_zone: zone,
          level: r.level ?? "",
          event_title: ev?.title ?? "",
          event_type: ev?.event_type ?? "",
          event_date: toIsoDateOnly(ev?.event_date),
          event_scope: ev?.event_scope ?? "",
          check_in_method: r.check_in_method ?? "",
          checked_in_at: toIsoDateOnly(r.checked_in_at),
        };
      });
    }
  } else if (config.dataSource === "church_level_memberships") {
    if (targetZoneList.length > 0 || !isChurchScoped) {
      const [gatheringsRes, membersRes, peopleRes] = await Promise.all([
        supabase.from("gatherings").select("id, name").eq("is_active", true),
        supabase
          .from("gathering_members")
          .select("gathering_id, person_id, follow_up_flagged, created_at")
          .limit(8000),
        (() => {
          let pq = supabase
            .from("people")
            .select(
              "id, full_name, cross_zone, level, status, engagement_stage, mobile_number"
            )
            .is("deleted_at", null);
          if (
            isChurchScoped ||
            config.scopeMode === "churches" ||
            config.scopeMode === "zones"
          ) {
            pq =
              targetZoneList.length > 0
                ? pq.in("cross_zone", targetZoneList)
                : pq.eq("cross_zone", "__none__");
          }
          if (targetLevels) {
            pq = pq.in("level", targetLevels);
          }
          return pq;
        })(),
      ]);

      if (gatheringsRes.error || membersRes.error || peopleRes.error) {
        throw new Error(
          gatheringsRes.error?.message ??
            membersRes.error?.message ??
            peopleRes.error?.message ??
            "Failed to export Church Level Memberships."
        );
      }

      const gatheringNameById = new Map(
        (gatheringsRes.data ?? []).map((g) => [g.id as string, g.name as string])
      );
      const peopleById = new Map(
        (peopleRes.data ?? []).map((p) => [p.id as string, p])
      );

      for (const m of membersRes.data ?? []) {
        const person = peopleById.get(m.person_id as string);
        if (!person) continue;
        const zone = (person.cross_zone as string | null) ?? "";
        rawRows.push({
          full_name: person.full_name,
          gathering_name: gatheringNameById.get(m.gathering_id as string) ?? "",
          satellite_church: zone ? churchByZone.get(zone) ?? "" : "",
          cross_zone: zone,
          level: person.level ?? "",
          status: person.status ?? "",
          engagement_stage: person.engagement_stage ?? "",
          mobile_number: person.mobile_number ?? "",
          follow_up_flagged: Boolean(m.follow_up_flagged),
          joined_at: toIsoDateOnly(m.created_at),
        });
      }
    }
  }

  // Apply custom filters
  const activeFilters = config.filters.filter((f) => Boolean(f.field));
  const filteredRows =
    activeFilters.length > 0
      ? rawRows.filter((row) =>
          activeFilters.every((filter) => matchesFilter(row, filter))
        )
      : rawRows;

  // Apply Grouping + Sorting
  const meta = EXPORT_DATA_SOURCES[config.dataSource];
  const sortField = meta.sortableFields.includes(config.sort.field)
    ? config.sort.field
    : meta.defaultSortField;

  const sortedRows = [...filteredRows].sort((a, b) => {
    for (const groupField of config.groupBy) {
      const cmp = compareValues(a[groupField], b[groupField], "asc");
      if (cmp !== 0) return cmp;
    }
    return compareValues(a[sortField], b[sortField], config.sort.direction);
  });

  // Apply optional deduplication ("No Duplicates" e.g. 1 per family / mobile / person)
  const dedupMode = config.deduplicateBy ?? "none";
  let finalRows = sortedRows;
  if (dedupMode && dedupMode !== "none") {
    const seen = new Set<string>();
    finalRows = [];
    for (const row of sortedRows) {
      let keyVal = "";
      if (dedupMode === "last_name_zone") {
        const last = String(row.last_name ?? "")
          .trim()
          .toLowerCase();
        const zone = String(row.cross_zone ?? "")
          .trim()
          .toLowerCase();
        if (last) keyVal = `${last}::${zone}`;
      } else if (dedupMode === "mobile_number") {
        const digits = String(row.mobile_number ?? "").replace(/\D+/g, "");
        if (digits) keyVal = digits;
      } else {
        keyVal = String(row[dedupMode] ?? "")
          .trim()
          .toLowerCase();
      }

      if (!keyVal) {
        finalRows.push(row);
        continue;
      }
      if (seen.has(keyVal)) continue;
      seen.add(keyVal);
      finalRows.push(row);
    }
  }

  const appliedChurchNames = Array.from(
    new Set(
      targetZoneList
        .map((z) => churchByZone.get(z))
        .filter((name): name is string => Boolean(name))
    )
  );

  return {
    totalCount: finalRows.length,
    rows: options.previewOnly ? finalRows.slice(0, 25) : finalRows,
    appliedChurchNames,
    appliedCrossZones: targetZoneList,
  };
}
