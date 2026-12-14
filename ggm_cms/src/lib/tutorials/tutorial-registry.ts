export type TourId =
  | "onboarding"
  | "cross_zones"
  | "attendance"
  | "church_levels"
  | "reports";

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  why?: string;
  when?: string;
  example?: string;
  bestPractice?: string;
  commonMistake?: string;
  callout?: string;
  route?: string;
  targetId?: string;
  requiredAction?: string;
  actionHint?: string;
}

export interface TutorialDefinition {
  id: TourId;
  title: string;
  subtitle: string;
  steps: TutorialStep[];
}

export const TUTORIAL_REGISTRY: Record<TourId, TutorialDefinition> = {
  onboarding: {
    id: "onboarding",
    title: "Welcome to GGM CMS",
    subtitle: "Interactive ministry training across the 5 core modules.",
    steps: [
      {
        id: "onb-dashboard",
        title: "Dashboard & Ministry Map",
        description:
          "Start at the Philippines Ministry Map. Click any GGM church to zoom into its area and inspect its Cross Zones.",
        why: "Gives pastors and leaders instant geographic visibility of every church, Cross Zone, and people count.",
        when: "Use at the start of leadership meetings or weekly reviews.",
        route: "/",
        targetId: "dash-map",
      },
      {
        id: "onb-cross-zones",
        title: "Cross Zones",
        description:
          "Cross Zones are the primary shepherding and care groups where every Member, Person of Peace, and Community contact belongs.",
        why: "Tracks spiritual growth from first contact to discipleship.",
        example: "Bethel Cross Zone tracking a new Person of Peace through Visitation (CARE) and Nuggets of Truth.",
        route: "/cross-zones",
        targetId: "nav-cross-zones",
      },
      {
        id: "onb-church-levels",
        title: "Church Levels",
        description:
          "Manage ministry-level gatherings (Adult & Young Adult, Singles, Youth, Bridging, Kids) and weekly check-ins.",
        callout: "Personal Level ≠ Church Level Membership",
        why: "Separates a person's life stage from the ministry group they actively attend.",
        route: "/church-levels",
        targetId: "nav-church-levels",
      },
      {
        id: "onb-attendance",
        title: "Attendance",
        description:
          "Open Sunday Services, Gatherings, or Special Events, search people by name or QR code, and mark them present.",
        why: "Connects every check-in to real people so leaders can follow up.",
        route: "/attendance",
        targetId: "nav-attendance",
      },
      {
        id: "onb-reports",
        title: "Reports",
        description:
          "Review people-focused attendance and Cross Zone reports. Click events, bars, or counts to drill down to actual attendee names.",
        why: "Turns attendance numbers into actionable pastoral care.",
        route: "/reports/attendance",
        targetId: "nav-reports",
      },
    ],
  },
  cross_zones: {
    id: "cross_zones",
    title: "Cross Zones Training",
    subtitle: "Learn Cross Zone shepherding, Action Steps, and Monthly Summaries.",
    steps: [
      {
        id: "cz-intro",
        title: "1. What Is A Cross Zone?",
        description:
          "A Cross Zone is a geographical and relational care unit under a GGM church where leaders shepherd people.",
        why: "Ensures every soul—from first-time Community contacts to mature Members—has an assigned leader.",
        when: "Use daily/weekly whenever following up on contacts, visitors, or cell members.",
        example: "In GGM Bagong Silang, Bethel and Ephraim each manage their own people, action steps, and monthly reports.",
        bestPractice: "Keep all individuals in the People database regardless of whether they have a login account.",
      },
      {
        id: "cz-database-overview",
        title: "2. Database Overview",
        description:
          "Select a Cross Zone to view its Database—filtered by Status (Community, Person of Peace, Member) and Personal Level.",
        why: "Helps leaders see who is newly reached vs. already established in the church.",
        example: "A new visitor starts as 'Community', grows to 'Person of Peace', and becomes a 'Member'.",
        commonMistake: "Giving Members system login accounts—Members belong in People only unless promoted to a ministry role.",
        targetId: "cz-zone-selector",
        requiredAction: "cz:open_zone",
        actionHint: "Select any Cross Zone in the highlighted menu to continue.",
      },
      {
        id: "cz-add-person-open",
        title: "3. Adding A Person (Open Form)",
        description:
          "Add newly reached contacts, visitors, or members directly into the Cross Zone People database.",
        why: "Creates a permanent shepherding record without granting system login access.",
        when: "Immediately after a gospel sharing, care visit, or Sunday welcome.",
        commonMistake: "Adding duplicate entries—always search the zone first before creating a new record.",
        targetId: "cz-add-person",
        requiredAction: "cz:add_person",
        actionHint: "Click the highlighted 'Add Person' button to open the form.",
      },
      {
        id: "cz-add-person-save",
        title: "3b. Save the Person Record",
        description:
          "Fill in Full Name, Level, Cross Zone, and Status (e.g., Person of Peace), then save.",
        example: "Julie Tremenio · Youth · Bethel · Person of Peace.",
        bestPractice: "Include mobile number or social media when available so follow-up leaders can reach them.",
        requiredAction: "cz:person_saved",
        actionHint: "Save the person record in the modal to continue.",
      },
      {
        id: "cz-action-steps",
        title: "4. Action Steps",
        description:
          "Action Steps record real discipleship milestones: Share the Gospel, Visitation (CARE), Nuggets of Truth, Seed Group, and Discipleship Group.",
        why: "Measures spiritual movement—not just headcount.",
        when: "Record on the same day a ministry touchpoint happens.",
        example: "Log 'Visitation (CARE)' with remarks: 'Prayed with family, invited to Sunday Service'.",
        bestPractice: "Log steps promptly while within the edit window so historical timelines stay accurate.",
        targetId: "cz-tab-action-steps",
        requiredAction: "cz:record_action_step",
        actionHint: "Click the highlighted 'Action Steps' tab to continue.",
      },
      {
        id: "cz-monthly-summary",
        title: "5. Monthly Summary",
        description:
          "Leaders submit a Monthly Summary consolidating outreach, care visits, and active groups for the month.",
        why: "Gives pastors and church leadership a clear monthly snapshot across all Cross Zones.",
        when: "Submit at the end of every month.",
        bestPractice: "Review your Action Steps tab first so your monthly counts match recorded ministry activity.",
        commonMistake: "Waiting weeks into the next month, which delays church-wide reports.",
        targetId: "cz-tab-monthly-summary",
        requiredAction: "cz:submit_monthly_summary",
        actionHint: "Click the highlighted 'Monthly Summary' tab to complete training.",
      },
    ],
  },
  attendance: {
    id: "attendance",
    title: "Attendance Training",
    subtitle: "Master event setup, live check-in, QR scanning, and closing.",
    steps: [
      {
        id: "att-create-event",
        title: "1. Creating Events",
        description:
          "Choose Sunday Service, Gatherings, or Special Events to open an attendance session.",
        why: "Separating check-ins by event lets leadership trace who attended each service.",
        when: "Before service or gathering check-in begins.",
        example: "Open 'Youth — JGEN Proof Service' for Saturday youth gathering, or 'Sunday Service' for worship.",
        commonMistake: "Opening a duplicate event for the same date and level instead of resuming the existing Open event.",
        targetId: "att-event-cards",
        requiredAction: "att:create_event",
        actionHint: "Open or create an attendance event to continue.",
      },
      {
        id: "att-search-person",
        title: "2. Searching People",
        description:
          "Search unified People & Ministers by name before checking someone in.",
        why: "Prevents duplicate visitor profiles when someone is already in a Cross Zone.",
        bestPractice: "Type at least 2–3 letters of their first or last name; only use Quick Add Visitor if they are truly new.",
        targetId: "att-search-input",
        requiredAction: "att:search_person",
        actionHint: "Type a name in the highlighted search box to continue.",
      },
      {
        id: "att-mark-present",
        title: "3. Marking Attendance",
        description:
          "Add attendees to the queue and click 'Mark Present' to record their check-in.",
        why: "Updates live headcounts and level breakdowns in real time.",
        example: "Ushers can batch-select arriving families and mark them present in one tap.",
        targetId: "att-mark-present",
        requiredAction: "att:mark_present",
        actionHint: "Click 'Mark Present' to record a check-in.",
      },
      {
        id: "att-special-events",
        title: "4. Special Events",
        description:
          "Special Events handle ministry-wide or scoped occasions like Youth Camp, Christmas Party, or Cross Zone Outreach.",
        why: "Stores Scope (Church-wide, Church, Cross Zone, Church Level) and Ownership so leaders manage their own events.",
        example: "A Youth Level Pastor creates 'Youth Camp 2026' scoped to Youth.",
      },
      {
        id: "att-qr",
        title: "5. QR Attendance",
        description:
          "Switch to the QR Scanner tab during high-volume services to scan member QR ID cards in seconds.",
        when: "Best for large Sunday Services, Camps, and Christmas Parties.",
        bestPractice: "Admins can generate and print CR80 QR ID cards from Accounts & Roles.",
      },
      {
        id: "att-finish",
        title: "6. Finishing Attendance",
        description:
          "Click 'Finish Attendance' once check-in is done to close the event.",
        why: "Locks the session against accidental edits and publishes it to 'Finished Attendance' in Reports.",
        commonMistake: "Leaving events Open indefinitely—always finish events after service ends.",
        targetId: "att-finish-btn",
        requiredAction: "att:finish_attendance",
        actionHint: "Click 'Finish Attendance' to complete training.",
      },
    ],
  },
  church_levels: {
    id: "church_levels",
    title: "Church Levels Training",
    subtitle: "Understand Church Level Membership and enrollment workflows.",
    steps: [
      {
        id: "cl-membership",
        title: "1. Personal Level vs Church Level Membership",
        description:
          "Personal Level is a person's age/life stage, while Church Level Membership tracks which ministry gathering they actively belong to.",
        callout: "Personal Level ≠ Church Level Membership",
        why: "A Young Adult may serve in Youth or attend Singles; tracking membership separately keeps ministry rosters accurate.",
        commonMistake: "Changing someone's Personal Level just to add them to a gathering roster.",
      },
      {
        id: "cl-database",
        title: "2. Database Management",
        description:
          "Each Church Level tab holds its own member roster, weekly gathering attendance, and ministry care notes.",
        when: "Use weekly during level gatherings (e.g., JGEN Proof Service, Katruepa Gathering) and care follow-ups.",
        bestPractice: "Keep ministry notes focused on care needs and spiritual next steps.",
      },
      {
        id: "cl-add-person",
        title: "3. Add Person",
        description:
          "Click 'Add Person' to enroll someone into the active Church Level.",
        when: "When a newcomer or existing church member joins this level's gathering.",
        targetId: "cl-add-person",
        requiredAction: "cl:add_person",
        actionHint: "Click the highlighted 'Add Person' button to continue.",
      },
      {
        id: "cl-add-from-cz",
        title: "4. Add From Cross Zone",
        description:
          "Search for an existing person from Cross Zones to link their record to this Church Level.",
        why: "Links their single People profile to the gathering without creating duplicate records.",
        example: "Search 'Julie' from Bethel Cross Zone and add her to Youth.",
        commonMistake: "Clicking 'New Person' when the person already exists in a Cross Zone.",
        targetId: "cl-existing-search",
        requiredAction: "cl:add_from_cross_zone",
        actionHint: "Search for an existing person in the highlighted box to complete.",
      },
    ],
  },
  reports: {
    id: "reports",
    title: "Reports Training",
    subtitle: "Move from summary counts to actual attendee names.",
    steps: [
      {
        id: "rep-open",
        title: "1. People-Focused Reports",
        description:
          "Attendance Reports connect high-level counts directly to attendee names so leaders can follow up personally.",
        why: "Numbers show trends, but names enable pastoral care.",
      },
      {
        id: "rep-filters",
        title: "2. Apply Period Filters",
        description:
          "Use the Month and Year selectors to scope the report to a specific reporting period.",
        targetId: "rep-filters",
        requiredAction: "rep:apply_filters",
        actionHint: "Change the Month or Year filter to continue.",
      },
      {
        id: "rep-view-names",
        title: "3. View Attendee Names",
        description:
          "Click 'View' on any Finished Attendance event or Special Event to inspect its attendee list and filter by level.",
        targetId: "rep-view-event",
        requiredAction: "rep:view_names",
        actionHint: "Click 'View' on any event to continue.",
      },
      {
        id: "rep-drill-down",
        title: "4. Drill Down Into Statistics",
        description:
          "Click any bar in 'Attendance By Level' (or 'View All' on Recent Special Events) to drill into detailed lists.",
        targetId: "rep-level-chart",
        requiredAction: "rep:drill_down",
        actionHint: "Click a chart bar or 'View All' to complete training.",
      },
    ],
  },
};

export const TUTORIAL_ACTION_EVENT = "ggm:tutorial-action";

export function emitTutorialAction(action: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ action: string }>(TUTORIAL_ACTION_EVENT, {
      detail: { action },
    })
  );
}
