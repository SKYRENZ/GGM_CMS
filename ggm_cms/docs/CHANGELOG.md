# GGM CMS — Changelog

> Living change log recording significant features, architectural updates, permission changes, and UI refinements across **GGM CMS**.
> Every entry records **Date**, **Feature**, **Affected Modules**, **Summary**, and **Reason**.

---

## 2027-01-01 — Automatic Push Subscription & Mobile PWA Support
- **Feature**: Auto-Restore Push Subscriptions on Login, Dismissible Enable Prompt & PWA Manifest
- **Affected Modules**: Notifications (`src/components/notifications/auto-push-manager.tsx`), Layout (`sidebar.tsx`), App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`), Web Push (`web-push.ts`), Settings (`push-notifications-card.tsx`), Calendar (`calendar-workspace.tsx`), Documentation (`CHANGELOG.md`)
- **Summary**: Added `AutoPushManager` in `DashboardShell` to automatically register `/sw.js` and sync the device's `PushSubscription` to Supabase on login when `Notification.permission === "granted"`, and show a compact dismissible `"Enable Calendar Notifications"` (or iOS Add-to-Home-Screen) prompt when `permission === "default"` (persisting dismissal in `localStorage`). Added `src/app/manifest.ts`, same-origin URL validation + `renotify` in `public/sw.js`, `Urgency: "high"` + valid VAPID subject fallback in `web-push.ts`, and `?eventId=` deep-link opening in `CalendarWorkspace`.
- **Reason**: Ensure returning and multi-device users (desktop, Android Chrome, iOS Home Screen PWA) stay subscribed automatically without manual re-subscription or localhost redirects.

## 2027-01-01 — Supabase pg_cron Scheduler for Calendar Push Notifications
- **Feature**: Vercel Hobby-Compatible 5-Minute Push Scheduler via Supabase `pg_cron` + `pg_net` + Vault
- **Affected Modules**: `vercel.json`, `src/app/api/cron/calendar-notifications/route.ts`, `src/lib/notifications/process-calendar-reminders.ts`, `src/components/calendar/calendar-workspace.tsx`, Database (`058_calendar_push_pg_cron.sql`), Documentation (`CHANGELOG.md`)
- **Summary**: Removed the 5-minute `crons` entry from `vercel.json` (unsupported on Vercel Hobby). Added migration `058_calendar_push_pg_cron.sql` using `pg_cron`, `pg_net`, and Supabase Vault (`calendar_push_url`, `calendar_cron_secret`) to call `/api/cron/calendar-notifications` every 5 minutes with strict `Authorization: Bearer CRON_SECRET` validation. Fixed `assigned_church_id` lookup in `process-calendar-reminders.ts` via `cross_zones.satellite_church_id`.
- **Reason**: Enable 5-minute calendar push notification scheduling on Vercel Hobby without paid plan upgrades.

## 2027-01-01 — Calendar Push Notifications
- **Feature**: Web Push Event Reminders, Service Worker, Scheduled Cron & Admin Test Tool
- **Affected Modules**: Calendar (`calendar-workspace.tsx`, `src/lib/supabase/calendar.ts`, `src/types/calendar.ts`, `src/lib/notifications/web-push.ts`, `src/lib/notifications/calendar-reminders.ts`, `src/app/(dashboard)/calendar/push-actions.ts`, `src/app/api/cron/calendar-notifications/route.ts`), Settings (`push-notifications-card.tsx`, `settings-workspace.tsx`), Service Worker (`public/sw.js`), Vercel Cron (`vercel.json`), Database (`057_calendar_push_notifications.sql`), Documentation (`CHANGELOG.md`, `MODULE_REFERENCE.md`)
- **Summary**: Added Web Push reminders (VAPID + RFC 8291 `aes128gcm` encryption via `node:crypto`) configurable by Admins/Secretaries in Create/Edit Event (`All Users`, `Assigned Church`, `Cross Zone`; `At event time`, `15m/1h/1d/1w before`, `Custom date & time`; multiple reminders per event). Added `public/sw.js` for background/closed-tab delivery and notification click navigation, `vercel.json` cron (`/api/cron/calendar-notifications` every 5 minutes in `Asia/Manila` with idempotent `calendar_notification_deliveries` and expired subscription cleanup), and **Calendar Push Notifications** in Settings (`Subscribe This Device`, `Unsubscribe Device`, `Enable/Disable Notifications`, and Admin-only `Test Notification`).
- **Reason**: Deliver timely, scope-aware event reminders to subscribed church workers without third-party push SaaS dependencies.

## 2027-01-01 — Calendar Deletion, Portaled Date/Time Pickers & Mobile Responsiveness Fix
- **Feature**: Confirmed Deletion Modal State, Portaled Desktop Pickers & Recurrence End-Date Validation
- **Affected Modules**: Calendar (`calendar-date-time-pickers.tsx`, `calendar-recurrence-editor.tsx`, `calendar-duplicate-modal.tsx`, `calendar-workspace.tsx`, `actions.ts`), Documentation (`CHANGELOG.md`)
- **Summary**: Eliminated unnecessary 4-query assignment hydration and `revalidatePath("/calendar")` in `deleteCalendarEventAction` / `deleteRecurringCalendarEventAction`; prevented premature AlertDialog closing via `e.preventDefault()`, loading spinner (`Deleting...`), and confirmed DB deletion before updating TanStack Query cache. Portaled desktop `ResponsiveDatePicker` and `ResponsiveTimePicker` popovers via `createPortal` with viewport collision flipping and `Escape`/outside-click guards so recurrence end-date pickers never clip inside modals. Added `untilDate >= startDate` validation and `overflow-x-hidden` mobile guard.
- **Reason**: Fix slow/premature event deletion, clipped recurrence end-date picker on desktop, and horizontal overflow on narrow mobile viewports.

## 2027-01-01 — Calendar Recurring & Duplicate Events
- **Feature**: Virtual Recurring Event Series, Duplicate Event Modal & Conflict Detection
- **Affected Modules**: Calendar (`src/lib/calendar/recurrence.ts`, `src/lib/supabase/calendar.ts`, `actions.ts`, `calendar-recurrence-editor.tsx`, `calendar-duplicate-modal.tsx`, `calendar-workspace.tsx`), Types (`src/types/calendar.ts`), Database (`056_calendar_recurring_events.sql`), Documentation (`CHANGELOG.md`, `MODULE_REFERENCE.md`)
- **Summary**: Added recurrence support (`Does not repeat`, `Daily`, `Weekly`, `Biweekly`, `Monthly` including 1st/2nd/3rd/4th/Last weekday, and `Custom` interval/weekdays with `No end date`, `On date`, or `After occurrences`) stored via `recurrence_rule`, `is_recurring`, `recurrence_parent_id`, `recurrence_instance_date`, and `recurrence_exceptions` in `Asia/Manila` timezone without creating unbounded rows. Added **Duplicate Event** (`One Date`, `Multiple Dates`, `Recurring Series`), `This Event Only` / `This and Following Events` / `Entire Series` edit & delete scope prompts, subtle `Repeat` indicators, and non-blocking scheduling conflict detection.
- **Reason**: Let authorized Calendar managers schedule recurring church services/gatherings and copy existing events to multiple dates without manual re-entry.

## 2026-12-31 — Automated Performance Benchmark Runner
- **Feature**: Dedicated Read-Only Playwright CLI Runner + In-App Controlled Benchmark Probe & Importer
- **Affected Modules**: Performance Monitor (`scripts/perf-benchmark-runner.mjs`, `benchmark-runner-types.ts`, `perf-benchmark-actions.ts`, `logger.ts`, `performance-monitor.tsx`), `package.json`, Documentation (`CHANGELOG.md`, `AI_CONTEXT.md`)
- **Summary**: Added `scripts/perf-benchmark-runner.mjs` (`npm run perf:benchmark`) to run read-only Playwright Chromium benchmarks across all 11 modules (Dashboard, Cross Zones, Church Levels, Attendance, Calendar, Ministers, Reports, Report Builder, Inventory, Car Scheduling, Settings) with separate cold/warm runs, search interactions, JS/asset transfer sizes, median/p95/worst metrics, and JSON output to `.perf-benchmarks/latest-run.json`. Added Admin-only `readLatestBenchmarkRunAction()` and the **Automated Benchmark Runner** UI in `PerformanceMonitor` supporting `Run Full Benchmark`, `Run Selected Modules`, `Run Selected Phase`, `Import CLI Run`, `Upload JSON`, live progress, and `Compare Runs`.
- **Reason**: Automate repeatable, read-only performance testing across all modules without manual navigation or bundling Playwright into Next.js.

## 2026-12-31 — Universal 12-Phase Optimization Benchmark Tracking
- **Feature**: Multi-Phase Benchmark Model, Phase-Aware Snapshot Comparison & Grouped Filters
- **Affected Modules**: Performance Monitor (`src/lib/perf/logger.ts`, `src/components/administration/performance-monitor.tsx`), Documentation (`CHANGELOG.md`)
- **Summary**: Extended `OptimizationBenchmarkEntry` with `phase_id` (1–12), `phase_name`, `metric_name`, `metric_unit`, `before_value`, `after_value`, and `sample_count` (preserving legacy Phase 1 entries on read). Added `OPTIMIZATION_PHASES` (1–12), phase-aware `Compare Runs` (extracting query latency for Phase 1, page/component loads for Phases 3/8/12, requests prevented for Phase 5, report aggregation for Phase 6, search latency for Phase 11, and `"Not Measured"` when runtime telemetry is unavailable), environment mismatch guard, duplicate run prevention, and Phase / Module / Status filters grouped by phase.
- **Reason**: Allow `PerformanceMonitor` to track and compare independent Before → After benchmarks across all 12 optimization phases instead of only Phase 1 DB queries.

## 2026-12-31 — Phase 6/12: Server-Side Aggregation
- **Feature**: PostgreSQL RPC Aggregation for Cross Zone Counts & Attendance Reports
- **Affected Modules**: People (`people.ts`), Attendance Reports (`attendance.ts`), Database (`055_phase6_server_side_aggregation.sql`), Documentation (`CHANGELOG.md`, `AI_CONTEXT.md`)
- **Summary**: Added `SECURITY INVOKER` Postgres RPCs `get_cross_zone_counts()` and `get_attendance_report_aggregates(p_event_ids, p_allowed_zones)` in migration `055_phase6_server_side_aggregation.sql`. Updated `queryCrossZoneCounts()` and `computeAttendanceReportsData()` to aggregate counts, levels, and church/zone groupings in PostgreSQL (with graceful fallback to raw queries if migration 055 is pending), eliminating full-row `people` and `attendance_records` + `profiles` transfers.
- **Reason**: Reduce server-side JS aggregation overhead and Supabase network payload while preserving RLS, role scopes, and report accuracy.

## 2026-12-31 — Phase 4/12: React Rendering Optimization
- **Feature**: Memoized Calendar Month Grid Cells, Deferred Search Filtering & Render Count Benchmarks
- **Affected Modules**: Calendar (`calendar-workspace.tsx`), Utilities (`inventory-workspace.tsx`), Ministers (`ministers-workspace.tsx`), Performance Monitor (`logger.ts`, `performance-monitor.tsx`), Documentation (`CHANGELOG.md`, `AI_CONTEXT.md`)
- **Summary**: Extracted `CalendarMonthCell = React.memo(...)` in `CalendarWorkspace` with stable state setters (`setSelectedDateKey`, `setViewingEvent`) so opening dialogs or modals no longer rerenders all 35–42 day cells. Added `React.useDeferredValue` to search filtering in `InventoryWorkspace` and `MinistersWorkspace` to keep keystrokes non-blocking. Extended `OptimizationBenchmarkEntry` and `PerformanceMonitor` with `beforeRenderCount` / `afterRenderCount` tracking.
- **Reason**: Reduce unnecessary React commit work on modal/dialog interactions and keep local search typing responsive.

## 2026-12-31 — Phase 3/12: Component Lazy Loading
- **Feature**: On-Demand Dynamic Imports for QR Scanner, Tutorial QA Runner & Report Dynamic Sections
- **Affected Modules**: Attendance (`attendance-workspace.tsx`), Tutorials (`tutorial-provider.tsx`), Reports (`report-registry.ts`, `dynamic-report-sections.tsx`, `gatherings-reports-workspace.tsx`, `attendance-reports-workspace.tsx`, `reports-workspace.tsx`), Documentation (`CHANGELOG.md`, `AI_CONTEXT.md`)
- **Summary**: Converted `QrScannerPanel` (`jsqr`) in `AttendanceWorkspace` and `TutorialQaModal` in `TutorialProvider` (gated behind `qaModalOpen`) to `next/dynamic(..., { ssr: false })`. Extracted `getWidgetThemeBorderClass()` into `report-registry.ts` and converted `DynamicReportSections` (which pulls `BuilderWidgetRenderer` + `recharts`) to `next/dynamic(..., { ssr: false })` with compact section-level placeholders across `GatheringsReportsWorkspace`, `AttendanceReportsWorkspace`, and `ReportsWorkspace`.
- **Reason**: Eliminate upfront JS parsing of QR scanning, Tutorial QA auditing, and custom report widget charts until the user opens those sections, keeping report summary metrics visible immediately.

## 2026-12-31 — Phase 2/12: Bundle Size Reduction & Analyzer Benchmark Support
- **Feature**: Dynamic PDF/QR Imports, Dead Leaflet Cleanup & Bundle Benchmark Fields
- **Affected Modules**: Calendar Print (`calendar-pdf.ts`), QR PDF (`qr-pdf.ts`), Dashboard (removed unused `church-area-leaflet-map.tsx` & `leaflet-ministry-map.tsx`), Performance Monitor (`logger.ts`, `performance-monitor.tsx`), Documentation (`CHANGELOG.md`, `AI_CONTEXT.md`)
- **Summary**: Converted top-level `jspdf` and `qrcode` imports in `calendar-pdf.ts` and `qr-pdf.ts` into on-demand dynamic imports inside `generateCalendarPdf()` and `generateQrBulkPdf()` so PDF/QR libraries are excluded from initial route execution until export is triggered. Removed unused dead Leaflet map components (`church-area-leaflet-map.tsx`, `leaflet-ministry-map.tsx`). Extended `OptimizationBenchmarkEntry` and `PerformanceMonitor` to display route bundle size benchmarks (`route`, `beforeSizeKb`, `afterSizeKb`, `Reduction %`, `Before/After Load Time`) alongside Phase 1 query benchmarks.
- **Reason**: Reduce initial client JS execution overhead and track verified route bundle reductions in Admin Performance Monitor.

## 2026-12-31 — Phase 1/12: Database Query Optimization & Benchmark Tracking
- **Feature**: Targeted Supabase Query & Index Optimizations + Optimization Benchmarks UI
- **Affected Modules**: Dashboard Map (`dashboard-map.ts`), Reports (`reports.ts`), Attendance (`attendance.ts`), Performance Monitor (`logger.ts`, `performance-monitor.tsx`), Database (`054_phase1_query_optimization_indexes.sql`), Documentation (`CHANGELOG.md`, `AI_CONTEXT.md`)
- **Summary**: Added partial/composite indexes (`idx_people_active_zone_sort`, `idx_attendance_records_event_checked_in`, `idx_person_action_steps_active_step_date`). Wrapped `getDashboardMinistryMapData()` with `"use cache"` (`minutes`), eliminated `SELECT *` on `v_people_summary`/`v_milestone_summary`, replaced 2-step `people → person_action_steps` sequential waterfall in `getMonthlyActionStepTrends()` with an `!inner` join, and parallelized `resolveAttendanceReportZones()` with `attendance_records` lookup in `getEventAttendanceRecords()`. Added **Optimization Benchmarks** in `PerformanceMonitor` with `Capture Run`, `Compare Runs`, `View Details`, `Copy Diagnostics`, and persisted `localStorage` history.
- **Reason**: Reduce Supabase query RTTs, eliminate redundant `SELECT *` / sequential awaits, and track verified Before → After query optimizations in Admin Performance Monitor.

## 2026-12-31 — Utilities Module (Inventory & Car Scheduling)
- **Feature**: Equipment Inventory & Vehicle Reservation System
- **Affected Modules**: Utilities (`/utilities/inventory`, `/utilities/car-scheduling`, `InventoryWorkspace`, `CarSchedulingWorkspace`, `sidebar.tsx`, `permissions.ts`, `queryKeys.utilities`), Database (`052_utilities_module.sql`), Documentation (`CHANGELOG.md`, `MODULE_REFERENCE.md`, `ROLES_AND_PERMISSIONS.md`, `AI_CONTEXT.md`, `ANTIGRAVITY_INSTRUCTIONS.md`)
- **Summary**: Added the Utilities module with collapsible sidebar navigation (`Inventory`, `Car Scheduling`) on desktop and a compact submodule switcher on mobile. Implemented equipment inventory tracking with atomic `borrow_inventory_item` / `return_inventory_item` RPCs, partial returns, damaged/missing tracking, overdue detection, and item detail drawers. Implemented calendar-based vehicle scheduling (seeded with `Travis`), separate `Driver` and `Requested By` fields, overlap prevention for `Approved` reservations, status workflows (`Pending`, `Approved`, `Rejected`, `Cancelled` with reason, `Completed`), and vehicle fleet management.
- **Reason**: Centralize church equipment borrowing/returns and vehicle reservations with strict stock integrity, overlap prevention, and role-based access control.

## 2026-12-31 — Calendar Print Event Visibility & Adaptive Row Layout
- **Feature**: Full Event Visibility in Print Studio & Adaptive Density-Weighted Rows
- **Affected Modules**: Calendar Print (`src/lib/calendar/calendar-pdf.ts`, `CalendarPrintStudio`), Documentation (`CHANGELOG.md`)
- **Summary**: Removed the 2-event / `"+X more"` cap in `CalendarPrintStudio` and `generateCalendarPdf()`. Added `computeAdaptiveMonthLayout()` to weight week-row heights by event density across 4, 5, or 6 weeks, dynamically scale pill height/gap/font size to fit all events on one page per month, wrap 2-line titles when space permits, and surface a tight-fit warning with a one-click `Enable Details Appendix` toggle for ultra-dense schedules.
- **Reason**: Ensure every scheduled event visible in the Calendar is also printed in Print Preview and exported PDFs without truncation behind `"+X more"`.

## 2026-12-30 — Diagnostics-Driven Cross Zones, Church Levels & Reports Optimization
- **Feature**: SSR-to-IDB Cache Seeding, 5-Minute Freshness Window & Year-Scoped Gathering Attendance
- **Affected Modules**: Cross Zones (`CrossZonesWorkspace`), Church Levels (`GatheringsWorkspace`), Reports (`src/lib/supabase/gatherings.ts`), Documentation (`CHANGELOG.md`)
- **Summary**: Seeded IndexedDB cache on initial SSR mount in `CrossZonesWorkspace` and `GatheringsWorkspace` and extended the fresh-cache window from `1m` to `5m` so returning to initial views hits local cache instead of re-fetching. Scoped `gathering_attendance` in `computeGatheringReportsData()` to the selected `filters.year` instead of scanning all historical years.
- **Reason**: Address `cross-zones:fetchPeople` (`1.6s–3.5s`), `gatherings:fetchWorkspace` (`1.8s–2.1s`), and `/reports/church-levels` (`23.7s` cold SSR) bottlenecks identified in Performance Diagnostics.

## 2026-12-30 — Platform-Wide Performance Optimization & Diagnostics
- **Feature**: Lazy-Loaded Admin/Print Bundles, Scoped Settings Queries, Calendar Prefetching & Extended Perf Diagnostics
- **Affected Modules**: Settings (`settings/page.tsx`, `AdministrationWorkspace`, `AuditLogsWorkspace`), Calendar (`CalendarWorkspace`, `queryKeys.calendar`), Performance Monitor (`logger.ts`, `sidebar.tsx`), Documentation (`CHANGELOG.md`)
- **Summary**: Lazy-loaded all 8 Administration sub-modules (`UsersManagement`, `ChurchManagementContent`, `BulkImportWizard`, `AuditLogsWorkspace`, `PerformanceMonitor`, `QrManagement`, `ReportBuilder`) and `CalendarPrintStudio` (`jspdf`) via `next/dynamic` to shrink initial route bundles. Scoped `settings/page.tsx` server queries so `getAuditLogs` only runs when `?section=administration&tab=audit-logs` is active (with on-demand client fallback in `AuditLogsWorkspace`). Scoped `queryKeys.calendar.month` by `userId:role` and added quiet adjacent-month prefetching on normal connections. Extended `PagePerfStat` and `formatDiagnosticsReport()` with `cold`/`warm` load mode, `navigationMs`, `skeletonMs`, and `backgroundRefreshMs`.
- **Reason**: Reduce initial JS payload, eliminate unnecessary server queries on `/settings`, speed up Calendar month transitions, and surface cold vs. warm navigation timings in Performance Monitor.

## 2026-12-30 — Calendar Filter & Sort
- **Feature**: Compact `Filter & Sort` Popover / Bottom Sheet & Print Studio Sync
- **Affected Modules**: Calendar (`CalendarFilterSort`, `CalendarWorkspace`, `CalendarPrintStudio`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Added `Filter & Sort` beside the month navigation (desktop popover, mobile bottom sheet with Apply/Clear All) supporting multi-select Churches, multi-select Church Levels, Program Types, dynamic Program Subtypes, and per-day sorting (`Earliest First`, `Latest First`, `Title A–Z`, `Title Z–A`, `Program Type`). Filters combine with `AND` across categories and `OR` within multi-selects over cached monthly events with zero extra Supabase requests, persist across month changes, show an empty-state banner when no events match, and sync with `CalendarPrintStudio`.
- **Reason**: Let ministry leaders and secretaries quickly narrow and order dense monthly schedules on both screen and print without adding permanent filter rows.

## 2026-12-30 — Optional Calendar Event Time (`is_all_day`)
- **Feature**: All-Day / Time Not Specified Calendar Events
- **Affected Modules**: Calendar (`050_calendar_optional_time.sql`, `src/types/calendar.ts`, `src/lib/supabase/calendar.ts`, `ResponsiveTimePicker`, `CalendarWorkspace`, `CalendarPrintStudio`, `calendar-pdf.ts`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Added `is_all_day boolean NOT NULL DEFAULT false` on `calendar_events` (migration `050`). Defaulted new events in the Add/Edit wizard to `All-day / Time not specified` (hiding time fields), allowed optional Start/End Time when disabled (requiring both if either is provided and validating `End > Start` without auto-filling `9:00 AM`), and rendered `"Time not specified"` in Event Details/Day Panel while omitting placeholder times in Print Preview and PDF export.
- **Reason**: Allow ministry leaders and secretaries to schedule events whose exact times are not yet finalized.

## 2026-12-30 — Multi-Role `fk_profiles_role` Fix & Normalized `profile_roles`
- **Feature**: Seed `secretary` in `roles` Lookup & Atomic `profile_roles` Sync
- **Affected Modules**: Auth & RBAC (`049_roles_seed_secretary_and_profile_roles.sql`, `src/app/(dashboard)/ministers/actions.ts`), Documentation (`ROLES_AND_PERMISSIONS.md`, `CHANGELOG.md`)
- **Summary**: Seeded `secretary` (and all active system roles) into `public.roles` to satisfy `fk_profiles_role` when `Secretary` is the primary role (e.g., `Secretary + Leader`). Added normalized `public.profile_roles` (`profile_id`, `role_id`) with RLS, backfilled existing role assignments, and added an atomic `AFTER INSERT OR UPDATE` trigger (`sync_profile_roles_from_profile`) to keep `profile_roles` in sync with `profiles.role`/`profiles.roles`. Added friendly role-constraint error messages in `ministers/actions.ts`.
- **Reason**: Fix `insert or update on table "profiles" violates foreign key constraint "fk_profiles_role"` when saving `Secretary + Leader` or `Secretary` accounts.

## 2026-12-30 — Multi-Role `profiles_roles_check` & Secretary Permission Resolution Fix
- **Feature**: `profiles_roles_check` Migration & Multi-Role Permission Resolution (`Secretary + Leader`, `Pastor + Secretary`)
- **Affected Modules**: Auth & RBAC (`048_profiles_roles_check_secretary.sql`, `src/lib/auth/permissions.ts`), Calendar (`src/app/(dashboard)/calendar/actions.ts`, `CalendarWorkspace`), Documentation (`ROLES_AND_PERMISSIONS.md`, `CHANGELOG.md`)
- **Summary**: Updated `profiles_roles_check` on `profiles.roles` (`text[]`) to allow `'secretary'`, and updated `public.can_manage_calendar_event()` and `calendar_programs` RLS policies to check `'admin' = ANY(p.roles) OR 'secretary' = ANY(p.roles)`. Updated `canModifyRecords`, `canViewReports`, `canViewCalendar`, `canCreateCalendarEvent`, `getAllowedCalendarScopes`, `canManageCalendarEvent`, `canManageCalendarPrograms`, and `canCustomizeCalendarColors` in `permissions.ts` to resolve permissions across `getUserRoles(profile)` so combined roles like `Secretary + Leader` retain both Calendar administration and Leader discipleship/reporting access without granting Admin privileges.
- **Reason**: Fix `new row for relation "profiles" violates check constraint "profiles_roles_check"` when assigning `Secretary` alongside another role.

## 2026-12-30 — Ministers & Workers Search Performance Fix
- **Feature**: Cache-First Local Search, 300ms Debounced Server Fallback & Trigram DB Indexes
- **Affected Modules**: Ministers (`047_ministers_search_indexes.sql`, `MinistersWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Replaced per-keystroke `fetchMinistersAction` calls in `MinistersWorkspace` with TanStack Query (`queryKeys.ministers.list("base")`, 5m `staleTime`, `keepPreviousData`) + instant local filtering across `searchInput`, Cross Zone, Ministry, Role, and Status filters (`0` Supabase calls when cached). Added a 300ms debounced server-side search fallback with monotonic request-ID cancellation for large datasets (`>= 500` records) and a compact inline spinner instead of full-page skeletons. Added `pg_trgm` GIN trigram and composite filter indexes on `profiles` (migration `047`), plus `ministers:search` Performance Monitor tracking.
- **Reason**: Eliminate ~300–1200ms network roundtrips on every keystroke/filter change in Ministers & Workers.

## 2026-12-30 — Secretary Role & Calendar Permissions
- **Feature**: `Secretary` Role & Admin/Secretary-Only Calendar Management
- **Affected Modules**: Auth & RBAC (`046_secretary_role_and_calendar_permissions.sql`, `src/types/auth.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/preview.ts`), Calendar (`src/app/(dashboard)/calendar/actions.ts`, `CalendarWorkspace`), Documentation (`ROLES_AND_PERMISSIONS.md`, `MODULE_REFERENCE.md`, `AI_CONTEXT.md`, `ANTIGRAVITY_INSTRUCTIONS.md`, `CHANGELOG.md`)
- **Summary**: Added the `secretary` role (`Secretary`) to `profiles_role_check`, `USER_ROLES`, `ACCOUNT_ROLES`, `ROLE_LABELS`, and `PREVIEWABLE_ROLES`. Restricted Calendar event creation/editing/deletion, Calendar program management, and Calendar legend customization strictly to `admin` and `secretary` across UI, Server Actions, and Supabase RLS (`can_manage_calendar_event`, `calendar_programs`). Kept all other authenticated roles (`pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, `usher`) as View & Print only. Restricted assigning/removing `secretary` to `admin` only via `CREATABLE_ROLES_MAP`, and ensured `secretary` does not inherit Admin or ministry-database permissions.
- **Reason**: Delegate Calendar administration to a dedicated Secretary role without granting Admin privileges or allowing non-Calendar roles to modify church-wide schedules.

## 2026-12-30 — Calendar Legend Color Picker `NEXT_REDIRECT` Fix
- **Feature**: Safe Session Check & `unstable_rethrow` in `saveCalendarColorsAction`
- **Affected Modules**: Calendar (`src/app/(dashboard)/calendar/actions.ts`), Documentation (`CHANGELOG.md`)
- **Summary**: Replaced `requireApprovedProfile()` (which throws `NEXT_REDIRECT`) with `getCurrentUserProfile()` in `saveCalendarColorsAction()` and added `unstable_rethrow(err)` in the catch block so modal color saves return structured `{ success, error }` responses instead of swallowing `NEXT_REDIRECT`.
- **Reason**: Fix `NEXT_REDIRECT` toast errors when saving Church Level legend labels and colors.

## 2026-12-30 — Calendar Modal Scroll & Portaled Multi-Select Fix
- **Feature**: Portaled `CalendarMultiSelect`, Single Modal Scroll Container & Themed Scrollbars
- **Affected Modules**: Global Styles (`globals.css`), Calendar (`CalendarMultiSelect`, `CalendarWorkspace`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Portaled `CalendarMultiSelect` desktop dropdowns and mobile bottom sheets to `document.body` with viewport collision detection (opening upward/downward dynamically), clamped `max-height`, independent wheel/touch scrolling, and `ArrowUp`/`ArrowDown`/`Enter`/`Escape` keyboard navigation. Fixed competing nested scrollbars in the Add/Edit Calendar Event modal by applying `overflow-hidden` on `DialogContent` so only the inner form body scrolls while header and footer remain fixed. Added slim, rounded Light/Dark themed scrollbars in `globals.css` with `--primary` hover/active states.
- **Reason**: Prevent Church Levels and Satellite Churches dropdowns from clipping inside the modal scroll container or rendering behind the sticky footer, and align all scrollbars with the GGM CMS theme.

## 2026-12-30 — Calendar Event Form 2-Step Wizard
- **Feature**: 2-Step Add/Edit Calendar Event Wizard (`Step 1 of 2` / `Step 2 of 2`)
- **Affected Modules**: Calendar (`CalendarWorkspace`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Split the Add/Edit Calendar Event dialog into a 2-step wizard with a `Step 1 of 2` / `Step 2 of 2` progress header and sticky footer (`Cancel` / `Next` on Step 1; `Back` / `Create Event` or `Save Changes` on Step 2). Step 1 covers Event Type, Program (with Add/Manage), and Scope/Assignment with required-field validation before advancing; Step 2 covers Event Title (prefilled from the selected program when creating), Date, Start/End Time, optional Venue, and optional Description while preserving all entered values when navigating Back/Next.
- **Reason**: Reduce vertical clutter and scrolling in the Add/Edit Event modal on both desktop and mobile.

## 2026-12-30 — Calendar UI Refinement (Main Church Label & Advanced Color Picker)
- **Feature**: `is_main` Event Labels & Full-Spectrum Legend Color Picker
- **Affected Modules**: Calendar (`src/lib/calendar/colors.ts`, `CalendarColorPicker`, `CalendarWorkspace`, `CalendarPrintStudio`, `calendar-pdf.ts`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Updated Calendar Event Details and Day Panel to label single `is_main` church events as `Main Church` / `Assigned Church`, single non-main satellite church events as `Satellite Church` / `Assigned Satellite Church`, and multi-church events as `Assigned Churches` without hardcoding church names. Replaced the preset-only legend swatch grid with `CalendarColorPicker` featuring a 2D saturation/brightness spectrum, hue slider, HEX & RGB inputs, quick presets, per-level reset, and a mobile bottom sheet, with full Print Preview and PDF color support.
- **Reason**: Clearly distinguish Main Church events from Satellite Church events in details and let authorized leaders pick exact HEX/RGB colors for Church Level legends.

## 2026-12-30 — Calendar Event Flow Restructure
- **Feature**: Guided 4-Step Event Flow (`Event Type → Program → Assignment → Details`), Configurable Programs & GGM Bagong Silang Red Rule
- **Affected Modules**: Calendar (`045_calendar_programs_and_event_types.sql`, `src/types/calendar.ts`, `src/lib/calendar/colors.ts`, `src/lib/supabase/calendar.ts`, `src/app/(dashboard)/calendar/actions.ts`, `src/app/(dashboard)/calendar/page.tsx`, `CalendarWorkspace`, `CalendarPrintStudio`, `calendar-pdf.ts`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Added `calendar_programs` lookup table and `program_id`/`program_name` on `calendar_events` (migration `045`), safely migrating legacy event types into `Church Program`, `Level Program`, and `Special Event`. Rebuilt Add/Edit Event into a progressive 4-step flow (`1. Event Type → 2. Program → 3. Scope/Assignment → 4. Event Details`) with inline program creation/renaming/archiving (`createCalendarProgramAction`, `updateCalendarProgramAction`). Enforced fixed `red` styling for `GGM Bagong Silang` church-scoped events across Calendar, Legend, Event Details, Print Preview, and PDF export.
- **Reason**: Simplify event creation for ministry workers, support database-driven custom programs, and align calendar colors with ministry levels and GGM Bagong Silang's main-church designation.

## 2026-12-30 — Calendar `venue` Column Fallback Fix
- **Feature**: Graceful `venue` Fallback on Calendar Event Create & Update
- **Affected Modules**: Calendar (`src/lib/supabase/calendar.ts`), Documentation (`CHANGELOG.md`)
- **Summary**: Added a graceful fallback to `LEGACY_CALENDAR_COLUMNS` (omitting `venue`) in `createCalendarEvent()` and `updateCalendarEvent()` when `calendar_events.venue` has not yet been added in Supabase, matching `getCalendarEventsForRange()` and `getCalendarEventById()`. Empty venue values continue to save as `null`.
- **Reason**: Prevent create/edit failures when migration `043_calendar_event_assignments.sql` has not yet been executed on the target Supabase instance.

## 2026-12-30 — Main Church Designation & Badge
- **Feature**: Main Church (`MAIN`) Badge & Admin-Only Designation Control
- **Affected Modules**: Churches (`044_main_church_designation.sql`, `src/types/people.ts`, `src/lib/supabase/churches.ts`, `src/lib/auth/permissions.ts`, `src/app/(dashboard)/cross-zones/actions.ts`, `MainChurchBadge`), Dashboard Map (`DashboardMapWorkspace`, `PhilippinesMinistryMap`, `ChurchAreaLeafletMap`, `ChurchAreaMaplibreMap`), Cross Zones (`CrossZoneNav`, `ChurchManagementModal`), Calendar (`CalendarMultiSelect`, `CalendarWorkspace`, `CalendarPrintStudio`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Added `is_main` boolean (default `false`) to `satellite_churches` with a partial unique index (`idx_satellite_churches_single_main`) enforcing at most one main church at a time and designating **GGM Bagong Silang** as `MAIN`. Added `canSetMainChurch` (`admin` only) and `setMainChurchAction()` with audit logging (`Main Church Designated`). Displayed a compact gold `MAIN` badge (`MainChurchBadge`) consistently across Satellite Church lists, Church Management, Calendar church selection & event details, and the Dashboard Ministry Map.
- **Reason**: Clearly distinguish GGM Bagong Silang as the Main Church across all modules while keeping it a designation rather than a separate church type.

## 2026-12-30 — Calendar UX & Event Management Refinement
- **Feature**: Multi-Church & Multi-Level Assignments, Optional Venue, Title-Only Month Cells & Church Level Legend Customization
- **Affected Modules**: Calendar (`043_calendar_event_assignments.sql`, `src/types/calendar.ts`, `src/lib/calendar/colors.ts`, `src/lib/supabase/calendar.ts`, `src/app/(dashboard)/calendar/actions.ts`, `CalendarMultiSelect`, `CalendarWorkspace`, `CalendarPrintStudio`, `calendar-pdf.ts`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Added relational join tables `calendar_event_churches` and `calendar_event_levels` plus optional `venue` on `calendar_events` (migration `043_calendar_event_assignments.sql`); replaced single Church and Church Level dropdowns with responsive searchable `CalendarMultiSelect` (desktop popover + mobile bottom sheet with sticky Apply button) scoped to authorized churches/levels; removed time prefixes from desktop/tablet month grid cells (keeping times in Event Details, Edit Event, and Print Studio when `Show Event Times` is enabled); restricted Legend Customization to the 6 Church Levels (`Adult`, `Young Adult`, `Singles`, `Youth`, `Bridging`, `Kids`) with customizable display aliases (`IAM`, `JGEN`, `MOVE`, `KIDSTORY`) and colors while keeping standard event types fixed; styled multi-level events with a neutral `slate` indicator in cells and full level badges in details; and updated Print Studio & PDF export for multi-assignments, custom level aliases, and optional venue in overflow details.
- **Reason**: Support multi-church and multi-level ministry events cleanly without comma-separated hacks, declutter month cells, and allow ministry-specific level branding without renaming database levels.

## 2026-12-30 — Calendar Print Studio
- **Feature**: Calendar Print Studio (Live Preview, Multi-Page Bulk PDF & Browser Print)
- **Affected Modules**: Calendar (`src/lib/calendar/calendar-pdf.ts`, `CalendarPrintStudio`, `CalendarWorkspace`, `calendar.ts`, `calendar/actions.ts`), Documentation (`CHANGELOG.md`)
- **Summary**: Added **Print Calendar** beside `+ Add Event`, opening the Calendar Print Studio (large dialog on desktop, full-screen tabbed view on mobile). Supports `A4`, `Letter`, `Legal`, `A3`, and `Custom` (mm) paper sizes in `Landscape` or `Portrait`; `Current Month`, `Select Month`, `Month Range`, and `Full Year` (12 pages) with strictly 1 month per page; customization toggles (Church Logo, Church Name, Event Times, Legend, Color/B&W, Compact/Comfortable, Overflow Appendix); Event Type/Church/Cross Zone/Church Level filters; live scaled preview with page navigation & zoom; and multi-page `jsPDF` generation with progress reporting.
- **Reason**: Let pastors and leaders preview, print, or download single-month or full-year ministry calendars with accurate physical dimensions and configured colors.

## 2026-12-30 — Calendar UX Refinement (Viewport Fit, Date/Time Pickers, Custom Legend Colors)
- **Feature**: Viewport-Fitted Grid, Responsive Date/12h Time Pickers & Configurable Legend Colors
- **Affected Modules**: Calendar (`src/lib/calendar/colors.ts`, `calendar-date-time-pickers.tsx`, `CalendarWorkspace`, `calendar/actions.ts`, `calendar/page.tsx`), Permissions (`canCustomizeCalendarColors`), Documentation (`CHANGELOG.md`)
- **Summary**: Fitted the desktop monthly Calendar grid dynamically to `100dvh` across 4, 5, or 6 week rows without page-level vertical scrolling; replaced native date/time inputs with custom responsive Popover/Bottom-Sheet Date and 12-hour Time pickers (supporting direct typing and `End Time > Start Time` validation); added clickable Event Type & Church Level legend filtering with `Reset Filters`; and added persistent customizable legend colors (`app_settings.calendar_color_settings`) for Admin/Pastor (all categories) and Level Pastor/Level Head (assigned Church Level).
- **Reason**: Deliver a crisp, zero-scroll desktop calendar experience, touch-friendly mobile pickers, and customizable ministry color coding.

## 2026-12-30 — Calendar Module
- **Feature**: Responsive Monthly Calendar Module (`/calendar`)
- **Affected Modules**: Calendar (`src/types/calendar.ts`, `src/lib/supabase/calendar.ts`, `src/app/(dashboard)/calendar/actions.ts`, `src/app/(dashboard)/calendar/page.tsx`, `CalendarWorkspace`), Permissions (`canViewCalendar`, `canCreateCalendarEvent`, `getAllowedCalendarScopes`, `canManageCalendarEvent`), Query Keys (`queryKeys.calendar`), Navigation (`sidebar.tsx`), SQL Migration (`042_calendar_events.sql`), Documentation (`AI_CONTEXT.md`, `MODULE_REFERENCE.md`, `ROLES_AND_PERMISSIONS.md`, `CHANGELOG.md`)
- **Summary**: Added a responsive Sunday–Saturday monthly Calendar module with colored event labels (`Sunday Service`, `Church Level Gathering`, `Cross Zone Activity`, `Special Event`, `Other`), floating date panel / mobile bottom sheet, Add/Edit/Delete with confirmation, month-range fetching via TanStack Query with optimistic updates and rollback, and RLS-enforced scope permissions (`Church-wide`, `Satellite Church`, `Cross Zone`, `Church Level`). Includes `recurrence_rule` and `metadata` columns for future recurring events, reminders, push notifications, and attendance integration.
- **Reason**: Give GGM leadership and workers a unified, permission-scoped monthly ministry schedule across all satellites, Cross Zones, and Church Levels.

## 2026-12-28 — Scalable Report Builder Event Scope Filtering & Legacy Event Scope Audit
- **Feature**: Multi-Select `eventScopes` Filter in Report Builder & Admin Event Scope Audit
- **Affected Modules**: Report Builder (`custom-builder-types.ts`, `custom-report-builder.ts`, `custom-builder-actions.ts`, `CustomReportBuilderWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Added multi-select `eventScopes` filtering (`Church-wide`, `Satellite Church`, `Cross Zone`, `Church Level`) to `BuilderWidgetFilters`, enforced consistently across Builder Preview, live Report pages, and segment drill-downs. New Attendance widgets default to `Cross Zone` on Cross Zone Reports, `Church Level` on Church Level Reports, and `All Scopes` on Attendance Reports without mutating existing saved widgets or classifying Church Level events as `"No Cross Zone"`. Added an Admin-only **Event Scope Audit** modal in Report Builder to inspect and assign `event_scope`/`event_owner` on legacy events without modifying attendance records.
- **Reason**: Prevent Church Level special events from leaking into Cross Zone-scoped reports while preserving genuine `"No Cross Zone"` attendee tracking.

## 2026-12-28 — System-Wide Loading, Cache-First Navigation & Logout Cache Isolation
- **Feature**: Smart Bandwidth-Aware Prefetching, Hover Route Warming & Sign-Out Cache Clearing
- **Affected Modules**: Query Provider (`query-provider.tsx`), Offline Cache (`idb.ts`), Navigation (`sidebar.tsx`), Dashboard (`DashboardCommandCenter`), Church Levels (`GatheringsWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Configured TanStack Query defaults (`staleTime: 5m`, `refetchOnWindowFocus: false`) to prevent redundant window-focus refetches, added hover/focus route prefetching on sidebar links, guarded Dashboard background prefetches against `saveData`/2G connections with `3m` staleTime, prevented Church Levels from clearing visible rows on gathering switches before IndexedDB cache read completes, and added `idbClearAllCaches()` + `queryClient.clear()` on Sign Out for strict multi-account cache isolation.
- **Reason**: Reduce full-page skeleton flashing during module navigation and guarantee cached data never leaks across account switches.

## 2026-12-28 — Report Builder Chart Segment & Legend Drill-Down
- **Feature**: Clickable Chart Segments & Legend Items with Lazy Drill-Down Drawer
- **Affected Modules**: Reports (`BuilderWidgetRenderer`, `BuilderDrilldownDrawer`, `src/lib/supabase/custom-report-builder.ts`, `src/app/(dashboard)/reports/custom-builder-actions.ts`), Documentation (`CHANGELOG.md`)
- **Summary**: Made every Report Builder chart segment and legend item clickable (Pie/Donut slices + legends, Bar, Line, Leaderboard, Matrix Table, Progress Bar, Metric Card), including `"No Cross Zone"` (`cross_zone IS NULL / empty`). Clicking fetches matching records on demand via `executeBuilderWidgetDrilldown()` (preserving all widget filters and role-based Satellite Church/Cross Zone scopes) and opens `BuilderDrilldownDrawer` (right-side drawer on desktop, bottom sheet on mobile) with Full Name, Personal Level, Status, Event Name, Attendance Date, Cross Zone, and clickable person profile inspection.
- **Reason**: Allow leadership to drill straight from any Report Builder chart segment or legend item—including unassigned `"No Cross Zone"` entries—into the exact matching people and their profiles.

## 2026-12-28 — Report Builder Visualization Sync Fix
- **Feature**: Single-Source-of-Truth Visualization Mapping & Live Router Refresh
- **Affected Modules**: Reports (`DynamicReportSections`, `CustomReportBuilderWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Fixed `DynamicReportSections` to convert `UnifiedReportWidgetConfig` (`chartType`) via `toBuilderWidgetConfig(widget)` before passing to `BuilderWidgetRenderer`, matching Report Builder previews across Metric Card, Bar Chart, Line Chart, Pie/Donut Chart, Leaderboard, Matrix Table, and Progress Bar. Added live widget result refresh and `router.refresh()` on save/reset in `CustomReportBuilderWorkspace` so Reports pages reflect saved changes immediately without a manual browser refresh.
- **Reason**: Saved Report Builder visualization types (e.g., Donut/Pie Chart) were ignored on live Reports pages because `widget.visualization` was undefined when `chartType` was not mapped.

## 2026-12-16 — Cross Zones `fetchPeople` Caching & IndexedDB Acceleration
- **Feature**: Server-Side `"use cache"` for `getPeoplePaginated()` & Fresh-Cache Skip in `CrossZonesWorkspace`
- **Affected Modules**: Cross Zones (`src/lib/supabase/people.ts`, `CrossZonesWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Wrapped `getPeoplePaginated()` in `getCachedPeoplePaginated()` using `"use cache"` (tagged with `CACHE_TAGS.reportsAll`, `reportsZone`, `reportsLevel`), and updated `CrossZonesWorkspace` filter/pagination effects to read IndexedDB cache first and skip redundant `fetchPeopleAction` calls when cached data is `< 60s` old.
- **Reason**: Optimize `cross-zones:fetchPeople` (previously 1.35s on uncached filter/zone switches).

## 2026-12-16 — Custom Export Builder
- **Feature**: Guided 7-Step Custom Export Builder (`/cross-zones/export`)
- **Affected Modules**: Permissions (`canCustomExport`), Export (`custom-export-types.ts`, `custom-export-generator.ts`, `src/lib/supabase/custom-export.ts`, `src/app/(dashboard)/cross-zones/export/actions.ts`, `page.tsx`, `CustomExportBuilder`), Cross Zones (`CrossZonesWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Added the Custom Export Builder for `admin`, `pastor`, `level_pastor`, and `level_head`, enforcing Satellite Church scope for `level_pastor`/`level_head` across all 5 data sources (People Database, Action Steps, Monthly Summaries, Attendance Records, Church Level Memberships). Includes scope selection, collapsible column categories with drag-and-drop reordering and custom header renaming, multi-condition filters, multi-level grouping and sorting, live server-side preview, Excel (`.xlsx` with frozen headers, auto-filters, and optional per-church/per-zone worksheets) & UTF-8 CSV (`.csv`) generation, and per-user saved export presets.
- **Reason**: Allow leadership to build and reuse custom filtered, formatted Excel/CSV exports directly inside GGM CMS without manual spreadsheet cleanup.

## 2026-12-16 — Church Levels `gatherings:fetchWorkspace` Caching & Tab-Switch Optimization
- **Feature**: Server-Side `"use cache"` & Client Fresh-Cache Skip for `gatherings:fetchWorkspace`
- **Affected Modules**: Church Levels (`src/lib/supabase/gatherings.ts`, `GatheringsWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Wrapped `getGatheringWorkspaceWithPerf()` with `"use cache"` (`getCachedGatheringWorkspace`, tagged with `CACHE_TAGS.reportsAll` / `reportsZone`), skipped redundant `fetchGatheringWorkspaceAction` calls in `GatheringsWorkspace.loadWorkspace` when IndexedDB cache is fresh (`< 60s`), and avoided re-fetching workspace data on `Database` / `Care & Follow-Ups` tab switches when people are already loaded.
- **Reason**: Eliminate the 4.25s `gatherings:fetchWorkspace` bottleneck reported by GGM CMS Performance Diagnostics.

## 2026-12-16 — Dashboard Recent Activity Performance Optimization
- **Feature**: SSR Preloading, Cache-Aware Skipping & Partial DESC Indexes for `dashboard:recentActivity`
- **Affected Modules**: Dashboard (`src/app/(dashboard)/page.tsx`, `DashboardCommandCenter`, `DashboardRecentActivity`), SQL Migration (`041_dashboard_recent_activity_indexes.sql`), Documentation (`CHANGELOG.md`)
- **Summary**: Eliminated the 2.8s client-side Server Action waterfall on Dashboard load by fetching `getRecentMinistryActivity(supabase, 4)` in parallel with `getDashboardMinistryMapData(supabase)` during SSR (backed by `"use cache"`), passing `initialRecentActivity` into `DashboardRecentActivity`, skipping redundant client fetches when SSR data or fresh (<60s) IndexedDB cache is present, and adding partial `DESC` indexes (`idx_person_action_steps_recent_active`, `idx_people_recent_updated_active`).
- **Reason**: Remove the slowest API bottleneck (`dashboard:recentActivity` at ~2824ms) reported by GGM CMS Performance Diagnostics.

## 2026-12-16 — Simplify Pending Profile Row Actions in Church Levels
- **Feature**: Conditional Row Action Visibility for Incomplete / Pending Profiles
- **Affected Modules**: Church Levels (`GatheringsWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Hidden View (`Eye`), Promote (`Award`), and Edit (`Pencil`) icon buttons on `is_pending_profile` rows across both desktop table and mobile card views in `GatheringsWorkspace`, keeping `Complete Profile` as the primary CTA alongside Transfer and Remove actions, and automatically restoring View/Promote/Edit once the profile is completed.
- **Reason**: Reduce visual clutter in Church Levels and guide users directly to completing incomplete profiles before viewing, editing, or promoting.

## 2026-12-16 — Church-Grouped Cross Zone Transfer
- **Feature**: Collapsible Satellite Church → Cross Zone Selector in Manage Progress
- **Affected Modules**: Cross Zones (`ManageProgressModal`, `CrossZonesWorkspace`), Documentation (`CHANGELOG.md`)
- **Summary**: Replaced the flat Cross Zone Transfer dropdown inside `ManageProgressModal` with a collapsible Satellite Church → Cross Zone hierarchy powered dynamically by `SatelliteChurchWithZones[]`, featuring live search across church and Cross Zone names (auto-expanding matches), clear Current Assignment vs. Selected Destination indicators, disabled current-zone selection to prevent accidental self-transfers, and responsive scrollable layout.
- **Reason**: Keep Cross Zone transfers fast and intuitive as GGM adds more Satellite Churches and Cross Zones.

## 2026-12-16 — Level Pastor & Level Head Satellite Church Report Scope
- **Feature**: Satellite Church Reporting Visibility for `level_pastor` and `level_head`
- **Affected Modules**: Auth & Scope (`src/types/auth.ts`, `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/preview.ts`, `preview-actions.ts`), Reports (`src/lib/supabase/reports.ts`, `src/lib/supabase/gatherings.ts`, `src/lib/supabase/attendance.ts`, `src/app/(dashboard)/attendance/actions.ts`, `src/app/(dashboard)/reports/*/page.tsx`, `ReportsWorkspace`), SQL Migration (`040_level_pastor_satellite_church_report_scope.sql`), Documentation
- **Summary**: Expanded `getReportScope()`, all Reports backend queries (Cross Zones, Church Levels, Attendance, Finished Attendance, Level Attendees, Special Events Directory, Monthly Summaries), and database RLS (`can_read_report_scope`, `cross_zone_monthly_summaries` SELECT policy) so `level_pastor` and `level_head` view all ministry reports and statistics within their assigned GGM Satellite Church (`assigned_church_id` / `assigned_cross_zone`), while keeping their Church Level management permissions unchanged.
- **Reason**: Level Pastors and Level Heads need holistic visibility into all levels, Cross Zones, and attendance across their Satellite Church without granting cross-church access or expanding management/write authority.

## 2026-12-16 — Admin View-as-User Mode (Role Preview)
- **Feature**: Admin-Only Role Preview Mode & Read-Only Safety Guard
- **Affected Modules**: Auth & Session (`src/lib/auth/preview.ts`, `src/lib/auth/session.ts`), Settings (`RolePreviewPanel`, `SettingsWorkspace`, `preview-actions.ts`), Layout (`DashboardShell`, `RolePreviewBanner`, `(dashboard)/layout.tsx`), Documentation
- **Summary**: Added an Admin-only **View as User (Role Preview Mode)** panel allowing Admins to preview any system role (with clearly labeled Demo Scopes) or any existing approved user's actual assigned scope via an HTTP-only cookie projection in `requireApprovedProfile()`, accompanied by a persistent top Preview Banner with `[ Exit Preview ]` and read-only mutation protection. Also trimmed Attendance Coaching to conclude cleanly at **Mark Them Present**.
- **Reason**: Let Admins inspect role-based navigation, visibility scopes, and UI permissions safely without logging out, creating test accounts, or risking production data changes.

## 2026-12-16 — Workflow Training Refactor
- **Feature**: End-to-End Demo Workflow Tutorials (Action Steps, Monthly Summary, Manage Progress, Promote Level & Assign Role)
- **Affected Modules**: Tutorials (`tutorial-registry.ts`, `tutorial-provider.tsx`), Cross Zones (`ActionStepsTab`, `MonthlySummaryTab`, `MonthlySummaryPanel`, `ManageProgressModal`), Church Levels (`GatheringsWorkspace`, `ChurchLevelPromoteModal`)
- **Summary**: Converted Cross Zones and Church Levels tutorials from single-button discovery into full multi-step workflow simulations (selecting demo person, saving stages, opening/submitting demo Monthly Summary, promoting levels/roles), and ensured temporary tutorial records are destroyed on tour completion/exit.
- **Reason**: Teach complete real ministry workflows safely on demo data without touching production records.

## 2026-12-16 — Tutorial System Refinement & QA Mode
- **Feature**: Single-Concept Workflow Tutorials, Modal Conflict Fix & Automated Tutorial QA Mode
- **Affected Modules**: Tutorials (`tutorial-registry.ts`, `tutorial-provider.tsx`, `tutorial-qa-modal.tsx`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Simplified every tutorial step to one concise task/concept (removing stacked documentation boxes), fixed spotlight backdrop z-index (`z-40`) and open-dialog/dropdown detection so modals and select menus are never dimmed or overlapped, and added automated **Tutorial QA Mode** (`Run QA`) generating a pass/warn/fail validation report across all tours.
- **Reason**: Make tutorials genuinely task-focused and verifiable against overlapping UI, blocked actions, and mobile layout regressions.

## 2026-12-16 — Branching Tutorial System
- **Feature**: Unified Onboarding + Branching Module Training
- **Affected Modules**: Tutorials (`tutorial-registry.ts`, `tutorial-provider.tsx`), Documentation (`MODULE_REFERENCE.md`, `CHANGELOG.md`)
- **Summary**: Combined the Main Tour (`onboarding`) and deep Module Training (`cross_zones`, `church_levels`, `attendance`, `reports`) into a branching learning system with `[ Learn This Module ]` / `[ Continue Tour ]` choices, jumpable Module Lesson pills, seamless return-to-Main-Tour flow, and separate System Tour vs. Module Training progress tracking.
- **Reason**: Let users get a quick system overview while offering optional hands-on module training at the exact moment they want to dive deeper.

## 2026-12-16 — Promotion System Rearchitecture
- **Feature**: Separated Promotion Models (Journey, Personal Level, Leadership, Special Role) & Optional Account Creation
- **Affected Modules**: Cross Zones (`ManageProgressModal`, `PeopleTable`), Church Levels (`ChurchLevelPromoteModal`, `GatheringsWorkspace`), People Schema (`039_promotion_roles_and_special_roles.sql`), Documentation
- **Summary**: Decoupled promotion from automatic account creation. Replaced Cross Zones' "Promote & Create Account" with **Manage Progress** (Journey Progress, Personal Level Progress, Cross Zone Transfer — no accounts). Added a 3-tab **Promote** modal (`Level`, `Role`, `Special Role`) in Church Levels where account creation is an explicit optional `"Create Account?"` step on leadership roles, and Special Roles (*Worship Team*, *Music Team*, etc.) require no account.
- **Reason**: Separate spiritual growth, life-stage progression, ministry responsibility, and system login access into clear, independent workflows.

## 2026-12-16 — Living Documentation Package & Maintenance System
- **Feature**: Project Documentation Package & Maintenance System
- **Affected Modules**: Documentation (`docs/ROLES_AND_PERMISSIONS.md`, `docs/MODULE_REFERENCE.md`, `docs/CHANGELOG.md`, `AI_CONTEXT.md`, `ANTIGRAVITY_INSTRUCTIONS.md`)
- **Summary**: Created the single-source-of-truth documentation suite covering all 8 roles, module workflows, business rules, AI context, Antigravity operating rules, and the Documentation-First maintenance workflow.
- **Reason**: Prevent documentation drift and allow developers and future AI sessions to understand GGM CMS architecture, permissions, and ministry rules without scanning the entire codebase.

## 2026-12-16 — Light Mode Visual Refinement
- **Feature**: Premium Light Theme & Map Contrast Upgrade
- **Affected Modules**: Global Theme (`globals.css`), UI (`Card`), Sidebar, Dashboard Map (`PhilippinesMinistryMap`, `ChurchAreaMapLibreMap`, `DashboardMapWorkspace`)
- **Summary**: Upgraded light mode tokens (`#F4F7FB` canvas, `#FFFFFF` elevated cards, `#F8FAFC` sidebar, `#2563EB` GGM Blue accent), added layered card shadows/hover elevation, and increased road/river/landmass contrast on light-mode maps.
- **Reason**: Give Light Mode the same visual depth, contrast, and hierarchy as Dark Mode.

## 2026-12-16 — Dashboard Cleanup & Map Focus Mode
- **Feature**: Map Selection UX, Focus Mode & Shortcut Removal
- **Affected Modules**: Dashboard (`DashboardCommandCenter`, `DashboardMapWorkspace`, `ChurchAreaMapLibreMap`), Navigation (`Sidebar`)
- **Summary**: Removed the global map-dimming overlay on Zone Drawer open so users can pan, zoom, and switch zones while inspecting details; highlighted the selected Cross Zone and its Church connection line; dimmed non-essential UI (`opacity: 0.4`) during active selection; removed redundant top dashboard shortcut buttons.
- **Reason**: Keep the ministry map and selected Cross Zone as the primary visual focus when inspecting zone details.

## 2026-12-14 — Interactive Training & Tutorial Sandbox Mode
- **Feature**: Tutorial Depth Rework, Viewport-Safe Positioning & Sandbox Mode
- **Affected Modules**: Tutorials (`TutorialProvider`, `TutorialRegistry`, `TutorialSandbox`), Cross Zones, Attendance, QR Attendance, Church Levels
- **Summary**: Upgraded tutorials into ministry training modules (What/Why/When/Example/Best Practice/Common Mistake) with action-gated progression, smart 4-side viewport clamping, mobile bottom sheets, certification badges, and an isolated in-memory Sandbox Mode (`"Tutorial Mode - Changes are not saved to production."`).
- **Reason**: Enable leaders and workers to learn real ministry workflows hands-on without affecting production church data.

## 2026-12-14 — Attendance, People/Accounts & Dashboard Map Architecture
- **Feature**: People-Focused Attendance Reports, Special Event Permissions, People/Accounts Separation & Two-Level Ministry Map
- **Affected Modules**: Attendance, Attendance Reports, Cross Zones, Ministers & Workers, Accounts & Roles, Dashboard
- **Summary**: Added drill-down Attendance Reports (`Count → Event → Breakdown → Names`), scoped Special Event ownership (`Church-wide`, `Church`, `Cross Zone`, `Church Level`), separated People records from System Accounts (promotion workflow + Members With Accounts Audit), and implemented the Philippines SVG → MapLibre Church Area drill-down map with Admin pin editing.
- **Reason**: Align GGM CMS directly with Galilean Gospel Mission leadership structure, ministry boundaries, and reporting needs.
