# GGM CMS — Module Reference

> Complete functional reference for every module in **GGM CMS (Galilean Gospel Mission)**.
> Covers purpose, features, data ownership, relationships, permissions, workflows, business rules, and domain glossary.

---

## 1. Dashboard (`/`)

- **Purpose**: Geographic and ministry operations command center displaying all GGM churches, Cross Zones, leadership, people counts, and level distribution without leaving the Dashboard.
- **Features**:
  - **Level 1 — Philippines View**: Recognizable Philippines SVG map showing Luzon, Visayas, Mindanao, and interactive church markers (e.g., *GGM Bagong Silang*, *GGM Towerville*, *GGM Camarin*, *GGM Borland*, *GGM Bicol*) with total people counts.
  - **Level 2 — Church Area Map**: Smooth drill-down into a MapLibre geographic area map centered on the selected church, displaying Cross Zone pins (`Bethel`, `Mt. Moriah`, `Ephraim`, `Zion`, `Bethany`, `Shiloh`, `Jordan`, etc.), subtle Church → Cross Zone SVG/GeoJSON connection lines, and optional **Admin Edit Pins** mode (detailed street/barangay search + drag-and-drop `map_lat` / `map_lng` saving).
  - **Level 3 — Floating Cross Zone Drawer**: Non-blocking side drawer (with **Map Focus Mode** dimming non-map UI while keeping the map, selected zone, and connection line highlighted) showing Cross Zone Name, Church, Cross Zone Leader, Total People, Members, Persons of Peace, collapsible Ministers & Persons of Peace previews, and clickable **People by Level** breakdown (`Adult & Young Adult`, `Singles`, `Youth`, `Bridging`, `Kids`) that drills down to individual names.
  - **Recent Activity & Quick Jump**: Lazy-loaded recent activity feed and quick links to Cross Zones.
- **Data Ownership**: Reads aggregated `satellite_churches`, `cross_zones`, `people`, and `profiles`. Admins own `cross_zones.map_lat` / `map_lng` pin coordinates.
- **Permissions**: Visible to all authenticated users; `Edit Pins` is **Admin-only**.
- **User Workflow**: `Philippines View` → `Click Church` → `Church Area Map` → `Click Cross Zone` → `Floating Drawer` → `Drill Down into Level / People`.
- **Business Rules**:
  - Churches use real geographic coordinates.
  - Cross Zones are ministry territories positioned via manually saved `map_lat` / `map_lng` pins (with radial auto-placement fallback when unpinned).
  - Selecting a Cross Zone must never dim the map or selected pin; instead, non-essential dashboard UI fades (`opacity: 0.4`).

---

## 2. Cross Zones (`/cross-zones`)

- **Purpose**: Primary ministry and discipleship database organized by geographic/relational Cross Zones.
- **Features**:
  - **Database Tab**: Paginated / infinite-scroll People directory filtered by Cross Zone, search query, Personal Level, Status (`Community`, `Person of Peace`, `Member`), and current Action Step. Supports Add/Edit Person, View Journey Profile, **Manage Progress** (Journey Progress, Personal Level Progress, Cross Zone Transfer — no account creation), and Delete Person (with confirmation).
  - **Action Steps Tab**: Bulk and individual discipleship milestone logging (`Share the Gospel`, `Visitation (CARE)`, `Nuggets of Truth`, `Seed Group`, `Discipleship Group`, `Kidstory`, `Crossover`, `Special Events`) with date and remarks.
  - **Monthly Summary Tab**: Structured monthly reporting workspace covering 5 pastoral questions (*Previous Update*, *Challenges*, *Next Plan*, *Action Steps*, *Prayer Requests*) with autosave, period selection, view/edit modes, and submission tracking.
- **Data Ownership**: `people` (scoped by `cross_zone`), `person_action_steps`, `cross_zone_monthly_summaries`.
- **Relationships**: Links to **Church Levels** (via manual enrollment), **Attendance** (as check-in subjects), **Ministers & Workers** (via promotion), and **Reports**.
- **Permissions**: `Admin`, `Pastor`, `Level Pastor`, `Level Head`, `Cross Zone Leader`, `Leader` can create/edit People and log Action Steps (`Admin`/`Pastor` bypass 30-day Action Step edit lock). `Admin`/`Pastor` can promote People to Accounts.
- **Business Rules**:
  - **Cross Zones are the primary ministry structure**.
  - Creating a `Member` creates **only** a `people` record—never a system login account.
  - Action Step entries lock after 30 days unless unlocked or edited by `Admin`/`Pastor`.

---

## 3. Church Levels (`/church-levels`, `/gatherings`)

- **Purpose**: Manage ministry-specific level communities and discipleship care across:
  - `Adult & Young Adult`
  - `Singles`
  - `Youth`
  - `Bridging`
  - `Kids`
- **Features**:
  - **Database Management**: Roster of people enrolled in the selected Church Level, showing attendance counts and follow-up flags.
  - **Add Person**: Creates a new Person record and manually enrolls them into the selected Church Level.
  - **Add From Cross Zone**: Searches existing Cross Zone individuals and adds them to the Church Level roster without duplicating their `people` record.
  - **Promote (3-Tab Modal)**:
    - **Level**: Personal Level progression (`Kids → Bridging → Youth → Singles → Adult & Young Adult`) without creating an account.
    - **Role**: Leadership promotion (`Usher`, `Leader`, `Cross Zone Leader`, `Level Head`, `Level Pastor`, `Admin`, `Pastor`) with an optional **"Create Account?"** workflow (Admin/Pastor only, username generation + permission scope assignment).
    - **Special Role**: Ministry team assignments (*Worship Team*, *Music Team*, *Media Team*, *Prayer Team*, *Follow-up Team*, *Discipleship Team*, *Ushering Team*) requiring **no system account**.
  - **Care & Follow-Ups**: Tracks attendees flagged for pastoral care and follow-up.
  - **Ministry Notes**: Logs `Observation`, `Ministry Conversation`, `Counseling Note`, and `Follow-Up Reminder` entries.
  - **Overview**: Attendance trends, conversion funnel, and "No Cross Zone" follow-up alerts.
- **Data Ownership**: `gatherings`, `gathering_memberships`, `gathering_ministry_notes`.
- **Permissions**: `Admin` and `Pastor` manage all levels; `Level Pastor` and `Level Head` manage only their assigned Church Level (`canManageGathering`).
- **Business Rules**:
  - **CRITICAL: `Personal Level ≠ Church Level Membership`**.
  - A person's `level` field (e.g., age/life-stage `Youth`) does **not** automatically enroll them in the Youth Church Level ministry database.
  - Church Level membership is always **manually managed** via **Add Person** or **Add From Cross Zone**.

---

## 4. Attendance (`/attendance`)

- **Purpose**: Fast, mobile-first event check-in and lifecycle management for services, gatherings, and special events.
- **Features**:
  - **Attendance Types**:
    - `Sunday Service` (`sunday_service`)
    - `Church Level Gathering` (`gathering` — e.g., *Youth — JGEN Proof Service*, *Youth — Katruepa Gathering*)
    - `Special Events` (`special_event` — e.g., *Christmas Party*, *Youth Camp*, *Outreach*, *Anniversary*)
  - **Manual Search**: Instant local in-memory/IndexedDB subject search with Cross Zone, Level, and source filters, plus queued batch check-in and Quick-Add Visitor.
  - **QR Attendance**: Camera (`jsQR`) + hardware USB/Bluetooth QR scanner (`QrScannerPanel`) with instant optimistic check-in, audio feedback, duplicate detection, and offline queue support.
  - **Event Lifecycle**: Open, Edit (with audit reason), Finish/Close (`status = "Closed"`), Reopen, Archive, Restore, Delete, and Event History log.
- **Special Event Architecture**:
  - **Scopes**: `Church-wide`, `Church`, `Cross Zone`, `Church Level`.
  - **Ownership Fields**: Every Special Event stores `event_scope`, `owner_type` (`church_wide`, `church`, `cross_zone`, `church_level`), `owner_id`, and `event_owner`.
  - **Ownership Boundaries**:
    - `Admin` & `Pastor`: Can create all event types across all scopes.
    - `Level Pastor` & `Level Head`: Can create Special Events **only** for `Church Level` matching their assigned ministry.
    - `Cross Zone Leader`: Can create Special Events **only** for `Cross Zone` matching their assigned Cross Zone.
  - **Event Listing**: Grouped by `Church-wide`, `Church`, `Cross Zone`, and `Church Level`.
- **Data Ownership**: `attendance_events`, `attendance_records`, `attendance_event_history`.
- **Permissions**: All non-member account roles (`Admin` through `Usher`) can mark attendance; reopening/deleting closed events is restricted to `Admin` and `Pastor`.

---

## 5. Reports (`/reports`, `/reports/cross-zones`, `/reports/attendance`, `/monthly-reports`)

- **Purpose**: People-focused ministry analytics enabling leadership to drill from high-level metrics directly down to attendee names.
- **Features**:
  - **Cross Zone Reports**: Salvation shared, Accepted Christ, Regular Attendees, Action Step counts, and Monthly Summary compliance.
  - **Church Level Reports**: Level attendance totals, conversion metrics, and follow-up lists.
  - **Attendance Reports**:
    - **Finished Attendance**: Recently completed events (*Sunday Service*, *JGEN Proof Service*, *Katruepa Gathering*, *Christmas Party*, *Youth Camps*) with Event Name, Date, Attendance Count, and **View** details modal (Event Info, Present Count, Level Breakdown, instant Level-filtered Attendee Names).
    - **Attendance by Level**: Interactive chart where clicking any level bar opens the attendee list for that level.
    - **Recent Special Events & Directory**: Latest Special Events with **View All** directory (Search, Month, Event Type, Scope, Church, Cross Zone filters).
    - **Gathering Attendance**: Grouped by `Level` → `Gathering Type` → `Date` (e.g., *Youth → JGEN Proof Service → Dec 6 (11), Dec 13 (13), Dec 20 (17)*).
  - **Report Builder Vision**: Modular, filterable reporting designed for future custom cross-tab queries without schema rewrites.
- **Drill-Down Architecture**: `Attendance Count` → `Attendance Event` → `Level Breakdown` → `Attendee Names`.
- **Permissions**: `Admin` & `Pastor` (All Church Data); `Level Pastor` & `Level Head` (Assigned Ministry); `Cross Zone Leader` & `Leader` (Assigned Cross Zone).

---

## 6. Ministers & Workers (`/ministers`)

- **Purpose**: Directory of active ministry workers, leaders, pastors, and ushers.
- **Features**: Displays individuals who hold System Accounts and/or assigned ministry roles, with role badges, assigned Cross Zone/Ministry, and worker profile editing.
- **Business Rules**: Strictly displays **People with Accounts** and **People assigned ministry roles**—general `Member` records belong in People/Cross Zones, not Ministers.
- **Permissions**: Managed by `Admin` and `Pastor`; scoped visibility for `Level Pastor`, `Level Head`, and `Cross Zone Leader`.

---

## 7. Accounts & Roles (`/users`)

- **Purpose**: Manage system login access, role assignments, account approvals, and security—completely separated from membership records.
- **Features**:
  - **Promote Person → Account**: Grants login access to an existing Person by assigning a system role (`admin`, `pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, `usher`).
  - **Account Actions**: Keep Account, Approve/Reject pending signups, Deactivate Account (`status = "Inactive"`), or Delete Account.
  - **Members With Accounts Audit Report**: Identifies legacy records where `role = "member"` and `has_account = true`, recommending deactivation of unused Member accounts.
  - **Delete Rules**: Admin can Delete Account (revokes login while keeping the People record) or Delete Person (requires confirmation and removes related records).
- **Permissions**: Full console managed by `Admin` (`canManageUsers`); promotion available to `Admin` and `Pastor`.

---

## 8. Settings (`/settings`)

- **Purpose**: Personal account preferences, password management (`must_change_password`), theme toggling (Dark / Light mode), Administration tools, and **View as User (Role Preview Mode)**.
- **View as User (Admin Only)**:
  - Allows Admins to select a role (`Pastor`, `Level Pastor`, `Level Head`, `Cross Zone Leader`, `Leader`, `Usher`) with a clearly labeled Demo Scope, or pick an existing approved user account to preview their real assigned scope (`assigned_cross_zone`, `assigned_ministry`, `assigned_level`).
  - Displays a persistent top banner (`PREVIEW MODE — You are viewing the system as: <Role>`) with `[ Exit Preview ]` across all pages.
  - Enforces strict read-only safety while previewing: no session/DB/RLS changes, and data-modifying actions are disabled.
- **Permissions**: Available to all authenticated account holders for personal settings; Administration & View as User restricted to `Admin` (and `Pastor` for general Administration).

---

## 9. Notifications

- **Purpose**: Action-oriented alerts for leadership and workers.
- **Features**:
  - **Notification Center**: Role-filtered in-app notifications.
  - **PWA Push Notifications**: Web push support for timely ministry reminders (e.g., Monthly Summary reminders, pending account approvals, follow-up alerts).
- **Business Rules**: Notifications must be role-scoped and action-oriented (deep-linking directly to the relevant module/action rather than passive noise).

---

## 10. Tutorial System (`src/lib/tutorials/` & `src/components/tutorials/`)

- **Purpose**: Unified **Branching Tutorial System** combining high-level system onboarding with optional deep module training, replacing external onboarding videos.
- **Features**:
  - **Main Tour (`onboarding`)**: Concise overview of Dashboard, Cross Zones, Church Levels, Attendance, and Reports with `[ Learn This Module ]` and `[ Continue Tour ]` branching options.
  - **Module Training & Lessons**: Task-focused, single-concept workflow steps using demo data (**Cross Zones**: *Add Person*, *Action Steps*, *Monthly Summary*, *Manage Progress*; **Attendance**: *Open Event*, *Search Person*, *Mark Present*, *QR Attendance*, *Finish Event*; **Church Levels**: *Add Person*, *From Cross Zone*, *Promote Level*, *Assign Role*; **Reports**: *Apply Filters*, *View Names*, *Drill Down*).
  - **Modal & Dropdown Conflict Prevention**: Spotlight backdrop (`z-40`) sits below Radix dialogs/selects (`z-50`), auto-hides when an app dialog/dropdown opens, and docks the tutorial card (`z-60`) into a non-overlapping corner.
  - **Tutorial QA Mode**: Built-in **Run QA** runner (`TutorialQaModal`) that walks every tour/step and checks for overlapping UI, off-screen content, hidden controls, blocked actions, modal conflicts, and mobile layout bugs.
  - **Return Flow**: Completing a module lesson returns the user to the Main Tour at the next module without restarting onboarding.
  - **Dual Progress Tracking**: Tracks **System Tour Progress** (`onboarding`) and **Module Training Progress** (`cross_zones`, `church_levels`, `attendance`, `reports`) separately, awarding certification badges.
  - **Spotlight Walkthroughs**: 4-panel backdrop cutout, pulsing ring, directional arrows, smooth auto-scroll, smart 4-side viewport-clamped desktop popovers, and mobile bottom sheets (`60–75vh`).
  - **Tutorial Sandbox Mode**: Displays `"Tutorial Mode - Changes are not saved to production."` and isolates Cross Zones, Attendance (including Demo QR Codes), and Church Levels onto generated mock data (`Juan Dela Cruz`, `Maria Santos`, `Pedro Reyes`, `Sunday Service Demo`).

---

## 11. Calendar (`/calendar`)
- **Purpose**: Responsive monthly ministry calendar for scheduling Sunday Services, Church Level Gatherings, Cross Zone Activities, Special Events, and other church activities.
- **Features**:
  - Viewport-fitted Sunday–Saturday grid with Month/Year header, Prev/Next/Today navigation, **Filter & Sort** (popover on desktop, bottom sheet on mobile for multi-church, multi-level, program type/subtypes, and per-day sorting synced with Print Studio), **Print Calendar**, and `+ Add Event`.
  - Guided 2-step Add/Edit Event wizard (`Step 1 of 2`: Event Type, database-driven `calendar_programs` with Add/Manage, and Scope/Assignment; `Step 2 of 2`: Title prefilled from program, Date, optional Start/End Time with `All-day / Time not specified` default toggle, optional Venue, and Description) with sticky Back/Next footer and state preservation.
  - Title-only event pills in month cells with `+ More` overflow on desktop/tablet and compact dot indicators on mobile; start/end times and optional **Venue** appear in Day Panel, Event Details, Edit Event, and Print Studio (when enabled).
  - Multi-Satellite Church and multi-Church Level selection via portaled, responsive searchable `CalendarMultiSelect` (desktop collision-aware popover with keyboard navigation + mobile bottom sheet with sticky Apply button), restricted to authorized churches/levels.
  - Church Level legend customization (display aliases like `IAM`, `JGEN`, `MOVE`, `KIDSTORY` and full-spectrum HEX/RGB + preset color picker via `CalendarColorPicker`) persisted in `app_settings.calendar_color_settings`; `GGM Bagong Silang` church-scoped events use fixed `red` across Calendar, Legend, Event Details, Print Preview, and PDF export; multi-level events render a neutral `slate` indicator in cells and individual level-colored badges in details. Single `is_main` church events display `Main Church` / `Assigned Church`, non-main single churches display `Satellite Church` / `Assigned Satellite Church`, and multi-church events display `Assigned Churches`.
  - Date cell click opens a floating dialog (desktop/tablet) or bottom sheet (mobile) listing events for that date with `+ Add Event`.
  - Event Details modal with View, Edit, **Duplicate** (`One Date`, `Multiple Dates`, or `Recurring Series`), and Delete (with confirmation), with Calendar CRUD, Program management, and Legend customization restricted to `Admin` and `Secretary` (enforced via `canManageCalendarEvent`, `canManageCalendarPrograms`, `canCustomizeCalendarColors`, and Supabase RLS); all other authenticated roles (`Pastor`, `Level Pastor`, `Level Head`, `Cross Zone Leader`, `Leader`, `Usher`) are View & Print only.
  - Recurring events (`Does not repeat`, `Daily`, `Weekly`, `Biweekly`, `Monthly` including Nth weekday of month, `Custom`) expand virtually per requested range in `Asia/Manila` with `recurrence_exceptions` and `recurrence_parent_id` overrides, supporting `This Event Only`, `This and Following Events` (safe series split), and `Entire Series` edits/deletes plus non-blocking conflict warnings.
  - Month-range fetching via `getCalendarEventsForRange()` + TanStack Query caching (`queryKeys.calendar.month`) and optimistic create/update/delete with rollback.
- **Data Ownership**: `calendar_events` (`scope`, `owner_type`, `owner_id`, `venue`, `satellite_church_id`, `cross_zone_name`, `ministry_level`, `recurrence_rule`, `metadata`), `calendar_event_churches` (`event_id`, `church_id`), and `calendar_event_levels` (`event_id`, `ministry_level`).
- **Main Church Designation**: `satellite_churches.is_main` (enforced unique when `true` via `idx_satellite_churches_single_main`, initially **GGM Bagong Silang**) renders a compact `MAIN` badge across Satellite Church lists, Church Management (Admin-only `Set Main` control via `canSetMainChurch`), Calendar church selection/event details, and the Dashboard Ministry Map.

## 12. Utilities (`/utilities/inventory`, `/utilities/car-scheduling`)
- **Purpose**: Manage church equipment inventory, borrowing/return logs, and church vehicle reservations.
- **Submodules**:
  - **Inventory (`/utilities/inventory`)**: Tracks equipment (`inventory_items`), borrowing records (`inventory_borrowings`), and partial/full return logs (`inventory_returns`). Enforces atomic stock deduction and restoration via `borrow_inventory_item` and `return_inventory_item` Postgres RPCs, prevents borrowing beyond `available_quantity`, tracks damaged/missing units, and surfaces overdue loans.
  - **Car Scheduling (`/utilities/car-scheduling`)**: Calendar-based vehicle reservation system (`utility_vehicles` seeded with `Travis`, `vehicle_reservations`) with separate `Driver` and `Requested By` fields, overlap prevention for `Approved` reservations, status workflows (`Pending`, `Approved`, `Rejected`, `Cancelled` with reason, `Completed`), and vehicle fleet management.
- **Permissions**:
  - `Admin` & `Pastor`: Full Inventory, Vehicle Fleet, and Reservation management.
  - `Secretary`: Record equipment returns/logs and approve/manage vehicle reservations.
  - All other authenticated roles (`Level Pastor`, `Level Head`, `Cross Zone Leader`, `Leader`, `Usher`): View Utilities, borrow equipment, and submit vehicle reservation requests (can cancel their own `Pending` requests).

## 13. Domain Glossary

- **Cross Zone**: A primary ministry territory/cell network (e.g., *Bethel*, *Mt. Moriah*, *Ephraim*) belonging to a Satellite Church, led by a Cross Zone Leader.
- **Church Level**: A ministry-specific congregation/age-group database (`Adult & Young Adult`, `Singles`, `Youth`, `Bridging`, `Kids`) with manually managed membership.
- **Member**: An individual in the People database (`status = "Member"`) who belongs to the church community and does **not** receive a system login account by default.
- **Leader**: A discipleship/small-group worker with a System Account scoped to a Cross Zone who shepherds contacts and logs Action Steps.
- **Minister**: An active ministry worker (Pastor, Level Pastor, Level Head, Cross Zone Leader, Leader, Usher) tracked in the Ministers & Workers module.
- **Person of Peace**: A receptive evangelism contact (`status = "Person of Peace"`) actively engaged in follow-up, visitation, or Bible study prior to becoming a Member.
- **Community**: An initial outreach/evangelism contact (`status = "Community"`) newly added to a Cross Zone database.
- **Action Step**: A recorded discipleship/ministry milestone (*Share the Gospel*, *Visitation (CARE)*, *Nuggets of Truth*, *Seed Group*, *Discipleship Group*, *Kidstory*, *Crossover*, *Special Events*).
- **Monthly Summary**: A structured monthly report submitted per Cross Zone detailing updates, challenges, next plans, action steps, and prayer requests.
- **Attendance Event**: A tracked gathering session (`sunday_service`, `gathering`, or `special_event`) with `Open`, `Closed`, or `Archived` lifecycle states.
- **Special Event**: A scoped ministry event (*Church-wide*, *Church*, *Cross Zone*, or *Church Level*) with explicit `owner_type` and `owner_id` ownership boundaries.
- **QR Attendance**: Fast check-in via camera or hardware scanner using a person's unique QR identifier, supporting optimistic updates and offline sync.
