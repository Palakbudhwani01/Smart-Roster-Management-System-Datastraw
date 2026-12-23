# RosterFlow — Smart Workforce & Operations Management

> **Live Demo:** https://rosterflow-datastraw.vercel.app
> **Datastraw Technologies — Full Stack AI Developer Internship Assessment**
> Production-oriented, constraint-based workforce rostering, AI Operations Copilot, and SLA coverage management system built with React, Vite, Tailwind CSS, Recharts, and Supabase PostgreSQL.

---

## 1. Project Overview

**RosterFlow** is a browser-based operations scheduling platform built to manage **30+ specialists** across **multiple client brands, heterogeneous operational processes, and pods**. Unlike static scheduling templates, RosterFlow runs a **deterministic, constraint-based scheduling engine** that separates brand operating calendars from individual employee availability, detects genuine coverage gaps, supports incremental change management without rebuilding the entire roster, and provides five synchronized organizational views.

---

## 2. Problem Statement

D2C operations agencies juggle complex, overlapping commitments:
- **~80% of brands** rely on **one dedicated specialist** handling multiple processes (e.g., Customer Support + Abandoned Cart Conversion).
- **~20% of brands** rely on **2–3+ specialists** sharing high-volume queues.
- Different processes *under the same brand* follow **different calendars** (e.g., CS operates 365 days/year while ACC runs Monday–Saturday and Retention runs Monday–Friday).
- Employees have staggered or rotating weekly offs, planned leaves, comp-offs, and daily capacity caps.
- When a single-resource employee takes leave, operations leads need immediate visibility into the SLA gap, ranked eligible backup candidates, and live revalidation—not silent spreadsheet errors.

---

## 3. Core Features

| Module | Capabilities |
|---|---|
| **Dashboard** | Real-time KPIs (32 staff, 15 brands, 4 pods, 33 processes, working/leave today, pending leaves, conflicts, gap brands), Recharts distributions, critical alerts, upcoming leaves, audit trail. |
| **Employees** | Full CRUD, search, pod/brand/process filters, skills, daily brand/process capacity, rotating & fixed weekly offs, hard vs soft off toggle, M:N assignment manager, deactivate/reactivate/delete. |
| **Brands** | Full CRUD, staffing model tagging (`single_resource` vs `multi_resource` — **80%/20%** seeded split), operating calendar, pod ownership, live gap indicator. |
| **Processes** | Brand-specific rules for `CS`, `ACC`, `NDR`, `RET`, `OTH` — independent working days, Sunday policy, holiday policy, min staffing, priority, incompatible overlap rules. |
| **Pods & Teams** | Create/edit pods, manage Pod Leads, move employees between pods, pod-wise brand & team overview. |
| **Availability & Leaves** | Fixed & rotating weekly offs, planned leaves, comp-offs, scoped public holidays, **incremental leave-approval impact modal** with ranked backup assignment. |
| **Monthly Roster** | Deterministic monthly generation (company or pod scope), scheduling rules preview, click-any-cell edit & revalidate, **5 synchronized views** (Company, Pod, Brand, Process, Employee). |
| **Conflict Management** | Detects all 8 conflict types across Critical, Warning, and Informational severities; ranked backup assignment; **AI Conflict Auto-Resolver** with preview-before-apply gate; **true revalidation** (conflicts cannot be arbitrarily dismissed). |
| **AI Copilot** | Grounded natural-language operations assistant (with optional server-side Gemini Edge Function `ai-copilot`), **Pending Leave Risk Forecast**, **Single-Point Failure Brands**, and one-click **Shift Handover Digest**. |
| **Reports & Analytics** | Workload distribution bar chart, status mix pie chart, process SLA % chart, brand-wise SLA coverage table, one-click **CSV exports** (detailed & summary). |
| **Settings** | Persistent **Light / Dark Mode** theme toggle (synced with topbar & login header), live data footprint snapshot, and scheduling engine constraint priority reference. |

---

## 4. Technology Stack

- **Frontend:** React 19, Vite, JavaScript (ES Modules), React Router DOM
- **Styling:** Tailwind CSS v3.4 (clean enterprise light theme, indigo accent)
- **Icons & Charts:** Lucide React, Recharts
- **Database & Auth:** Supabase PostgreSQL (15+ relational tables + RLS), Supabase Auth
- **Server-Side Function:** Supabase Edge Function (`supabase/functions/validate-roster/index.ts`)
- **Notifications:** Custom Toast Notification Context
- **Deployment Target:** Vercel (`vercel.json` SPA rewrites included; **not yet deployed** per instructions)

---

## 5. System Architecture

```mermaid
flowchart TB
    UI["React + Vite SPA (RosterFlow UI)"]
    Router["Protected Routes + AuthContext"]
    State["DataContext (Repository Adapter)"]
    Engine["Scheduling & Validation Engine\n(src/engine/scheduler.js)"]
    Local["Local Demo Fallback\n(localStorage — explicitly labeled)"]
    SBAuth["Supabase Auth"]
    SBDB["Supabase PostgreSQL\n(15+ Relational Tables + RLS)"]
    Edge["Supabase Edge Function\n(validate-roster)"]

    UI --> Router
    Router --> SBAuth
    Router --> State
    State --> Engine
    State -->|"VITE_SUPABASE_* set"| SBDB
    State -->|"Unconfigured fallback"| Local
    UI -.->|"Server-side validation"| Edge
    Edge --> SBDB
```

---

## 6. Database Schema (`supabase/schema.sql`)

Fully normalized relational PostgreSQL schema with primary keys, foreign keys, check constraints, unique constraints, indexes, `updated_at` triggers, and Row Level Security (RLS):

1. `profiles` — extends `auth.users` with role (`admin`, `ops_manager`, `pod_lead`, `viewer`)
2. `pods` — operational pods with circular FK to `lead_employee_id`
3. `employees` — unique code, pod, skills[], capacity limits, status
4. `brands` — staffing model (`single_resource` / `multi_resource`), operating calendar
5. `processes` — brand-specific operational workflows (`CS`, `ACC`, `NDR`, `RET`, `OTH`), min staffing, priority, incompatibilities
6. `operating_rules` — per brand/process working days, Sunday rule, holiday rule
7. `coverage_requirements` — min & preferred staffing (optional day-of-week overrides)
8. `employee_assignments` — M:N junction linking employees ↔ brands ↔ processes with role (`primary`/`secondary`/`backup`)
9. `employee_availability` — fixed/rotating weekly off patterns, hard vs soft flag, unavailable dates
10. `leave_requests` — planned leaves & comp-offs with approval workflow
11. `public_holidays` — configurable holidays scoped to all or specific brands/process codes
12. `rosters` — generated monthly roster headers with `summary_stats` snapshot
13. `roster_entries` — daily status per employee (`WORKING`, `WEEKLY OFF`, `LEAVE`, `COMP-OFF`, `PUBLIC HOLIDAY`, `NOT REQUIRED`)
14. `roster_entry_assignments` — normalized daily brand/process shift allocations per employee
15. `scheduling_conflicts` — typed, severity-ranked conflicts with explanations & suggested backup IDs
16. `activity_logs` — immutable audit trail for dashboard & change management

---

## 7. Scheduling Algorithm Explanation

Implemented purely in `src/engine/scheduler.js` (zero React dependencies):

1. **Demand Discovery:** For every date in the selected month, evaluate `isProcessRequiredOnDate(process, brand, date, operatingRules, publicHolidays)` to identify all mandatory `(brand, process, date)` demands.
2. **Demand Prioritization:** Sort demands by `process.priority` ascending (e.g., CS before RET), then single-resource brands before multi-resource brands so dedicated accounts are never starved.
3. **Multi-Pass Candidate Allocation:**
   - **Pass 1 (Strict):** Exclude employees on approved leave/comp-off, unavailable dates, incompatible overlaps, weekly off, and above daily capacity. Rank candidates by: same-brand consolidation → assignment role (`primary > secondary > backup`) → fewest monthly working days → fewest consecutive shifts.
   - **Pass 2 (Capacity Stretch):** If still below `min_staffing`, allow mapped employees to stretch above preferred capacity (still respecting leaves & weekly offs).
   - **Pass 3 (Soft Weekly-Off Override):** If STILL below `min_staffing`, allow overriding a **soft** weekly off preference (never approved leaves or hard weekly offs) to preserve mandatory SLA coverage, and **flag a Warning conflict**.
4. **Honest Status Resolution:** If an employee has no required process on a date, mark them `LEAVE`/`COMP-OFF` if approved off, `PUBLIC HOLIDAY` if holiday applies to their brands, `WEEKLY OFF` if their off day, else `NOT REQUIRED`.
5. **Post-Generation Validation:** Execute `validateRoster()` across the full month to detect all 8 conflict types and compute true coverage metrics.

---

## 8. Mandatory Constraints vs Soft Preferences

| Priority | Rule | Type | Behaviour on Violation |
|---|---|---|---|
| 1 | Mandatory brand/process coverage | **Hard** | Flags `no_employee_available` / `insufficient_staffing` (Critical) |
| 2 | Employee availability & active status | **Hard** | Inactive/unavailable staff excluded; flags Critical if forced |
| 3 | Approved leave & comp-off | **Hard** | Never auto-assigned; flags `assigned_on_leave` (Critical) if manually overridden |
| 4 | Minimum staffing requirement | **Hard** | Flags gap with ranked backup suggestions |
| 5 | Weekly-off preferences | **Soft*** | Overridden only in Pass 3 if required for SLA; emits Warning conflict (*unless marked Hard per employee*) |
| 6 | Fair workload & streak balance | **Soft** | Tie-breaker during candidate sorting |

---

## 9. Handling Single-Resource Brands

**12 of 15 seeded brands (80%)** use `staffing_model = 'single_resource'` (e.g., VelvetGlow Skincare, Lumina Botanics, Drift Denim).
- The single specialist is mapped as `primary` across all assigned processes for that brand.
- The scheduler prioritizes single-resource demands ahead of multi-resource pools.
- When no backup exists and the employee has a soft weekly off on a 365-day CS day, Pass 3 protects SLA coverage and emits a transparent **Warning** recommending a comp-off or cross-trained backup.

---

## 10. Handling Multiple-Resource Brands

**3 of 15 seeded brands (20%)** use `staffing_model = 'multi_resource'`:
- **Solstice Haircare** (3 staff: Diya, Ishaan, Nisha; CS min 2 daily)
- **UrbanThread Apparel** (3 staff: Priya, Karthik, Sneha; CS min 2 daily)
- **PulseFit Nutrition** (2 staff: Neha, Varun; CS min 1, ACC/NDR min 1)
- Rotating/staggered weekly offs ensure continuous 7-day coverage without hitting consecutive-day fatigue.
- When one teammate takes leave, `revalidateIncrementalChange()` checks whether the remaining teammates still satisfy `min_staffing`—if so, zero critical gap is raised; if not, only the short shift is flagged.

---

## 11. What Happens When the Only Assigned Employee Becomes Unavailable?

Live demo built directly into the seeded dataset (**Aarav Mehta — `DS-105`**, sole primary on **VelvetGlow Skincare — `BRD-01`**, pending leave **`LVR-001`** on **Monday, 28 Dec 2026**):

1. Open **Availability & Leaves**.
2. Click **Approve** on Aarav Mehta's highlighted pending Monday leave request.
3. RosterFlow updates Aarav's status to `LEAVE` on 28 Dec **without rebuilding the full roster**.
4. Incremental validation detects that VelvetGlow Skincare requires **CS** and **ACC** on Monday and now has **0/1** staff assigned.
5. The **Change Impact Modal** pops up immediately, flagging **2 Critical Coverage Gaps**.
6. `suggestBackupEmployees()` ranks eligible backups (e.g., Raghav Bansal, Meera Nair, Kavya Sharma) by pod match, skill match, capacity, and current day load.
7. Clicking **Assign** schedules the backup ONLY for that date, updates `roster_entries` + `roster_entry_assignments`, revalidates the date, and clears the conflict once verified.

---

## 12. Conflict Detection & Resolution

RosterFlow automatically checks 8 conflict types:
1. `no_employee_available` *(Critical)*
2. `insufficient_staffing` *(Critical)*
3. `assigned_on_leave` *(Critical)*
4. `assigned_on_weekly_off` *(Warning / Critical if hard)*
5. `incompatible_overlap` *(Critical)*
6. `capacity_exceeded` *(Warning)*
7. `multi_brand_cascade_gap` *(Critical)*
8. `mandatory_constraint_violated` *(Critical)*

**Integrity Rule:** Conflicts cannot be manually dismissed with a checkbox. Clicking **Recheck / Re-Run Constraint Validation** always re-evaluates actual database state.

---

## 13. Automated vs Manual Operations

- **Automated:** Demand identification from brand/process rules, monthly roster generation, fairness balancing, rotating weekly-off calculation, leave/comp-off exclusion, conflict detection, incremental revalidation after edits/approvals, backup candidate scoring, coverage % computation.
- **Human-Controlled:** Leave/comp-off approval/rejection, brand/process SLA configuration, assigning or confirming backup employees, manual shift overrides with reasons, publishing rosters, deciding whether to override a soft weekly off or waive an SLA.

---

## 14. Scalability Considerations (2× Team & Brands)

If Datastraw doubles to **60+ employees and 30+ brands**:
- **Database:** Schema already indexes `(roster_id, entry_date)`, `(brand_id, process_id, entry_date)`, and `(employee_id, entry_date)`. At scale, partition `roster_entries` by `year/month` and replace full-month client loads with RPC-paginated/scoped Supabase queries (`?roster_id=...`).
- **Compute:** Move `generateMonthlyRoster()` into a Supabase Edge Function (or dedicated worker queue) with transactional bulk upserts.
- **Algorithm:** Current complexity is $O(D \times P \times E)$ per month (~31 × 33 × 32 ≈ 32k lightweight checks, <15ms in JS). At 2×–5× scale, pre-index `employee_assignments` by `process_id` and `leave_requests` by date range using `Map` lookups to keep runtime sub-100ms.
- **Multi-Tenant / RBAC:** Tighten RLS write policies by checking `profiles.role` (`admin` / `ops_manager` vs `pod_lead` scoped to their pod).

---

## 15. Future Improvements (With One Additional Week)

- Shift-time granularity (Morning / Evening / Night windows) with handover buffers.
- Automated email/Slack alerts via Supabase webhooks when a Critical coverage gap occurs.
- Server-side `pg_cron` reminder digests for pending leave requests 48 hours before shift start.
- Constraint solver optimization pass (simulated annealing or OR-Tools WASM) for global fairness minimization.
- Automated Vitest unit/integration suite covering every edge case of `scheduler.js` and Playwright E2E flows.
- Undo/redo version history for manual roster edits and publish/lock workflow with digital sign-off.

---

## 16. Design Decisions & Assessment Questions

### 1. How did you model employees, brands, processes, pods, and their relationships?
I used a **normalized 16-table relational PostgreSQL schema** (`supabase/schema.sql`) rather than nested JSON documents so constraints stay queryable, indexable, and consistent:
- **`pods`** group both `employees` and `brands`, with a nullable circular FK `lead_employee_id → employees.id` (strictly enforced 1-to-1 in app logic so promoting a new lead automatically demotes the previous lead).
- **`processes`** belong to a specific `brand_id` (`CS`, `ACC`, `NDR`, `RET`, `OTH`) so different processes *under the same brand* can follow completely independent calendars, Sunday rules, holiday rules, and `min_staffing` values.
- **`employee_assignments`** is an M:N junction table linking `employee_id ↔ brand_id ↔ process_id` with `assignment_role` (`primary` / `secondary` / `backup`) and `capacity_weight` — allowing one employee to serve multiple brands and multiple processes, or multiple employees to share one process.
- **`operating_rules`**, **`coverage_requirements`**, **`employee_availability`**, **`leave_requests`**, and **`public_holidays`** separate client operating calendars from individual employee availability.
- **`rosters`**, **`roster_entries`**, **`roster_entry_assignments`**, and **`scheduling_conflicts`** normalize every generated daily schedule and conflict cleanly with `UNIQUE` constraints (including `NULL`-safe partial unique indexes) and composite indexes.

*Trade-off:* Normalization adds more joins/upserts than a single JSON blob, but prevents silent corruption on employee/brand edits and makes server-side validation and SQL reporting straightforward.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?
Roster generation runs in a pure, deterministic JS module (`src/engine/scheduler.js`) with a strict 3-pass priority hierarchy:
1. **Demand discovery:** For every day in the month, `isProcessRequiredOnDate()` checks process active status, `operating_days`, explicit `sunday_rule` precedence, and scoped `public_holidays`.
2. **Hard-constraint filtering & 3-pass allocation:**
   - **Pass 1 (Strict):** Excludes employees on approved leave/comp-off, explicit `unavailable_dates`, incompatible overlaps, weekly off, and over daily brand/process capacity. Candidates are ranked by same-brand consolidation → role (`primary > secondary > backup`) → fewest working days so far → fewest consecutive shifts.
   - **Pass 2 (Capacity stretch):** Only if still under `min_staffing`, allows mapped employees to exceed preferred daily capacity (still never touching leave or weekly offs).
   - **Pass 3 (Soft weekly-off override):** Only if *still* under `min_staffing`, allows overriding a **soft** weekly-off preference (never approved leave or a hard weekly off) and explicitly logs a **Warning** conflict.
3. **Verification (`validateRoster`):** Re-scans the generated schedule across **all 8 conflict types**, counting only **unique, active, non-leave, non-unavailable `WORKING` employees** (so duplicate rows can never fake `min_staffing: 2` and orphaned assignments on `LEAVE` days are flagged Critical). Verified by `npm run test:scheduler` (`9/9` automated scenario tests).

*Trade-off:* A deterministic greedy multi-pass heuristic runs in `<15ms` and is 100% explainable and repeatable, though it does not guarantee a mathematically global optimum across the entire month like an ILP/OR-Tools solver would.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?
Every brand explicitly carries `staffing_model` (`single_resource` for **12/15 = 80%** of seeded brands, `multi_resource` for **3/15 = 20%**):
- **Single-resource brands** (e.g., *VelvetGlow Skincare*, *Lumina Botanics*, *Drift Denim*) are prioritized ahead of multi-resource pools during daily allocation so dedicated specialists aren't pulled away before their own brand is covered. On 365-day queues with no backup mapped, soft weekly-off overrides protect SLA and raise explicit Warning conflicts so managers know comp-offs or cross-training are needed.
- **Multi-resource brands** (e.g., *Solstice Haircare* with 3 staff, *UrbanThread Apparel* with 3 staff, *PulseFit Nutrition* with 2 staff) use staggered/rotating weekly offs and shared process queues. When one specialist takes leave, incremental revalidation checks whether remaining teammates satisfy `min_staffing` — staying green when covered and flagging `insufficient_staffing` when short.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?
Built directly into the seed data via **Aarav Mehta (`DS-105`)**, sole primary on **VelvetGlow Skincare (`BRD-01`)** with a pending Monday leave (`LVR-001`, 28 Dec 2026):
1. Approving the leave updates Aarav's entry on that date to `LEAVE` and clears his shift assignments **without rebuilding the full month** (`revalidateIncrementalChange()`).
2. Incremental validation detects that VelvetGlow requires both **CS** and **ACC** on Monday and now has **0/1** valid staff.
3. The **Change Impact Modal** immediately opens with **2 Critical `no_employee_available` conflicts**.
4. `suggestBackupEmployees()` ranks eligible backups across the team (excluding anyone on leave, unavailable, hard off, or incompatible) by mapping, brand familiarity, pod match, skill, capacity, and current day load.
5. Clicking **Assign** updates only the affected date, runs live revalidation, and clears the conflicts only once constraints genuinely pass.

### 5. How does your system handle conflicting requirements or insufficient staffing?
Constraints are strictly separated into **hard constraints** vs **soft preferences**:
- **Hard constraints** (approved leave, comp-off, inactive status, unavailable dates, brand/process closures, incompatible overlaps) are **never** silently broken.
- **Soft preferences** (weekly-off preference unless flagged hard, workload fairness) yield only when mandatory SLA coverage would otherwise fail — and always emit a visible **Warning** conflict explaining the override.
- **Insufficient staffing** is never hidden: the system assigns every valid employee available, flags `no_employee_available` or `insufficient_staffing` (Critical), suggests ranked backups, and computes **multi-brand cascade gaps** when one person's absence impacts 2+ brands. Conflicts **cannot be dismissed manually** — they stay open until revalidation proves they are resolved.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?
- **Automated:** Demand calculation from brand/process calendars, initial monthly roster generation, rotating weekly-off math, fairness tie-breaking, hard-constraint enforcement, conflict detection, incremental leave-impact simulation, ranked backup scoring, **AI Auto-Resolve plan simulation**, predictive pending-leave risk forecasts, and handover digest generation.
- **Human-controlled:** Approving/rejecting leaves and comp-offs, configuring brand SLAs and hard vs. soft weekly offs, confirming manual shift overrides with reasons, reviewing and **approving the preview** before applying AI Auto-Resolve fixes, and deciding how to handle unresolved gaps (cross-training vs. waiving SLA).
- *Why:* Operational scheduling has real human, payroll, and client-SLA consequences. AI and automation should remove tedious calculation and surface safe options, while managers stay accountable for policy exceptions and people decisions.

### 7. If the company doubled its team and brand count, what would you change about your solution?
At **60+ employees and 30+ brands** (~1,900+ entries/month, ~22k+ entries/year):
- **Database & queries:** Partition `roster_entries` and `roster_entry_assignments` by `year/month`, fetch only the active roster via scoped Supabase RPCs instead of loading all historical rosters on boot (we already added `.range()` pagination to bypass PostgREST's 1,000-row cap!).
- **Compute:** Move `generateMonthlyRoster()` and `buildAutoResolutionPlan()` into background Supabase Edge Functions / queued workers with transactional bulk upserts so multi-month regeneration never blocks the browser.
- **Algorithm indexing:** Pre-index `employee_assignments` by `process_id` and `leave_requests` by date map instead of scanning arrays per demand.
- **Access control:** Upgrade RLS policies from workspace-wide `authenticated` to **pod-scoped RBAC** using `profiles.role` (`admin` / `ops_manager` vs `pod_lead` scoped to their own pod).

### 8. If you had one additional week to work on this, what would you improve first?
1. **Time-of-day shift windows** (Morning / Evening / Night) with overlap/handover buffers and break rules.
2. **Route-level code splitting (`React.lazy`)** to shrink the initial `1.24 MB` JS bundle into lean per-page chunks.
3. **Playwright E2E tests** covering authenticated Supabase flows, plus expanded unit tests for `aiResolver.js` and rotating weekly-off edge cases.
4. **Proactive alerts** (Slack/email webhooks on Critical coverage gaps and `pg_cron` digests for pending leaves 48h prior).
5. **Versioned roster snapshots & undo/redo** with a formal `draft → published → locked` approval workflow.
6. **Optional constraint solver optimization pass** (e.g., OR-Tools / simulated annealing) for global fairness minimization beyond greedy heuristics, paired with live Gemini LLM tool-calling once deployed with `GEMINI_API_KEY`.

---

## 17. Installation & Environment Configuration

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template
cp .env.example .env

# 3. Start local development server
npm run dev

# 4. Production build
npm run build
```

### Environment Variables (`.env`)

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

> **Note:** When `.env` credentials are blank, RosterFlow explicitly boots in **Local Development Fallback Mode** using `localStorage` and displays a persistent banner clarifying that data is not persisted to the cloud. Never commit secret/service-role keys to frontend environment variables.

### Supabase Admin Setup

1. Run `supabase/schema.sql` in the Supabase SQL Editor.
2. Run `supabase/seed.sql` (or click **Seed Remote Supabase DB** in **Settings**).
3. In **Authentication → Users**, create your admin account (email/password).
4. Optional: deploy server-side validation function:
   ```bash
   supabase functions deploy validate-roster
   ```

---

## 18. Deployment (Vercel)

1. Push the repository to GitHub/GitLab.
2. Import the project in **Vercel** (Framework Preset: **Vite**).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables.
4. `vercel.json` is pre-configured with SPA rewrites (`/(.*) -> /index.html`).
5. Deploy!

---

*Built for Datastraw Technologies Internship Assessment — RosterFlow v1.0*
