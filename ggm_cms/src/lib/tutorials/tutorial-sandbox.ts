import type {
  AttendanceEvent,
  AttendanceRecord,
  CheckInMethod,
  UnifiedAttendanceSubject,
} from "@/types/attendance";
import type { TourId } from "@/lib/tutorials/tutorial-registry";
import type {
  ActionStep,
  CreatePersonInput,
  CrossZone,
  CrossZoneMonthlySummary,
  GatheringPersonRow,
  Person,
  PersonActionStep,
  SaveMonthlySummaryInput,
} from "@/types/people";

export const CERTIFICATION_LABELS: Record<TourId, string> = {
  onboarding: "Onboarding Certified",
  cross_zones: "Cross Zones Certified",
  attendance: "Attendance Certified",
  church_levels: "Church Levels Certified",
  reports: "Reports Certified",
};

export interface SandboxQrDemoCode {
  token: string;
  label: string;
  subjectKey: string;
  personName: string;
  level: string;
}

export const SANDBOX_QR_DEMO_CODES: SandboxQrDemoCode[] = [
  {
    token: "GGM-DEMO-JUAN",
    label: "Juan Dela Cruz · Youth",
    subjectKey: "sandbox-p-1",
    personName: "Juan Dela Cruz",
    level: "Youth",
  },
  {
    token: "GGM-DEMO-MARIA",
    label: "Maria Santos · Singles",
    subjectKey: "sandbox-p-2",
    personName: "Maria Santos",
    level: "Singles",
  },
  {
    token: "GGM-DEMO-PEDRO",
    label: "Pedro Reyes · Adult",
    subjectKey: "sandbox-p-3",
    personName: "Pedro Reyes",
    level: "Adult",
  },
];

export function createSandboxPeople(crossZone: CrossZone = "Bethel"): Person[] {
  const now = new Date().toISOString();
  return [
    {
      id: "sandbox-p-1",
      full_name: "Juan Dela Cruz",
      age: 17,
      gender: "Male",
      mobile_number: "0917-000-0001",
      social_media: null,
      cross_zone: crossZone,
      level: "Youth",
      status: "Community",
      engagement_stage: "Community",
      regular_attendee_date: null,
      salvation_shared_date: "2026-12-01",
      accepted_christ_date: null,
      current_action_step: "Share the Gospel",
      deleted_at: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: "sandbox-p-2",
      full_name: "Maria Santos",
      age: 24,
      gender: "Female",
      mobile_number: "0917-000-0002",
      social_media: null,
      cross_zone: crossZone,
      level: "Singles",
      status: "Person of Peace",
      engagement_stage: "Person of Peace",
      regular_attendee_date: "2026-11-10",
      salvation_shared_date: "2026-10-15",
      accepted_christ_date: "2026-11-01",
      current_action_step: "Nuggets of Truth",
      deleted_at: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: "sandbox-p-3",
      full_name: "Pedro Reyes",
      age: 34,
      gender: "Male",
      mobile_number: "0917-000-0003",
      social_media: null,
      cross_zone: crossZone,
      level: "Adult",
      status: "Member",
      engagement_stage: "Member",
      regular_attendee_date: "2026-08-20",
      salvation_shared_date: "2026-07-05",
      accepted_christ_date: "2026-07-12",
      current_action_step: "Discipleship Group",
      deleted_at: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: "sandbox-p-4",
      full_name: "Ana Bautista",
      age: 9,
      gender: "Female",
      mobile_number: null,
      social_media: null,
      cross_zone: crossZone,
      level: "Kids",
      status: "Community",
      engagement_stage: "Community",
      regular_attendee_date: null,
      salvation_shared_date: null,
      accepted_christ_date: null,
      current_action_step: "Kidstory",
      deleted_at: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: "sandbox-p-5",
      full_name: "Mark Villanueva",
      age: 21,
      gender: "Male",
      mobile_number: "0917-000-0005",
      social_media: null,
      cross_zone: crossZone,
      level: "Young Adult",
      status: "Person of Peace",
      engagement_stage: "Person of Peace",
      regular_attendee_date: "2026-11-24",
      salvation_shared_date: "2026-11-02",
      accepted_christ_date: null,
      current_action_step: "Visitation (CARE)",
      deleted_at: null,
      created_at: now,
      updated_at: now,
    },
  ];
}

export function createSandboxActionSteps(): Record<string, PersonActionStep[]> {
  const now = new Date().toISOString();
  return {
    "sandbox-p-1": [
      {
        id: "sandbox-as-1",
        person_id: "sandbox-p-1",
        action_step: "Share the Gospel",
        action_date: "2026-12-01",
        remarks: "Community outreach follow-up — shared the Gospel.",
        created_by: "tutorial-sandbox",
        created_at: now,
        updated_at: now,
      },
    ],
    "sandbox-p-2": [
      {
        id: "sandbox-as-2a",
        person_id: "sandbox-p-2",
        action_step: "Share the Gospel",
        action_date: "2026-10-15",
        remarks: "Community → Person of Peace transition.",
        created_by: "tutorial-sandbox",
        created_at: now,
        updated_at: now,
      },
      {
        id: "sandbox-as-2b",
        person_id: "sandbox-p-2",
        action_step: "Nuggets of Truth",
        action_date: "2026-11-18",
        remarks: "Completed Lesson 1–3 of Nuggets of Truth.",
        created_by: "tutorial-sandbox",
        created_at: now,
        updated_at: now,
      },
    ],
    "sandbox-p-4": [
      {
        id: "sandbox-as-4",
        person_id: "sandbox-p-4",
        action_step: "Kidstory",
        action_date: "2026-12-06",
        remarks: "Attended Saturday Kidstory outreach.",
        created_by: "tutorial-sandbox",
        created_at: now,
        updated_at: now,
      },
    ],
  };
}

export function createSandboxAttendanceEvents(): AttendanceEvent[] {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return [
    {
      id: "sandbox-ev-sunday",
      event_type: "sunday_service",
      title: "Sunday Service Demo",
      level: null,
      gathering_type: null,
      event_scope: null,
      special_event_type: null,
      event_owner: null,
      owner_type: "church_wide",
      owner_id: null,
      event_date: today,
      description: "Tutorial sandbox Sunday Service session",
      status: "Open",
      closed_at: null,
      closed_by: null,
      is_archived: false,
      archived_at: null,
      archived_by: null,
      is_active: true,
      created_by: "tutorial-sandbox",
      created_at: now,
      updated_at: now,
    },
    {
      id: "sandbox-ev-special",
      event_type: "special_event",
      title: "Youth Night Demo",
      level: "Youth",
      gathering_type: null,
      event_scope: "Church Level",
      special_event_type: "Outreach",
      event_owner: "Youth",
      owner_type: "church_level",
      owner_id: "Youth",
      event_date: today,
      description: "Tutorial sandbox Special Event",
      status: "Open",
      closed_at: null,
      closed_by: null,
      is_archived: false,
      archived_at: null,
      archived_by: null,
      is_active: true,
      created_by: "tutorial-sandbox",
      created_at: now,
      updated_at: now,
    },
  ];
}

export function createSandboxAttendanceSubjects(
  people: Person[]
): UnifiedAttendanceSubject[] {
  return people.map((p) => ({
    subject_key: p.id,
    person_id: p.id,
    profile_id: null,
    name: p.full_name,
    level: p.level,
    cross_zone: p.cross_zone,
    engagement_stage: p.engagement_stage ?? p.status,
    person_status: p.status,
    role: null,
    source: "person" as const,
  }));
}

export function createSandboxGatheringPeople(): GatheringPersonRow[] {
  const people = createSandboxPeople();
  return people.slice(1, 3).map((p, idx) => ({
    ...p,
    attendance_count: idx === 0 ? 4 : 7,
    follow_up_flagged: idx === 0,
  }));
}

export function buildSandboxMonthlySummary(
  input: SaveMonthlySummaryInput
): CrossZoneMonthlySummary {
  const now = new Date().toISOString();
  return {
    id: `sandbox-summary-${input.cross_zone}-${input.year}-${input.month}`,
    cross_zone: input.cross_zone,
    year: input.year,
    month: input.month,
    previous_update: input.previous_update,
    challenges: input.challenges,
    next_plan: input.next_plan,
    action_steps: input.action_steps,
    prayer_requests: input.prayer_requests,
    created_by: "tutorial-sandbox",
    updated_by: "tutorial-sandbox",
    created_at: now,
    updated_at: now,
  };
}

export function buildSandboxPerson(
  input: CreatePersonInput,
  fallbackZone: CrossZone = "Bethel"
): Person {
  const now = new Date().toISOString();
  return {
    id: `sandbox-p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    full_name: input.full_name,
    age: input.age,
    gender: input.gender,
    mobile_number: input.mobile_number ?? null,
    social_media: input.social_media ?? null,
    cross_zone: input.cross_zone ?? fallbackZone,
    level: input.level,
    status: input.status,
    engagement_stage: input.engagement_stage ?? input.status,
    regular_attendee_date: input.regular_attendee_date ?? null,
    salvation_shared_date: input.salvation_shared_date ?? null,
    accepted_christ_date: input.accepted_christ_date ?? null,
    current_action_step: input.current_action_step ?? null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
  };
}

export function buildSandboxActionStepRecord(
  personId: string,
  actionStep: ActionStep,
  actionDate: string,
  remarks?: string
): PersonActionStep {
  const now = new Date().toISOString();
  return {
    id: `sandbox-as-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    person_id: personId,
    action_step: actionStep,
    action_date: actionDate,
    remarks: remarks ?? null,
    created_by: "tutorial-sandbox",
    created_at: now,
    updated_at: now,
  };
}

export function buildSandboxAttendanceRecord(
  eventId: string,
  subject: UnifiedAttendanceSubject,
  method: CheckInMethod = "manual",
  qrToken: string | null = null
): AttendanceRecord {
  return {
    id: `sandbox-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    event_id: eventId,
    person_id: subject.person_id,
    profile_id: subject.profile_id,
    person_name: subject.name,
    level: subject.level,
    cross_zone: subject.cross_zone,
    engagement_stage: subject.engagement_stage,
    check_in_method: method,
    qr_token: qrToken,
    checked_in_by: "tutorial-sandbox",
    checked_in_at: new Date().toISOString(),
  };
}
