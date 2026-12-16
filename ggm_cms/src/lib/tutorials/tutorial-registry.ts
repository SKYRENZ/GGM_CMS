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
  callout?: string;
  route?: string;
  targetId?: string;
  fallbackTargetId?: string;
  requiredAction?: string;
  actionHint?: string;
  branchTourId?: Exclude<TourId, "onboarding">;
  branchLabel?: string;
}

export interface TutorialLessonLink {
  id: string;
  label: string;
  stepIndex: number;
}

export interface TutorialDefinition {
  id: TourId;
  title: string;
  subtitle: string;
  lessons?: TutorialLessonLink[];
  steps: TutorialStep[];
}

export const TUTORIAL_REGISTRY: Record<TourId, TutorialDefinition> = {
  onboarding: {
    id: "onboarding",
    title: "Welcome to GGM CMS",
    subtitle: "A quick walk through our 5 church ministry spaces.",
    steps: [
      {
        id: "onb-dashboard",
        title: "Dashboard",
        description:
          "Let's start at our church map. Click any GGM church to see its Cross Zones and how many people belong to each.",
        why: "It helps pastors and leaders see our church family at a glance.",
        route: "/",
        targetId: "dash-map",
      },
      {
        id: "onb-cross-zones",
        title: "Cross Zones",
        description:
          "Cross Zones are where we care for every person—from first-time outreach friends to growing members.",
        why: "Every person needs a shepherd and regular follow-up.",
        route: "/cross-zones",
        targetId: "nav-cross-zones",
        branchTourId: "cross_zones",
        branchLabel: "Learn Cross Zones",
      },
      {
        id: "onb-church-levels",
        title: "Church Levels",
        description:
          "Here we care for our age and life-stage ministries: Adult & Young Adult, Singles, Youth, Bridging, and Kids.",
        why: "People grow best alongside peers in the same season of life.",
        callout: "A person's age stage is separate from joining a ministry group.",
        route: "/church-levels",
        targetId: "nav-church-levels",
        branchTourId: "church_levels",
        branchLabel: "Learn Church Levels",
      },
      {
        id: "onb-attendance",
        title: "Attendance",
        description:
          "Use Attendance during Sunday Service, Gatherings, or Special Events to welcome and check in everyone who arrives.",
        why: "Knowing who attended helps leaders notice and follow up with anyone we missed.",
        route: "/attendance",
        targetId: "nav-attendance",
        branchTourId: "attendance",
        branchLabel: "Learn Attendance",
      },
      {
        id: "onb-reports",
        title: "Reports",
        description:
          "Reports let you move from simple attendance numbers straight to the names of the people who came.",
        why: "Numbers tell a story, and names help us pray and care for each person.",
        route: "/reports/attendance",
        targetId: "nav-reports",
        branchTourId: "reports",
        branchLabel: "Learn Reports",
      },
    ],
  },
  cross_zones: {
    id: "cross_zones",
    title: "Cross Zones Coaching",
    subtitle: "Practice caring for people using safe sample names.",
    lessons: [
      { id: "cz-add", label: "Add a Person", stepIndex: 0 },
      { id: "cz-steps", label: "Follow-Up Steps", stepIndex: 2 },
      { id: "cz-summary", label: "Monthly Summary", stepIndex: 6 },
      { id: "cz-progress", label: "Life & Faith Growth", stepIndex: 9 },
    ],
    steps: [
      {
        id: "cz-add-person-open",
        title: "Welcome Someone New",
        description:
          "Suppose you met someone new at outreach. Let's add them to your Cross Zone so your team can follow up.",
        why: "Writing down their name ensures nobody is forgotten after Sunday or outreach.",
        route: "/cross-zones",
        targetId: "cz-add-person",
        requiredAction: "cz:add_person",
        actionHint: "Click 'Add Person' to open the form.",
      },
      {
        id: "cz-add-person-save",
        title: "Save Their Details",
        description:
          "Enter a sample name like 'Juan Dela Cruz' and save. Adding a member here simply puts them in our care list—it does not give them a login.",
        why: "Only leaders and ushers who need to sign in receive accounts later.",
        route: "/cross-zones",
        requiredAction: "cz:person_saved",
        actionHint: "Fill in the form and click Save.",
      },
      {
        id: "cz-action-steps",
        title: "1. Open Follow-Up Steps",
        description:
          "Juan Dela Cruz recently opened up during outreach and joined a Bible study. Let's open Action Steps to record his ministry progress.",
        why: "Tracking each step helps leaders see who is ready for Bible study or discipleship.",
        route: "/cross-zones",
        targetId: "cz-tab-action-steps",
        requiredAction: "cz:record_action_step",
        actionHint: "Click the 'Action Steps' tab.",
      },
      {
        id: "cz-action-steps-select",
        title: "2. Choose Who to Update",
        description:
          "Find Juan Dela Cruz (or another sample name) and check the box beside his name.",
        why: "You can update one person after a visit, or several people after a group study.",
        route: "/cross-zones",
        targetId: "cz-action-steps-list",
        requiredAction: "cz:action_step_select_person",
        actionHint: "Check the box next to Juan Dela Cruz.",
      },
      {
        id: "cz-action-steps-save",
        title: "3. Pick Next Step & Save",
        description:
          "Since Juan heard the Gospel and started studying, pick 'Nuggets of Truth', choose today's date, add a short note if you like, and click 'Apply Update'.",
        why: "Recording the date and note helps your pastor and team remember how God is moving in Juan's life.",
        route: "/cross-zones",
        targetId: "cz-action-steps-save",
        requiredAction: "cz:action_step_saved",
        actionHint: "Pick a stage, date, optional note, and click 'Apply Update'.",
      },
      {
        id: "cz-action-steps-review",
        title: "4. See His Progress",
        description:
          "Look at Juan's row—you can now see his new step right away! That's how easy it is to keep follow-up up to date.",
        why: "Every leader in the zone can now see how to support him next.",
        route: "/cross-zones",
      },
      {
        id: "cz-monthly-summary",
        title: "1. Open Monthly Summary",
        description:
          "At the end of each month, leaders share a Monthly Summary with pastors. Let's open the Monthly Summary tab.",
        why: "It helps church leadership celebrate church growth, understand challenges, and pray for your zone.",
        route: "/cross-zones",
        targetId: "cz-tab-monthly-summary",
        requiredAction: "cz:submit_monthly_summary",
        actionHint: "Click the 'Monthly Summary' tab.",
      },
      {
        id: "cz-monthly-summary-open",
        title: "2. Start This Month's Report",
        description:
          "Click 'New Monthly Summary' to open your monthly reflection sheet.",
        why: "For example, you can share how many people heard the Gospel, who started Bible studies, and what your zone is praying for.",
        route: "/cross-zones",
        targetId: "cz-new-summary-btn",
        requiredAction: "cz:summary_opened",
        actionHint: "Click 'New Monthly Summary' to open the sheet.",
      },
      {
        id: "cz-monthly-summary-submit",
        title: "3. Share & Submit Summary",
        description:
          "Type a short sample update (like '4 friends joined Nuggets of Truth this month') and save your summary.",
        why: "Pastors read these summaries to plan support, training, and prayer for your Cross Zone.",
        route: "/cross-zones",
        requiredAction: "cz:summary_saved",
        actionHint: "Enter a sample update and save the summary.",
      },
      {
        id: "cz-manage-progress",
        title: "Update Faith & Life Stage",
        description:
          "Go back to Database and click the progress icon on Juan Dela Cruz. When a friend becomes a Person of Peace or Member—or grows from Kids to Youth—update them here.",
        why: "This celebrates spiritual growth without creating unnecessary login accounts.",
        route: "/cross-zones",
        requiredAction: "cz:progress_saved",
        actionHint: "Click the progress icon on a sample person and save.",
      },
    ],
  },
  attendance: {
    id: "attendance",
    title: "Attendance Coaching",
    subtitle: "Practice welcoming people at services and events.",
    lessons: [
      { id: "att-event", label: "Open Service", stepIndex: 0 },
      { id: "att-search", label: "Find Someone", stepIndex: 1 },
      { id: "att-mark", label: "Mark Present", stepIndex: 3 },
      { id: "att-qr", label: "QR Check-In", stepIndex: 4 },
      { id: "att-finish", label: "Close Check-In", stepIndex: 5 },
    ],
    steps: [
      {
        id: "att-create-event",
        title: "Open Sunday Service Demo",
        description:
          "Before people arrive, open the service or gathering you're welcoming for. Let's click 'Sunday Service Demo'.",
        why: "Keeping each gathering separate helps leaders see who came to Sunday Service versus Youth Night.",
        route: "/attendance",
        targetId: "att-event-cards",
        requiredAction: "att:create_event",
        actionHint: "Click 'Sunday Service Demo' to begin.",
      },
      {
        id: "att-open-search",
        title: "Open Search Person",
        description:
          "Click 'Search Person' to open the Manual Search & attendee lookup panel.",
        why: "Quick search lets ushers greet people warmly without long lines.",
        route: "/attendance",
        targetId: "att-search-btn",
        requiredAction: "att:open_search",
        actionHint: "Click 'Search Person' to open the search box.",
      },
      {
        id: "att-search-person",
        title: "Search for an Attendee",
        description:
          "Use Manual Search and type their name (try 'Juan' or 'Maria') in the search box.",
        why: "Quick search lets ushers greet people warmly without long lines.",
        route: "/attendance",
        targetId: "att-search-input",
        fallbackTargetId: "att-search-btn",
        requiredAction: "att:search_person",
        actionHint: "Open Search Person and type 'Juan' or 'Maria'.",
      },
      {
        id: "att-mark-present",
        title: "Mark Them Present",
        description:
          "Click 'Mark Present' to check in anyone in your queue (or tap 'Search Person' first if the queue is empty).",
        why: "Their leader can immediately see they were in church today.",
        route: "/attendance",
        targetId: "att-mark-present",
        fallbackTargetId: "att-search-btn",
        requiredAction: "att:mark_present",
        actionHint: "Click 'Mark Present' to check in your queued attendee.",
      },
      {
        id: "att-qr",
        title: "Try QR Check-In",
        description:
          "Click 'Start QR Scanner' and tap any sample QR badge (like Juan Dela Cruz) for instant check-in.",
        why: "QR check-in makes busy Sunday mornings fast and accurate.",
        route: "/attendance",
        targetId: "att-qr-mode",
        requiredAction: "att:qr_scan",
        actionHint: "Click 'Start QR Scanner' and tap a Demo QR Code.",
      },
      {
        id: "att-finish",
        title: "Finish Attendance",
        description:
          "Once service has started and check-in is done, click 'Finish Attendance' to finalize the count.",
        why: "Finishing locks the final headcount so pastors can review it in Reports.",
        route: "/attendance",
        targetId: "att-finish-btn",
        requiredAction: "att:finish_attendance",
        actionHint: "Click 'Finish Attendance' to complete.",
      },
    ],
  },
  church_levels: {
    id: "church_levels",
    title: "Church Levels Coaching",
    subtitle: "Practice caring for age ministries, life stages, and leader roles.",
    lessons: [
      { id: "cl-add", label: "Add Member", stepIndex: 0 },
      { id: "cl-from-cz", label: "Link from Zone", stepIndex: 1 },
      { id: "cl-promote", label: "Update Life Stage", stepIndex: 2 },
      { id: "cl-role", label: "Assign Leader Role", stepIndex: 4 },
    ],
    steps: [
      {
        id: "cl-add-person",
        title: "Add Someone to a Ministry",
        description:
          "When someone new joins Youth or Singles, click 'Add Person' to include them in this ministry's care list.",
        why: "Being in a certain age group doesn't automatically add someone—leaders welcome them intentionally.",
        callout: "Age stage and ministry membership are two separate things.",
        route: "/church-levels",
        targetId: "cl-add-person",
        requiredAction: "cl:add_person",
        actionHint: "Click 'Add Person' to open the form.",
      },
      {
        id: "cl-add-from-cz",
        title: "Connect from Cross Zones",
        description:
          "If someone already belongs to a Cross Zone (like Bethel), search for their name here instead of creating a duplicate.",
        why: "Everyone stays connected across both their Cross Zone and their age ministry.",
        route: "/church-levels",
        targetId: "cl-existing-search",
        requiredAction: "cl:add_from_cross_zone",
        actionHint: "Search for a sample person from Cross Zones.",
      },
      {
        id: "cl-promote-open",
        title: "1. Open Promote",
        description:
          "Let's practice updating a member's life stage and ministry role. Click the Promote (award) icon on a sample person.",
        why: "As people grow in life and faithfulness, we update their stage and responsibilities.",
        route: "/church-levels",
        requiredAction: "cl:promote_opened",
        actionHint: "Click the Promote icon on any sample person.",
      },
      {
        id: "cl-promote-level",
        title: "2. Update Life Stage (Youth → Singles)",
        description:
          "For example, Joshua has grown from Youth to Singles. In the Level tab, choose 'Singles' and click Save Level.",
        why: "This updates his season of life so he receives care suited for Singles—without creating a login account.",
        route: "/church-levels",
        requiredAction: "cl:level_promoted",
        actionHint: "Choose 'Singles' in the Level tab and save.",
      },
      {
        id: "cl-assign-role",
        title: "3. Assign a Leader Role",
        description:
          "Now suppose Maria has started helping lead ministry activities. Open Promote → Role tab, choose 'Leader', and save.",
        why: "Roles reflect ministry responsibility, while Levels reflect life stage—they are separate.",
        callout: "Life Stage (Level) ≠ Ministry Responsibility (Role)",
        route: "/church-levels",
        requiredAction: "cl:role_assigned",
        actionHint: "Open the Role tab, choose 'Leader', and save.",
      },
      {
        id: "cl-review-result",
        title: "4. Review Your Update",
        description:
          "Great job! You've updated both life stage and ministry leadership. All sample changes clear automatically when you finish.",
        why: "Your real church members were never touched during practice.",
        route: "/church-levels",
      },
    ],
  },
  reports: {
    id: "reports",
    title: "Reports Coaching",
    subtitle: "Turn attendance counts into people-focused care.",
    lessons: [
      { id: "rep-filters", label: "Choose Month", stepIndex: 0 },
      { id: "rep-names", label: "See Names", stepIndex: 1 },
      { id: "rep-drill", label: "Explore Levels", stepIndex: 2 },
    ],
    steps: [
      {
        id: "rep-filters",
        title: "Choose Month & Year",
        description:
          "Pick the Month and Year at the top to see church attendance for that season.",
        why: "Helps pastors compare growth month by month.",
        route: "/reports/attendance",
        targetId: "rep-filters",
        requiredAction: "rep:apply_filters",
        actionHint: "Change the Month or Year selector.",
      },
      {
        id: "rep-view-names",
        title: "See Who Attended",
        description:
          "Click 'View' on any finished gathering to see the breakdown and the actual names of everyone who came.",
        why: "Pastoral care is about people, not just headcounts.",
        route: "/reports/attendance",
        targetId: "rep-view-event",
        requiredAction: "rep:view_names",
        actionHint: "Click 'View' on a finished event.",
      },
      {
        id: "rep-drill-down",
        title: "Click a Ministry Bar",
        description:
          "Click any bar in Attendance by Level (like Youth or Singles) to see the list of people in that group.",
        why: "Makes it easy for ministry leaders to spot who attended and who needs follow-up.",
        route: "/reports/attendance",
        targetId: "rep-level-chart",
        requiredAction: "rep:drill_down",
        actionHint: "Click any bar in the chart.",
      },
    ],
  },
};

export const TUTORIAL_ACTION_EVENT = "ggm:tutorial-action";

export function emitTutorialAction(action: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ action: string }>(TUTORIAL_ACTION_EVENT, {
      detail: { action },
    })
  );
}
