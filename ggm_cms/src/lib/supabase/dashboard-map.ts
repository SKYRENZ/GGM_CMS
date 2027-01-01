import { cacheLife, cacheTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CACHE_TAGS } from "@/lib/cache/tags";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSatelliteChurchesWithZones } from "@/lib/supabase/churches";
import {
  ATTENDANCE_GATHERING_LEVELS,
  personalLevelToAttendanceBucket,
  type AttendanceLevelBucket,
} from "@/types/attendance";
import type { UserRole } from "@/types/auth";

export interface DashboardMapPerson {
  id: string;
  full_name: string;
  cross_zone: string | null;
  level: string;
  status: string;
  current_action_step: string | null;
  mobile_number: string | null;
}

export interface DashboardMapMinister {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  assigned_cross_zone: string;
  position_title: string | null;
}

export interface DashboardMapCrossZoneSummary {
  id: string;
  name: string;
  churchId: string;
  churchName: string;
  lat: number;
  lng: number;
  map_x: number | null;
  map_y: number | null;
  map_lat: number | null;
  map_lng: number | null;
  leaderNames: string[];
  totalPeople: number;
  memberCount: number;
  personOfPeaceCount: number;
  ministers: DashboardMapMinister[];
  personsOfPeace: DashboardMapPerson[];
  people: DashboardMapPerson[];
  byLevel: Array<{ level: AttendanceLevelBucket; count: number; pct: number }>;
}

export interface DashboardMapChurchSummary {
  id: string;
  name: string;
  location: string;
  isMain: boolean;
  lat: number;
  lng: number;
  map_x: number | null;
  map_y: number | null;
  theme_color: string | null;
  crossZoneCount: number;
  ministerCount: number;
  personOfPeaceCount: number;
  memberCount: number;
  totalPeople: number;
  ministers: DashboardMapMinister[];
  personsOfPeace: DashboardMapPerson[];
  crossZones: DashboardMapCrossZoneSummary[];
  byLevel: Array<{ level: AttendanceLevelBucket; count: number }>;
  people: DashboardMapPerson[];
}

export interface DashboardMinistryMapData {
  churches: DashboardMapChurchSummary[];
  totalChurches: number;
  totalCrossZones: number;
  totalPeople: number;
  totalMinisters: number;
}

const KNOWN_CHURCH_COORDS: Array<{
  keywords: string[];
  lat: number;
  lng: number;
}> = [
  { keywords: ["bagong silang"], lat: 14.7808181, lng: 121.0313008 },
  { keywords: ["towerville", "sjdm", "san jose del monte"], lat: 14.7917687, lng: 121.0557872 },
  { keywords: ["camarin"], lat: 14.7625774, lng: 121.0545921 },
  { keywords: ["borland", "santa maria"], lat: 14.8195, lng: 121.0028 },
  { keywords: ["bicol", "naga", "legazpi", "camarines", "albay"], lat: 13.421, lng: 123.4137 },
  { keywords: ["cebu"], lat: 10.3157, lng: 123.8854 },
  { keywords: ["davao"], lat: 7.1907, lng: 125.4553 },
  { keywords: ["iloilo"], lat: 10.7202, lng: 122.5621 },
  { keywords: ["baguio"], lat: 16.4023, lng: 120.596 },
  { keywords: ["cavite"], lat: 14.2456, lng: 120.8786 },
  { keywords: ["laguna"], lat: 14.2691, lng: 121.4113 },
  { keywords: ["bulacan"], lat: 14.7942, lng: 120.8799 },
  { keywords: ["manila", "caloocan", "quezon"], lat: 14.6507, lng: 120.9676 },
];

function resolveChurchCoords(
  name: string,
  location: string,
  index: number
): { lat: number; lng: number } {
  const haystack = `${name} ${location}`.toLowerCase();
  for (const entry of KNOWN_CHURCH_COORDS) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      return { lat: entry.lat, lng: entry.lng };
    }
  }
  // Fallback spread near Central Luzon so unknown churches remain visible
  const offset = (index % 5) * 0.15;
  return { lat: 14.6 + offset, lng: 121.0 + offset };
}

async function queryDashboardMinistryMapData(
  supabase: SupabaseClient
): Promise<DashboardMinistryMapData> {
  const [churches, peopleRes, ministersRes, pinSettingRes] = await Promise.all([
    getSatelliteChurchesWithZones(supabase),
    supabase
      .from("people")
      .select(
        "id, full_name, cross_zone, level, status, current_action_step, mobile_number"
      )
      .is("deleted_at", null)
      .order("full_name", { ascending: true })
      .limit(5000),
    supabase
      .from("profiles")
      .select(
        "id, full_name, username, role, assigned_cross_zone, position_title"
      )
      .eq("approval_status", "approved")
      .eq("status", "Active")
      .neq("role", "member")
      .order("full_name", { ascending: true }),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "cross_zone_map_pins")
      .maybeSingle(),
  ]);

  const fallbackPins =
    pinSettingRes.data?.value && typeof pinSettingRes.data.value === "object"
      ? (pinSettingRes.data.value as Record<
          string,
          { map_lat?: number | null; map_lng?: number | null }
        >)
      : {};

  const people = (peopleRes.data ?? []) as DashboardMapPerson[];
  const ministers = (ministersRes.data ?? []) as Array<{
    id: string;
    full_name: string | null;
    username: string;
    role: UserRole;
    assigned_cross_zone: string;
    position_title: string | null;
  }>;

  const peopleByZone = new Map<string, DashboardMapPerson[]>();
  for (const p of people) {
    if (!p.cross_zone) continue;
    const arr = peopleByZone.get(p.cross_zone) ?? [];
    arr.push(p);
    peopleByZone.set(p.cross_zone, arr);
  }

  const ministersByZone = new Map<string, DashboardMapMinister[]>();
  for (const m of ministers) {
    if (!m.assigned_cross_zone) continue;
    const arr = ministersByZone.get(m.assigned_cross_zone) ?? [];
    arr.push({
      id: m.id,
      name: m.full_name || m.username,
      username: m.username,
      role: m.role,
      assigned_cross_zone: m.assigned_cross_zone,
      position_title: m.position_title,
    });
    ministersByZone.set(m.assigned_cross_zone, arr);
  }

  const churchSummaries: DashboardMapChurchSummary[] = churches.map(
    (ch, idx) => {
      const coords = resolveChurchCoords(ch.name, ch.location, idx);
      const churchPeople: DashboardMapPerson[] = [];
      const churchMinisters: DashboardMapMinister[] = [];

      const zoneSummaries: DashboardMapCrossZoneSummary[] = ch.cross_zones.map(
        (z, zIdx) => {
          const zPeople = peopleByZone.get(z.name) ?? [];
          const zMinisters = ministersByZone.get(z.name) ?? [];
          churchPeople.push(...zPeople);
          churchMinisters.push(...zMinisters);

          const memberCount = zPeople.filter(
            (p) => p.status === "Member"
          ).length;
          const zPersonsOfPeace = zPeople.filter(
            (p) => p.status === "Person of Peace"
          );

          const zLevelCounts = new Map<AttendanceLevelBucket, number>();
          for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
            zLevelCounts.set(lvl, 0);
          }
          for (const p of zPeople) {
            const bucket = personalLevelToAttendanceBucket(p.level);
            if (bucket) {
              zLevelCounts.set(bucket, (zLevelCounts.get(bucket) ?? 0) + 1);
            }
          }
          const zTotal = zPeople.length;
          const zByLevel = ATTENDANCE_GATHERING_LEVELS.map((lvl) => {
            const count = zLevelCounts.get(lvl) ?? 0;
            const pct = zTotal > 0 ? Math.round((count / zTotal) * 100) : 0;
            return { level: lvl, count, pct };
          });

          // Spread Cross Zone markers around the parent church location
          const totalZones = Math.max(ch.cross_zones.length, 1);
          const angle = (zIdx / totalZones) * Math.PI * 2;
          const radius = totalZones === 1 ? 0 : 0.008;
          const zLat = coords.lat + Math.sin(angle) * radius;
          const zLng = coords.lng + Math.cos(angle) * radius;

          return {
            id: z.id,
            name: z.name,
            churchId: ch.id,
            churchName: ch.name,
            lat: zLat,
            lng: zLng,
            map_x: z.map_x ?? fallbackPins[z.id]?.map_lng ?? null,
            map_y: z.map_y ?? fallbackPins[z.id]?.map_lat ?? null,
            map_lat: z.map_lat ?? fallbackPins[z.id]?.map_lat ?? null,
            map_lng: z.map_lng ?? fallbackPins[z.id]?.map_lng ?? null,
            leaderNames:
              z.leader_names && z.leader_names.length > 0
                ? z.leader_names
                : z.leader_name
                  ? [z.leader_name]
                  : [],
            totalPeople: zTotal,
            memberCount,
            personOfPeaceCount: zPersonsOfPeace.length,
            ministers: zMinisters,
            personsOfPeace: zPersonsOfPeace,
            people: zPeople,
            byLevel: zByLevel,
          };
        }
      );

      const levelCounts = new Map<AttendanceLevelBucket, number>();
      for (const lvl of ATTENDANCE_GATHERING_LEVELS) {
        levelCounts.set(lvl, 0);
      }
      for (const p of churchPeople) {
        const bucket = personalLevelToAttendanceBucket(p.level);
        if (bucket) {
          levelCounts.set(bucket, (levelCounts.get(bucket) ?? 0) + 1);
        }
      }

      const personsOfPeace = churchPeople.filter(
        (p) => p.status === "Person of Peace"
      );
      const memberCount = churchPeople.filter(
        (p) => p.status === "Member"
      ).length;

      return {
        id: ch.id,
        name: ch.name,
        location: ch.location,
        isMain: Boolean(ch.is_main),
        lat: coords.lat,
        lng: coords.lng,
        map_x: ch.map_x ?? null,
        map_y: ch.map_y ?? null,
        theme_color: ch.theme_color ?? null,
        crossZoneCount: ch.cross_zones.length,
        ministerCount: churchMinisters.length,
        personOfPeaceCount: personsOfPeace.length,
        memberCount,
        totalPeople: churchPeople.length,
        ministers: churchMinisters,
        personsOfPeace,
        crossZones: zoneSummaries,
        byLevel: ATTENDANCE_GATHERING_LEVELS.map((lvl) => ({
          level: lvl,
          count: levelCounts.get(lvl) ?? 0,
        })),
        people: churchPeople,
      };
    }
  );

  return {
    churches: churchSummaries,
    totalChurches: churchSummaries.length,
    totalCrossZones: churchSummaries.reduce(
      (sum, c) => sum + c.crossZoneCount,
      0
    ),
    totalPeople: churchSummaries.reduce((sum, c) => sum + c.totalPeople, 0),
    totalMinisters: churchSummaries.reduce(
      (sum, c) => sum + c.ministerCount,
      0
    ),
  };
}

async function getCachedDashboardMinistryMapData(): Promise<DashboardMinistryMapData | null> {
  "use cache";
  cacheTag(
    CACHE_TAGS.crossZoneCounts,
    CACHE_TAGS.ministersList
  );
  cacheLife("minutes");

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return null;
  return queryDashboardMinistryMapData(adminClient);
}

export async function getDashboardMinistryMapData(
  supabase: SupabaseClient
): Promise<DashboardMinistryMapData> {
  const cached = await getCachedDashboardMinistryMapData();
  if (cached !== null) return cached;
  return queryDashboardMinistryMapData(supabase);
}
