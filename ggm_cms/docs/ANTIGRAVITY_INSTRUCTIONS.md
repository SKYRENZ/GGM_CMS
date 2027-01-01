# ANTIGRAVITY_INSTRUCTIONS.md — Agent Operating Guide for GGM CMS

> Mandatory instructions for Antigravity and any AI coding assistant working inside **GGM CMS**.

---

## 1. Onboarding Order for Every New Session

1. **Read [`AI_CONTEXT.md`](./AI_CONTEXT.md) first** to ground yourself in the project constitution and non-negotiable business rules.
2. **Consult [`docs/ROLES_AND_PERMISSIONS.md`](./docs/ROLES_AND_PERMISSIONS.md)** before touching any auth, role, visibility, or server action guard.
3. **Consult [`docs/MODULE_REFERENCE.md`](./docs/MODULE_REFERENCE.md)** before modifying module workflows, filters, drawers, or reporting drill-downs.
4. Inspect only the specific target files needed for the task—do not guess symbol names or permission rules from memory.

---

## 2. Core Guardrails (Preventing Architectural Regressions)

- **Prioritize Business Rules Over Code Assumptions**:
  - Never assume a `Member` needs a login account. Member creation must **only** create a `people` row.
  - Never auto-enroll someone into a **Church Level** (`gatherings`) based on their `level` (`Youth`, `Kids`, etc.). `Personal Level ≠ Church Level Membership`.
  - Never expose `Edit Pins`, `Users / Accounts & Roles`, `Secretary` role assignment, or `Reopen Closed Event` to unauthorized roles.
  - Restrict Calendar event CRUD, program management, and legend customization to `admin` and `secretary` only; all other authenticated roles are View & Print only.
  - In Utilities, never mutate `inventory_items.available_quantity` outside atomic RPCs (`borrow_inventory_item`, `return_inventory_item`), and always validate vehicle availability and `Approved` slot overlaps before approving or creating reservations.
- **Preserve Ministry Workflows**:
  - Keep **Cross Zones** as the primary discipleship hub (`Database` → `Action Steps` → `Monthly Summary`).
  - Keep **Reports** people-focused (`Metric → Event → Breakdown → Names`).
  - Keep **Dashboard Map** strictly geographic-first (`Philippines SVG → Church Area MapLibre → Cross Zone Drawer`) with **Map Focus Mode** (never dim/blur the map or selected zone when the drawer opens).
  - Keep **Tutorial Sandbox Mode** isolated from production server actions and IndexedDB production caches.
- **Design for Scalability**:
  - Never hardcode satellite churches or Cross Zones when reading from `satellite_churches` / `cross_zones`.
  - Use `owner_type`, `owner_id`, `event_scope`, and `event_owner` consistently on Special Events.

---

## 3. Development, UX & Performance Principles

- **Permissions**: Enforce checks **both** in UI (`src/lib/auth/permissions.ts`) and in Server Actions / Supabase queries.
- **React 19 & Next.js 16 Compliance**:
  - Follow strict `react-hooks/rules-of-hooks` and `react-hooks/set-state-in-effect` rules (never call `setState` synchronously in `useEffect`; never call hooks after an early `return`).
  - Keep `use client` boundaries clean and lazy-load heavy modals/charts/maps via `next/dynamic`.
- **Performance**:
  - Preserve local/IndexedDB caching, optimistic updates, background sync, and debounced search fallbacks.
  - Batch independent reads with `Promise.all` rather than sequential awaits.
- **UX & Theme Parity**:
  - Verify both **Dark Mode** and **Light Mode** (`#F4F7FB` canvas, `#FFFFFF` elevated cards, `#F8FAFC` sidebar, `#2563EB` GGM Blue accents).
  - Ensure mobile responsiveness (bottom sheets, touch targets, viewport clamping) and desktop polish.

---

## 4. Feature Implementation Checklist

Before writing code:
- [ ] Confirmed which roles may view, create, edit, and delete in this feature (`docs/ROLES_AND_PERMISSIONS.md`).
- [ ] Confirmed scope restrictions (`Church-wide`, `Church`, `Cross Zone`, `Church Level`).
- [ ] Confirmed no automatic account creation for `Member` records.
- [ ] Confirmed no automatic Church Level enrollment from `personal_level` / `level`.
- [ ] Confirmed whether Tutorial Sandbox Mode needs mock handling for the new workflow.

---

## 5. Regression-Prevention & Verification Checklist

Before concluding any task:
- [ ] Run `npx tsc --noEmit` inside `ggm_cms/` and confirm exit code `0`.
- [ ] Run `npm run lint -- <modified-files>` inside `ggm_cms/` and confirm `0` ESLint errors.
- [ ] Verify no server actions are invoked when `isSandboxMode` is `true` in tutorial-enabled workspaces.
- [ ] Verify light mode and dark mode styling (contrast, elevation, borders, focus rings) remain balanced.
- [ ] Complete the **Documentation Maintenance System** checklist below.

---

## 6. Documentation Maintenance System (Living Documentation)

### Documentation-First Rule
Before considering any major feature complete:
1. Update relevant Documentation (`docs/ROLES_AND_PERMISSIONS.md`, `docs/MODULE_REFERENCE.md`).
2. Update `AI_CONTEXT.md`.
3. Update `ANTIGRAVITY_INSTRUCTIONS.md` (if architectural/workflow rules changed).
4. Append an entry to `docs/CHANGELOG.md` (`Date`, `Feature`, `Affected Modules`, `Summary`, `Reason`).

**A feature is NOT considered complete if documentation is outdated.**

### When to Update
Update documentation immediately whenever any of the following occur:
- New Module or Dashboard Change
- New Role or New Permission
- New Workflow or Business Rule
- New Report, Attendance Type, or Notification Type
- New Cross Zone Process or Church Level Process
- Database Schema Changes or Major UI Changes

### File Update Mapping
- **Role / Permission Changes** → `docs/ROLES_AND_PERMISSIONS.md`
- **Module / Workflow / Glossary Changes** → `docs/MODULE_REFERENCE.md`
- **Business Rule Changes** → `AI_CONTEXT.md`
- **Architecture Changes** → `AI_CONTEXT.md` & `ANTIGRAVITY_INSTRUCTIONS.md`
- **All Significant Changes** → `docs/CHANGELOG.md`

### Consistency Validation
After every major change, verify that:
- Permissions in `docs/ROLES_AND_PERMISSIONS.md` match `src/lib/auth/permissions.ts`.
- Business rules and module descriptions remain accurate in `docs/MODULE_REFERENCE.md`.
- `AI_CONTEXT.md` reflects the current architecture.

