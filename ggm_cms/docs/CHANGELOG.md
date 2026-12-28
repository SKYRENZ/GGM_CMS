# GGM CMS — Changelog

> Living change log recording significant features, architectural updates, permission changes, and UI refinements across **GGM CMS**.
> Every entry records **Date**, **Feature**, **Affected Modules**, **Summary**, and **Reason**.

---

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
