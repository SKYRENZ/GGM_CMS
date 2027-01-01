# GGM CMS — Roles and Permissions

> **Single Source of Truth** for role definitions, visibility scopes, authority boundaries, account eligibility, and module-level permissions in **GGM CMS (Galilean Gospel Mission)**.
> Verified against `src/types/auth.ts` and `src/lib/auth/permissions.ts`.

---

## 1. Core Identity & Account Principles

1. **People ≠ System Accounts**
   - Every individual (Member, Visitor/Community, Person of Peace, Leader, Minister, Pastor) belongs to the **People** database (`people` table).
   - System Accounts (`profiles` + auth users) are strictly separate and exist **only** for active ministry workers who require login access.
2. **Eligible Account Roles (`ACCOUNT_ROLES`)**
   - `admin`, `pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, `usher`.
   - `member` is a People status/role and **must not** automatically receive a login account upon creation.
3. **Promotion Workflow**
   - `Admin` or `Pastor` (`canPromotePersonToAccount`) promotes a Person → assigns a system role → creates the Account (`PromotePersonModal`).

---

## 2. Detailed Role Specifications

### 1. Admin (`admin`)
- **Purpose**: Full system governance, technical administration, user/account lifecycle, church & cross-zone configuration, and unrestricted ministry oversight.
- **Ministry Responsibility**: System steward supporting Pastors, Level Pastors, and ministry leaders across all churches, Cross Zones, and Church Levels.
- **Authority Level**: Highest (Level 1 — System-wide & Unscoped).
- **Visibility Scope**: All satellite churches, all Cross Zones, all Church Levels, all Attendance events, all Reports, Audit Logs, and Accounts & Roles.
- **Allowed Actions**:
  - View, create, edit, and delete People records (with confirmation).
  - Create, promote, approve, deactivate, and delete System Accounts across all roles (`admin`, `pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, `usher`).
  - Create/manage Satellite Churches, Cross Zones, and map pins (`Edit Pins` on Dashboard).
  - Create, edit, close, reopen, archive, restore, and delete any Attendance event (`Sunday Service`, `Church Level Gathering`, `Special Events` across all scopes).
  - Bypass 30-day Action Step edit locks (`canBypassActionStepLock`).
  - Manage all Church Level memberships, bulk imports, and view all Reports & Audit Logs.
  - **View as User (Role Preview Mode)**: Preview the interface, navigation, and scoped visibility of any non-admin role (`Pastor`, `Level Pastor`, `Level Head`, `Cross Zone Leader`, `Leader`, `Usher`) or an existing approved user account in a read-only preview without modifying the Admin's session or database records.
- **Restricted Actions**: None; destructive actions (Delete Person, Delete Event) require explicit confirmation and audit logging.
- **Account Requirements**: Requires an active, approved System Account (`profiles`).
- **Typical Workflow**: Onboards new satellite churches/Cross Zones, pins Cross Zones on the Dashboard map, promotes newly appointed leaders/ushers to accounts, audits legacy Member accounts, and oversees system health.
- **Related Modules**: Dashboard, Cross Zones, Church Levels, Attendance, Reports, Ministers & Workers, Accounts & Roles (`/users`), Audit Logs (`/audit-logs`), Settings.

---

### 2. Pastor (`pastor`)
- **Purpose**: Senior spiritual and operational oversight across all churches, Cross Zones, Church Levels, and discipleship pipelines.
- **Ministry Responsibility**: Shepherds Cross Zone Leaders, Level Pastors, Level Heads, and ministers; reviews monthly summaries, attendance trends, and conversion pipelines.
- **Authority Level**: Senior Pastoral (Level 2 — Church-wide, All Scopes).
- **Visibility Scope**: All churches, all Cross Zones, all Church Levels, all Attendance events, all Reports, Ministers & Workers, and Audit Logs.
- **Allowed Actions**:
  - Create, edit, and manage People records, Action Steps (including bypassing 30-day lock), and Monthly Summaries.
  - Promote People to System Accounts and create accounts for `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, and `usher`.
  - Manage Satellite Churches and assign Cross Zone Leaders (`canManageChurches`, `canAssignCrossZoneLeader`).
  - Create and manage `Sunday Service`, `Church Level Gathering`, and `Special Events` across all scopes (`Church-wide`, `Church`, `Cross Zone`, `Church Level`), plus reopen/manage closed events.
  - Manage all Church Level memberships and view all Reports & Audit Logs.
- **Restricted Actions**: Cannot create/manage `admin` accounts or access Admin-only Account Management settings (`canManageUsers` is `admin`-only).
- **Account Requirements**: Requires an active, approved System Account.
- **Typical Workflow**: Reviews Dashboard map for Cross Zone health, inspects Monthly Summaries from Cross Zone Leaders, creates church-wide Sunday Services or Special Events, and tracks discipleship growth in Reports.
- **Related Modules**: Dashboard, Cross Zones, Church Levels, Attendance, Reports, Ministers & Workers, Settings.

---

### 3. Level Pastor (`level_pastor`)
- **Purpose**: Pastoral oversight of a specific **Church Level** ministry (e.g., `Youth`, `Adult & Young Adult`, `Singles`, `Bridging`, `Kids`) across churches.
- **Ministry Responsibility**: Shepherds attendees and leaders within their assigned Church Level, oversees level gatherings, care follow-ups, and level-scoped Special Events.
- **Authority Level**: Ministry-Level Pastoral (Level 3 — Scoped to `assigned_ministry` / `assigned_level`).
- **Visibility Scope**:
  - Reports: Read-only visibility across **all Church Levels, all Cross Zones, Attendance Reports, Special Events, and Monthly Summaries within their assigned Satellite Church** (`getReportScope` via `assigned_church_id` / `assigned_cross_zone`). Cannot access reports from other Satellite Churches.
  - Church Levels: Management remains scoped strictly to the gathering/level matching their `assigned_ministry` / `assigned_level` (`canManageGathering`).
  - Cross Zones: Can view and modify Cross Zone records (`canModifyRecords`).
- **Allowed Actions**:
  - Manage Church Level memberships (Add Person, Add From Cross Zone, Care & Follow-Ups, Ministry Notes) for their assigned Church Level.
  - Create and manage **Special Events** scoped strictly to `Church Level` matching their assigned ministry (e.g., Youth Pastor creates *Youth Camp*, *JGEN Proof Service*, *Katruepa Gathering*).
  - Mark attendance, run QR attendance, bulk-import People (`canBulkImport`), and create `leader` accounts within their assigned ministry (`canManageAccount`).
- **Restricted Actions**:
  - Cannot create Special Events for other Church Levels or for `Church-wide` / `Church` / `Cross Zone` scopes.
  - Cannot create `admin`, `pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, or `usher` accounts.
  - Cannot reopen or delete closed Attendance events, manage Churches, or view Audit Logs.
- **Account Requirements**: Requires an active System Account with `assigned_ministry` (or `assigned_level`).
- **Typical Workflow**: Opens Church Levels → reviews Care & Follow-Ups → adds regular attendees from Cross Zones into the Youth ministry → creates *Youth Camp* Special Event → reviews Youth Attendance Reports.
- **Related Modules**: Dashboard, Church Levels, Attendance, Reports, Cross Zones, Ministers & Workers.

---

### 4. Level Head (`level_head`)
- **Purpose**: Operational coordinator for an assigned **Church Level** ministry.
- **Ministry Responsibility**: Executes weekly Church Level gatherings, maintains level membership rosters, tracks follow-ups, and organizes level-specific Special Events.
- **Authority Level**: Ministry-Level Leadership (Level 3 — Equivalent operational permissions to Level Pastor, scoped to `assigned_ministry` / `assigned_level`).
- **Visibility Scope**: Reports cover **all Church Levels, Cross Zones, Attendance Reports, and Monthly Summaries within their assigned Satellite Church** (`getReportScope`); Church Level management remains scoped strictly to their assigned Church Level; Cross Zone access for coordination.
- **Allowed Actions**:
  - Same operational permissions as `level_pastor`: manage assigned Church Level database, Add Person, Add From Cross Zone, Care & Follow-Ups, Ministry Notes.
  - Create **Special Events** scoped strictly to their assigned `Church Level`.
  - Bulk import People (`canBulkImport`), create `leader` accounts within their ministry, and view Satellite Church-scoped Reports.
- **Restricted Actions**:
  - Cannot create Special Events for other levels or broader scopes.
  - Cannot reopen/delete closed Attendance events, manage Churches, or manage Admin-level users.
- **Account Requirements**: Requires an active System Account with `assigned_ministry` (or `assigned_level`).
- **Typical Workflow**: Prepares weekly level gathering attendance, adds newcomers from Cross Zones into the level database, and logs Ministry Notes.
- **Related Modules**: Dashboard, Church Levels, Attendance, Reports, Cross Zones.

---

### 5. Cross Zone Leader (`cross_zone_leader`)
- **Purpose**: Primary shepherd and data steward of an assigned **Cross Zone** (e.g., *Bethel*, *Mt. Moriah*, *Ephraim*, *Zion*).
- **Ministry Responsibility**: Tracks every individual in their Cross Zone from *Community* → *Person of Peace* → *Member*, records Action Steps, submits Monthly Summaries, and organizes Cross Zone Special Events.
- **Authority Level**: Zone Leadership (Level 4 — Scoped to `assigned_cross_zone`).
- **Visibility Scope**:
  - Cross Zones: Focused on `assigned_cross_zone`.
  - Reports: Locked to `assigned_cross_zone` (`getReportScope`).
- **Allowed Actions**:
  - Create and edit People records in Cross Zones (`canModifyRecords`).
  - Record Action Steps (within the 30-day edit window) and submit **Monthly Summaries**.
  - Create **Special Events** scoped strictly to `Cross Zone` matching `assigned_cross_zone` (e.g., *Bethel Christmas Party*, *Bethel Outreach*, *Bethel Anniversary*).
  - Mark Attendance (manual & QR) and create `leader` accounts within their own Cross Zone (`canManageAccount`).
- **Restricted Actions**:
  - Cannot create Special Events for other Cross Zones or for `Church-wide` / `Church` / `Church Level` scopes.
  - Cannot manage Church Level memberships unless also granted level authority (`canManageGathering` returns `false`).
  - Cannot bulk import, reopen closed attendance events, or view Audit Logs.
- **Account Requirements**: Requires an active System Account with `assigned_cross_zone`.
- **Typical Workflow**: Adds new Community contacts after evangelism, updates Action Steps (*Share the Gospel*, *Visitation (CARE)*, *Nuggets of Truth*), submits the Monthly Summary at month-end, and creates Cross Zone outreach events.
- **Related Modules**: Dashboard, Cross Zones, Attendance, Reports, Ministers & Workers.

---

### 6. Leader (`leader`)
- **Purpose**: Frontline small-group / discipleship worker operating under a Cross Zone Leader or Level Pastor.
- **Ministry Responsibility**: Follows up assigned contacts, logs Action Steps, and assists with attendance check-ins.
- **Authority Level**: Frontline Worker (Level 5 — Scoped to `assigned_cross_zone`).
- **Visibility Scope**: Scoped to `assigned_cross_zone` for Reports (`getReportScope`).
- **Allowed Actions**:
  - Create and edit People records (`canModifyRecords`) and log Action Steps (within 30-day edit window).
  - Mark Attendance (manual & QR) and view Cross Zone-scoped Reports (`canViewReports`).
- **Restricted Actions**:
  - Cannot create Special Events (`canCreateSpecialEvent` is `false`).
  - Cannot create accounts (`CREATABLE_ROLES_MAP.leader = []`), bulk import, manage Church Levels, or reopen closed events.
- **Account Requirements**: Requires an active System Account (typically created via promotion or by Pastor/Admin/Cross Zone Leader).
- **Typical Workflow**: Logs into Cross Zones on mobile after visitation, updates Action Steps for their disciples, and checks attendees in during Sunday Service.
- **Related Modules**: Dashboard, Cross Zones, Attendance, Reports.

---

### 7. Usher (`usher`)
- **Purpose**: Dedicated attendance check-in operator for services, gatherings, and special events.
- **Ministry Responsibility**: Welcomes attendees, scans QR IDs, searches attendees manually, and records quick-add visitors during check-in.
- **Authority Level**: Check-In Operator (Level 6 — Attendance-focused).
- **Visibility Scope**: Attendance workspace (`canViewAttendance`, `canMarkAttendance`); restricted from Reports, Church Levels management, and Cross Zone record editing.
- **Allowed Actions**:
  - View Attendance sessions (`canViewAttendance`).
  - Search attendees, mark Present (manual & QR Scanner), and quick-add visitors during check-in.
- **Restricted Actions**:
  - Cannot modify Cross Zone People records (`canModifyRecords` is `false`).
  - Cannot view Reports (`canViewReports` is `false`), manage Church Levels (`canViewGatherings` is `false`), create Special Events, reopen closed events, or create accounts.
- **Account Requirements**: Requires an active System Account.
- **Typical Workflow**: Opens Attendance → selects active Sunday Service → switches to QR Scanner or Manual Search → checks in arriving members and guests.
- **Related Modules**: Attendance, Dashboard.

---

### 8. Secretary (`secretary`)
- **Purpose**: Dedicated Calendar administrator responsible for managing church schedules, Calendar programs, and legend styling.
- **Authority Level**: Calendar-only administrative control; does **not** inherit Admin, Pastor, or ministry-database permissions.
- **Visibility Scope**: Calendar (view, print, create, edit, delete events; manage programs; customize legend colors).
- **Allowed Actions**: View Calendar, Print Calendar, Create/Edit/Delete Calendar Events across all scopes, Add/Rename/Archive Calendar Programs, Customize Calendar Legend labels and colors.
- **Restricted Actions**: Cannot access Admin-only tools (`Users / Accounts & Roles`, `Role Preview`, `Churches & Zones Management`, `Audit Logs`), cannot view/edit Reports, cannot modify People/Cross Zone/Church Level records, and cannot assign/remove roles.
- **Account Requirements**: System account assigned/removed **only by Admin**. Multi-role assignments (e.g., `Secretary + Leader` or `Pastor + Secretary`) are stored in `profiles.roles` and normalized in `profile_roles` (`profile_id`, `role_id`), with `profiles.role` holding the primary role in `public.roles` (`fk_profiles_role`), resolving unioned Calendar + ministry permissions without ever elevating to `Admin`.

---

### 9. Member (`member` — No System Account)
- **Purpose**: Represents a church member in the **People** database (`status = "Member"`).
- **Ministry Responsibility**: Participates in Cross Zone life, discipleship, and Sunday/Level gatherings; does **not** hold administrative or system login access by default.
- **Authority Level**: None (Data record only; if a legacy account exists, read-only `View Only`).
- **Visibility Scope**: No system login by default.
- **Allowed Actions**: None in the CMS unless promoted to a worker role (`leader`, `usher`, etc.).
- **Restricted Actions**: All write, management, reporting, attendance marking, and account actions (`canModifyRecords`, `canViewAttendance`, `canViewReports`, `canViewGatherings` all return `false`).
- **Account Requirements**: **No System Account** (`❌ NOT Create Account` on Member creation). Legacy Member accounts are flagged in the **Members With Accounts Audit Report** for deactivation or removal.
- **Typical Workflow**: Appears in Cross Zone Database, Church Level rosters (when manually added), Attendance check-in search, and Attendance Reports.
- **Related Modules**: People records inside Cross Zones, Church Levels, and Attendance.

---

## 3. Module Permission Matrix

| Module / Capability | Admin | Pastor | Secretary | Level Pastor | Level Head | Cross Zone Leader | Leader | Usher | Member |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dashboard Map (View)** | All | All | Read-only | All | All | All | All | All | Read-only |
| **Dashboard Map (`Edit Pins`)** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Cross Zones — View & Search** | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Cross Zones — Add / Edit Person** | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Cross Zones — Action Steps (30d)** | ✅ (No lock) | ✅ (No lock) | ❌ | ✅ (30d) | ✅ (30d) | ✅ (30d) | ✅ (30d) | ❌ | ❌ |
| **Cross Zones — Monthly Summary** | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| **Church Levels — View & Manage** | All Levels | All Levels | ❌ | Assigned Level | Assigned Level | View | View | ❌ | ❌ |
| **Attendance — View & Mark / QR** | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Attendance — Sunday / Gatherings** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Attendance — Special Events** | All Scopes | All Scopes | ❌ | Assigned Level | Assigned Level | Assigned Zone | ❌ | ❌ | ❌ |
| **Attendance — Reopen / Delete Event** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Calendar — View & Print** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Calendar — Create / Edit / Delete / Programs / Legend** | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Utilities — View & Submit Borrow / Vehicle Request** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Utilities — Manage Returns & Approve Reservations** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Utilities — Manage Equipment Stock & Vehicle Fleet** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Reports — View & Drill-Down** | All Data | All Data | ❌ | Assigned Satellite | Assigned Satellite | Assigned Zone | Assigned Zone | ❌ | ❌ |
| **Bulk Import People** | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Ministers & Workers** | ✅ | ✅ | ❌ | Scoped | Scoped | Scoped | ❌ | ❌ | ❌ |
| **Accounts & Roles (`/users`)** | ✅ (All) | Promote | ❌ | `leader` (Level) | `leader` (Level) | `leader` (Zone) | ❌ | ❌ | ❌ |
| **Audit Logs (`/audit-logs`)** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Churches & Zone Management** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 4. Key Governance Questions Answered

- **Who can create Attendance?**
  - `Sunday Service` & `Church Level Gathering`: **Admin**, **Pastor**.
  - `Special Events`: **Admin** (all scopes), **Pastor** (all scopes), **Level Pastor** (`Church Level` only, matching assigned level), **Level Head** (`Church Level` only, matching assigned level), **Cross Zone Leader** (`Cross Zone` only, matching assigned zone).
- **Who can mark Attendance (Manual & QR)?**
  - All system account roles except `member`: **Admin**, **Pastor**, **Level Pastor**, **Level Head**, **Cross Zone Leader**, **Leader**, **Usher**.
- **Who can create Accounts & Promote Users?**
  - Promoting a Person to a System Account (`canPromotePersonToAccount`): **Admin** and **Pastor**.
  - Account management console (`/users` / Accounts & Roles, `canManageUsers`): **Admin**.
  - Delegated `leader` account creation (`canCreateAccountWithRole`): **Admin**, **Pastor**, **Level Pastor** (within ministry), **Level Head** (within ministry), **Cross Zone Leader** (within zone).
- **Who can manage Church Level memberships?**
  - **Admin** and **Pastor** (all levels); **Level Pastor** and **Level Head** (only their assigned `Church Level`).
- **Who can access Reports & Ministry Statistics?**
  - **Admin** & **Pastor** (All Church Data), **Level Pastor** & **Level Head** (Assigned Ministry across all churches), **Cross Zone Leader** & **Leader** (Assigned Cross Zone). **Usher** and **Member** cannot access Reports.

---

## 5. Practical Ministry Examples

1. **Youth Pastor organizing Youth Camp**:
   - *Pastor Mark* has `role = "level_pastor"` and `assigned_ministry = "Youth"`. He opens Attendance → creates a Special Event with `Scope = Church Level` and `Owner = Youth`. He cannot create a `Bethel` Cross Zone event or a `Kids` event.
2. **Bethel Cross Zone Leader hosting Bethel Christmas Party**:
   - *Leader Laurenz* has `role = "cross_zone_leader"` and `assigned_cross_zone = "Bethel"`. He creates a Special Event with `Scope = Cross Zone` and `Owner = Bethel`. He cannot create events for `Mt. Moriah` or `Youth`.
3. **Adding a New Member vs. Promoting a Worker**:
   - When *Juan Dela Cruz* is added in Cross Zones with `status = "Member"`, **only** a People record is created (`❌ No Account`). Six months later, when Juan becomes an Usher, an Admin or Pastor uses **Promote Person** → assigns `role = "usher"` → creates his login account.
