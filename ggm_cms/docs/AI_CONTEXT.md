# AI_CONTEXT.md — GGM CMS Project Constitution & System Overview

> **Permanent AI Context Document** for **GGM CMS** (Galilean Gospel Mission).
> Read this document first before making architectural, schema, UI, or permission changes.

---

## 1. Project Identity

- **Project**: GGM CMS
- **Organization**: Galilean Gospel Mission (GGM)
- **Purpose**: A mobile-first Church Management System focused on ministry operations, Cross Zone discipleship, Church Level care, event attendance (manual + QR), and people-focused reporting.
- **Tech Stack**: Next.js 16 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS v4, Supabase (Auth, Postgres, Realtime), TanStack Query, IndexedDB offline cache/sync queue, MapLibre GL JS (free OpenFreeMap vector tiles), `jsQR`.

---

## 2. Core Architecture

1. **People (`people` table)**:
   - The canonical record of every individual (*Members*, *Community*, *Persons of Peace*, *Leaders*, *Ministers*, *Pastors*).
   - Exists independently of system login accounts.
2. **Accounts & Roles (`profiles` table + Auth)**:
   - System Accounts exist **only** for active workers who need login access: `admin`, `pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, `usher`.
   - Accounts are granted via **Promotion** (`Admin` or `Pastor` promotes a Person → assigns a Role → creates Account).
3. **Permissions (`src/lib/auth/permissions.ts`)**:
   - Central, role- and scope-aware authorization helpers (`canModifyRecords`, `canPromotePersonToAccount`, `canManageSpecialEventScopeAndOwner`, `canManageGathering`, `getReportScope`, etc.).
4. **Cross Zones**:
   - The primary ministry & discipleship structure (*Bethel*, *Mt. Moriah*, *Ephraim*, *Zion*, *Bethany*, *Shiloh*, *Jordan*, *Emmaus*, *Jerusalem*, *Bagong Silang*).
   - Tracks People, Action Steps (with 30-day edit window), and Monthly Summaries.
5. **Church Levels (`/church-levels`, `/gatherings`)**:
   - Ministry-specific databases (`Adult & Young Adult`, `Singles`, `Youth`, `Bridging`, `Kids`) with Care & Follow-Ups and Ministry Notes.
6. **Attendance (`/attendance`)**:
   - Supports `Sunday Service`, `Church Level Gathering`, and scoped `Special Events` with manual search, batch check-in, QR scanner, offline draft/sync, and full event lifecycle (`Open`, `Closed`, `Archived`).
7. **Reports (`/reports`, `/reports/attendance`, `/reports/cross-zones`)**:
   - People-focused analytics allowing drill-down from `Count → Event / Category → Level Breakdown → Attendee Names`.

---

## 3. Critical Business Rules (Non-Negotiable)

1. **People and Accounts are separate entities**:
   - Creating a `Member` creates **only** a `people` record (`❌ NOT Create Account`).
   - Members do **not** automatically receive login access.
   - Promotion does **not** automatically create an account; **Spiritual Growth** (`Community → Person of Peace → Member`), **Life Stage Progression** (`Kids → Bridging → Youth → Singles → Adult & Young Adult`), **Ministry Responsibility** (`Leadership Role` / `Special Role`), and **System Access** (`Create Account?`) are independent concepts.
   - Cross Zones uses **Manage Progress** (Journey, Personal Level, Cross Zone Transfer — no accounts); Church Levels uses **Promote** (`Level`, `Role` with optional `"Create Account?"`, and `Special Role` with no account required).
   - Deleting an Account revokes login without deleting the Person; deleting a Person requires explicit confirmation and removes related records.
2. **Cross Zones are the primary ministry structure**:
   - Evangelism (`Community` → `Person of Peace` → `Member`), Action Steps, and Monthly Summaries are anchored to Cross Zones.
3. **Church Level Membership ≠ Personal Level**:
   - A person's `personal_level` / `level` attribute does **not** automatically create or imply Church Level membership.
   - Church Level membership is **manually managed** via **Add Person** or **Add From Cross Zone**.
4. **Ministers & Workers**:
   - Displays only People with System Accounts and/or assigned ministry roles—never general unpromoted Members.

---

## 4. Map Rules

- **Navigation Flow**: `Philippines` → `Click Church` → `Church Area Map` → `Click Cross Zone` → `Floating Drawer` → `Drill Down to People`.
- **Geography vs. Ministry Pins**:
  - **Churches** use real Philippine geography (Level 1 Philippines SVG + Level 2 MapLibre area map centered on church coordinates).
  - **Cross Zones** are ministry territories placed via manually saved `map_lat` / `map_lng` pins (with radial auto-layout fallback when unpinned).
- **Focus & Themes**:
  - Completely free mapping (no Google Maps, Mapbox, or paid API keys).
  - View Mode uses a clean, minimal road map; Admin `Edit Pins` mode enables street/landmark context and location search.
  - Opening the Zone Drawer triggers **Map Focus Mode**: the map, selected Cross Zone, connection line, and drawer stay 100% visible (no map dimming/blur), while non-essential dashboard UI (sidebar, top header, non-map cards) dims to `opacity: 0.4`.

---

## 5. Attendance & Special Event Rules

- **`Sunday Service` & `Church Level Gathering`**: Created only by `Admin` and `Pastor`.
- **`Special Events`** (`event_scope`, `owner_type`, `owner_id`, `event_owner`):
  - `Admin` & `Pastor`: All scopes (`Church-wide`, `Church`, `Cross Zone`, `Church Level`).
  - `Level Pastor` & `Level Head`: `Church Level` only, restricted to their assigned ministry/level.
  - `Cross Zone Leader`: `Cross Zone` only, restricted to their assigned Cross Zone.
  - `Leader` & `Usher`: Cannot create Special Events; can mark attendance (manual & QR).
- **Closed Events**: Reopening or deleting closed events is restricted to `Admin` and `Pastor`.

---

- **Calendar Events (`calendar_events` & `calendar_programs`)**:
  - Monthly range queries (`getCalendarEventsForRange`) using `start_at` / `end_at` indexes.
  - Calendar CRUD, Calendar Programs management, and Calendar Legend customization are restricted to **`admin` and `secretary` only** in both Server Actions (`canCreateCalendarEvent`, `canManageCalendarEvent`, `canManageCalendarPrograms`, `canCustomizeCalendarColors`) and Supabase RLS (`public.can_manage_calendar_event`); all other authenticated roles (`pastor`, `level_pastor`, `level_head`, `cross_zone_leader`, `leader`, `usher`) are **View & Print only**. Only `admin` may assign or remove the `secretary` role, and `secretary` does not inherit Admin permissions.
- **Utilities (`inventory_items`, `inventory_borrowings`, `inventory_returns`, `utility_vehicles`, `vehicle_reservations`)**:
  - Inventory stock deductions/returns must go through atomic Postgres RPCs (`borrow_inventory_item`, `return_inventory_item`) so `available_quantity` never goes negative.
  - Vehicle reservations enforce `end_time > start_time` and block overlapping `Approved` reservations for the same vehicle via both Server Actions and `trg_check_vehicle_reservation_overlap`.
- **Database Query Optimization & Benchmarks**:
  - Query utilities avoid `SELECT *`, parallelize independent Supabase/scope queries with `Promise.all`, aggregate report/zone counts in PostgreSQL via `SECURITY INVOKER` RPCs (`get_cross_zone_counts`, `get_attendance_report_aggregates`), and use `"use cache"` where safe for non-user-specific aggregates (`getDashboardMinistryMapData`).
  - Heavy export-only libraries (`jspdf`, `qrcode`, `xlsx`) are imported dynamically inside export handlers rather than at module top-level.
  - Heavy interactive components (`ChurchAreaMapLibreMap`, `CalendarPrintStudio`, `QrScannerPanel`, `TutorialQaModal`, `ReportsCharts`, `DynamicReportSections`) are lazy-loaded via `next/dynamic(..., { ssr: false })` so initial page summaries render without blocking on chart/scanner/PDF code.
  - Grid/list hot paths (`CalendarMonthCell` via `React.memo`, local search filtering via `React.useDeferredValue`) avoid unnecessary full-workspace rerenders on modal state changes or fast typing.
  - `PerformanceMonitor` tracks `Optimization Benchmarks` (`Capture Run` / `Compare Runs`) persisted in `localStorage` without exposing SQL parameters, tokens, or PII, and integrates with the read-only Playwright CLI runner (`npm run perf:benchmark`, `scripts/perf-benchmark-runner.mjs`) via `readLatestBenchmarkRunAction()` and `importRunnerReport()`.

## 6. Notification Rules

- Support **PWA Push Notifications** and the in-app **Notification Center**.
- Notifications must be **role-based** (no leaking admin-only or cross-ministry alerts to scoped leaders/ushers) and **action-oriented** (deep-linking to actionable tasks such as Monthly Summaries, follow-ups, or pending approvals).

---

## 7. Performance Principles

- **Prefer**:
  - Query caching (TanStack Query + IndexedDB cache keys in `src/lib/offline/idb.ts`).
  - Lazy loading (`next/dynamic`) for heavy modals, charts, maps, and recent activity.
  - Optimistic UI updates with background sync (`useSyncStatus().runWithBackgroundSync`).
  - Local/in-memory attendance search before falling back to debounced Supabase search.
- **Avoid**:
  - Sequential fetching when parallel `Promise.all` is possible.
  - Unnecessary Supabase round-trips on every keystroke or tab switch.
  - Over-fetching full tables when paginated/filtered queries or counts suffice.

---

## 8. UI & UX Principles

- **Mobile-first**: Every primary workflow (Cross Zones, Action Steps, Attendance, QR Scanner, Tutorials) must work smoothly on mobile viewports (bottom sheets, responsive tables/cards).
- **Ministry-focused & Minimal clutter**: Keep primary screens scannable; put deep details in drawers/modals (`Count → Event → Breakdown → Names`).
- **Context-sensitive actions**: Show only actions permitted by the user's role and current context.
- **Dark Mode & Light Mode Parity**: Light mode uses layered `#F4F7FB` canvas, `#FFFFFF` elevated cards, `#F8FAFC` sidebar, and GGM Blue (`#2563EB`) accents—never flat white-on-white.

---

## 9. AI Implementation Rules

Before implementing any feature or fix:
1. **Respect business rules** (especially People ≠ Accounts and Personal Level ≠ Church Level Membership).
2. **Preserve Cross Zone ownership** and role/scope boundaries (`src/lib/auth/permissions.ts`).
3. **Do not auto-enroll Church Levels** from Personal Level or Cross Zone creation.
4. **Keep People and Accounts separate** in forms, queries, migrations, and deletion flows.
5. **Prefer scalable architecture** (no hardcoded church/zone/event lists when dynamic DB tables exist).
6. **Support future growth** (new satellite churches, new Cross Zones, new Special Event types, Report Builder).
7. **Keep Tutorial Sandbox Mode safe**: interactive tutorials must never mutate production data.
8. **Maintain living documentation**: update `docs/ROLES_AND_PERMISSIONS.md`, `docs/MODULE_REFERENCE.md`, `AI_CONTEXT.md`, `ANTIGRAVITY_INSTRUCTIONS.md`, and `docs/CHANGELOG.md` whenever roles, permissions, modules, schemas, or business rules change (a feature is not complete while documentation is outdated).
