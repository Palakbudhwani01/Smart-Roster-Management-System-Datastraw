// ============================================================================
// RosterFlow — Comprehensive Scheduling Engine Audit & Scenario Test Suite
// Run with: node tests/scheduler.audit.mjs
// ============================================================================

import assert from 'node:assert/strict';
import {
  generateMonthlyRoster,
  validateRoster,
  revalidateIncrementalChange,
  isProcessRequiredOnDate,
} from '../src/engine/scheduler.js';
import { createSeedData } from '../src/data/seedData.js';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MON_SAT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_FRI = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function baseData() {
  return {
    pods: [{ id: 'pod-1', code: 'POD-1', name: 'Test Pod', lead_employee_id: null, is_active: true }],
    employees: [],
    brands: [],
    processes: [],
    operating_rules: [],
    coverage_requirements: [],
    employee_assignments: [],
    employee_availability: [],
    public_holidays: [],
    leave_requests: [],
  };
}

function mkEmp(id, name, off = 'Sunday', opts = {}) {
  return {
    emp: {
      id,
      employee_code: id,
      full_name: name,
      pod_id: 'pod-1',
      employment_status: opts.status || 'active',
      preferred_weekly_off: off,
      skills: opts.skills || ['CS', 'ACC', 'NDR', 'RET'],
      max_brands_per_day: opts.maxBrands ?? 2,
      max_processes_per_day: opts.maxProcs ?? 3,
      is_pod_lead: Boolean(opts.isLead),
      designation: opts.designation || 'Specialist',
    },
    avail: {
      id: `AVL-${id}`,
      employee_id: id,
      weekly_off_days: [off],
      is_rotating: Boolean(opts.isRotating),
      rotation_pattern: opts.rotationPattern || [],
      rotation_anchor_date: opts.anchor || null,
      weekly_off_is_hard_constraint: Boolean(opts.hardOff),
      unavailable_dates: opts.unavailableDates || [],
    },
  };
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err.message}`);
    process.exitCode = 1;
  }
}

console.log('\n=== RosterFlow Scheduling Engine Audit ===\n');

// ---------------------------------------------------------------------------
// SCENARIO 1: Single-resource brand where its only employee is on leave
// ---------------------------------------------------------------------------
test('1. Single-resource brand: only employee on approved leave -> LEAVE + CRITICAL gap, never silently scheduled', () => {
  const d = baseData();
  const a = mkEmp('E1', 'Solo Agent', 'Tuesday');
  d.employees.push(a.emp);
  d.employee_availability.push(a.avail);
  d.brands.push({ id: 'B1', brand_code: 'SOLO', name: 'Solo Brand', pod_id: 'pod-1', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true });
  d.processes.push(
    { id: 'P1', code: 'CS', name: 'Customer Support', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true },
    { id: 'P2', code: 'ACC', name: 'Abandoned Cart', brand_id: 'B1', min_staffing: 1, priority: 2, is_active: true }
  );
  d.operating_rules.push(
    { id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working' },
    { id: 'R2', brand_id: 'B1', process_id: 'P2', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off' }
  );
  d.employee_assignments.push(
    { id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true },
    { id: 'A2', employee_id: 'E1', brand_id: 'B1', process_id: 'P2', assignment_role: 'primary', is_active: true }
  );
  // Approved leave on Monday 2026-12-14
  d.leave_requests.push({ id: 'L1', employee_id: 'E1', leave_type: 'leave', start_date: '2026-12-14', end_date: '2026-12-14', status: 'approved', reason: 'Medical' });

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  const dec14Entry = res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-14');
  assert.equal(dec14Entry.status, 'LEAVE');

  const dec14Asgs = res.roster_entry_assignments.filter((x) => x.employee_id === 'E1' && x.entry_date === '2026-12-14');
  assert.equal(dec14Asgs.length, 0, 'Employee on leave must have zero process assignments');

  const dec14Crits = res.scheduling_conflicts.filter((c) => c.conflict_date === '2026-12-14' && c.severity === 'critical');
  assert.equal(dec14Crits.length, 2, 'Both CS and ACC must raise critical no_employee_available conflicts');
  assert.ok(dec14Crits.every((c) => c.conflict_type === 'no_employee_available'));
  assert.equal(res.roster.status, 'needs_review');

  // Verify soft weekly off (Tuesday 2026-12-15) overrides ONLY to protect mandatory CS/ACC and logs WARNING
  const dec15Entry = res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-15');
  assert.equal(dec15Entry.status, 'WORKING', 'Soft weekly off must not silently leave mandatory coverage empty');
  const dec15Warn = res.scheduling_conflicts.filter((c) => c.conflict_date === '2026-12-15' && c.conflict_type === 'assigned_on_weekly_off');
  assert.equal(dec15Warn.length, 1);
  assert.equal(dec15Warn[0].severity, 'warning');
});

test('1b. Single-resource brand with HARD weekly off -> respects off, raises CRITICAL gap', () => {
  const d = baseData();
  const a = mkEmp('E1', 'Strict Agent', 'Tuesday', { hardOff: true });
  d.employees.push(a.emp);
  d.employee_availability.push(a.avail);
  d.brands.push({ id: 'B1', brand_code: 'SOLO', name: 'Solo Brand', pod_id: 'pod-1', staffing_model: 'single_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true });
  d.processes.push({ id: 'P1', code: 'CS', name: 'CS', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true });
  d.operating_rules.push({ id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working' });
  d.employee_assignments.push({ id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true });

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  const tue = res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-15');
  assert.equal(tue.status, 'WEEKLY OFF');
  const tueGap = res.scheduling_conflicts.find((c) => c.conflict_date === '2026-12-15' && c.conflict_type === 'no_employee_available');
  assert.ok(tueGap && tueGap.severity === 'critical');
});

// ---------------------------------------------------------------------------
// SCENARIO 2: Brand with 3 employees handling 3 different processes
// ---------------------------------------------------------------------------
test('2. Brand with 3 employees on 3 distinct processes (CS, ACC, RET) -> clean separation & independent schedules', () => {
  const d = baseData();
  const e1 = mkEmp('E1', 'CS Specialist', 'Tuesday');
  const e2 = mkEmp('E2', 'ACC Specialist', 'Sunday');
  const e3 = mkEmp('E3', 'RET Specialist', 'Sunday');
  d.employees.push(e1.emp, e2.emp, e3.emp);
  d.employee_availability.push(e1.avail, e2.avail, e3.avail);
  d.brands.push({ id: 'B1', brand_code: 'TRI', name: 'TriBrand', pod_id: 'pod-1', staffing_model: 'multi_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true });
  d.processes.push(
    { id: 'P1', code: 'CS', name: 'CS', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true },
    { id: 'P2', code: 'ACC', name: 'ACC', brand_id: 'B1', min_staffing: 1, priority: 2, is_active: true },
    { id: 'P3', code: 'RET', name: 'RET', brand_id: 'B1', min_staffing: 1, priority: 3, is_active: true }
  );
  d.operating_rules.push(
    { id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working' },
    { id: 'R2', brand_id: 'B1', process_id: 'P2', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off' },
    { id: 'R3', brand_id: 'B1', process_id: 'P3', operating_days: MON_FRI, sunday_rule: 'off', holiday_rule: 'off' }
  );
  d.employee_assignments.push(
    { id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true },
    { id: 'A2', employee_id: 'E2', brand_id: 'B1', process_id: 'P2', assignment_role: 'primary', is_active: true },
    { id: 'A3', employee_id: 'E3', brand_id: 'B1', process_id: 'P3', assignment_role: 'primary', is_active: true }
  );

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  // Saturday 2026-12-12: CS & ACC work, RET is NOT REQUIRED
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-12').status, 'WORKING');
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E2' && e.entry_date === '2026-12-12').status, 'WORKING');
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E3' && e.entry_date === '2026-12-12').status, 'NOT REQUIRED');

  // Sunday 2026-12-13: CS works, ACC & RET weekly off
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-13').status, 'WORKING');
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E2' && e.entry_date === '2026-12-13').status, 'WEEKLY OFF');
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E3' && e.entry_date === '2026-12-13').status, 'WEEKLY OFF');

  // Zero critical conflicts, 100% SLA coverage!
  assert.equal(res.roster.summary_stats.coveragePercent, 100);
  assert.equal(res.scheduling_conflicts.filter((c) => c.severity === 'critical').length, 0);
});

// ---------------------------------------------------------------------------
// SCENARIO 3: Two employees sharing the same process (min_staffing: 1)
// ---------------------------------------------------------------------------
test('3. Two employees sharing same process (min 1) -> staggered offs, fair load, zero conflicts', () => {
  const d = baseData();
  const e1 = mkEmp('E1', 'Agent A', 'Wednesday');
  const e2 = mkEmp('E2', 'Agent B', 'Sunday');
  d.employees.push(e1.emp, e2.emp);
  d.employee_availability.push(e1.avail, e2.avail);
  d.brands.push({ id: 'B1', brand_code: 'SHR', name: 'Shared Brand', pod_id: 'pod-1', staffing_model: 'multi_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true });
  d.processes.push({ id: 'P1', code: 'CS', name: 'CS', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true });
  d.operating_rules.push({ id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working' });
  d.employee_assignments.push(
    { id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true },
    { id: 'A2', employee_id: 'E2', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true }
  );

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  const w1 = res.roster_entries.filter((e) => e.employee_id === 'E1' && e.status === 'WORKING').length;
  const w2 = res.roster_entries.filter((e) => e.employee_id === 'E2' && e.status === 'WORKING').length;

  assert.equal(w1 + w2, 31, 'Exactly 1 agent assigned per day across 31 days');
  assert.ok(Math.abs(w1 - w2) <= 2, `Load should be balanced fairly (got ${w1} vs ${w2})`);
  assert.equal(res.scheduling_conflicts.length, 0, 'Zero conflicts or weekly off overrides needed!');
  assert.equal(res.roster.summary_stats.coveragePercent, 100);
});

// ---------------------------------------------------------------------------
// SCENARIO 4: Process requiring 2 employees when only 1 is available
// ---------------------------------------------------------------------------
test('4. Process requiring 2 employees, only 1 available -> assigns 1, flags insufficient_staffing CRITICAL, no double-count', () => {
  const d = baseData();
  const e1 = mkEmp('E1', 'Available Agent', 'Wednesday');
  const e2 = mkEmp('E2', 'OnLeave Agent', 'Thursday');
  d.employees.push(e1.emp, e2.emp);
  d.employee_availability.push(e1.avail, e2.avail);
  d.brands.push({ id: 'B1', brand_code: 'TWO', name: 'TwoStaff Brand', pod_id: 'pod-1', staffing_model: 'multi_resource', operating_days: ALL_DAYS, operates_on_holidays: true, is_active: true });
  d.processes.push({ id: 'P1', code: 'CS', name: 'CS', brand_id: 'B1', min_staffing: 2, priority: 1, is_active: true });
  d.operating_rules.push({ id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: ALL_DAYS, sunday_rule: 'working', holiday_rule: 'working' });
  d.employee_assignments.push(
    { id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true },
    { id: 'A2', employee_id: 'E2', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true }
  );
  d.leave_requests.push({ id: 'L1', employee_id: 'E2', leave_type: 'leave', start_date: '2026-12-14', end_date: '2026-12-14', status: 'approved' });

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  const dec14Asgs = res.roster_entry_assignments.filter((a) => a.entry_date === '2026-12-14');
  assert.equal(dec14Asgs.length, 1);
  assert.equal(dec14Asgs[0].employee_id, 'E1');

  const conflict = res.scheduling_conflicts.find((c) => c.conflict_date === '2026-12-14' && c.severity === 'critical');
  assert.ok(conflict);
  assert.equal(conflict.conflict_type, 'insufficient_staffing');

  // Audit duplicate-row guard: artificially duplicating E1 on same process must NOT count as 2!
  const dupAsgs = [...res.roster_entry_assignments, { ...dec14Asgs[0], id: 'DUP-ROW' }];
  const dupCheck = validateRoster({ roster: res.roster, entries: res.roster_entries, entryAssignments: dupAsgs, data: d, targetDates: ['2026-12-14'] });
  assert.ok(dupCheck.conflicts.some((c) => c.conflict_date === '2026-12-14' && c.conflict_type === 'insufficient_staffing'), 'Duplicate assignment of same employee must NOT satisfy min_staffing: 2');
});

// ---------------------------------------------------------------------------
// SCENARIO 5: Employee working across multiple brands + cascade gap
// ---------------------------------------------------------------------------
test('5. Employee working across multiple brands -> handles both within capacity & flags multi_brand_cascade_gap on leave', () => {
  const d = baseData();
  const e1 = mkEmp('E1', 'Shared Specialist', 'Sunday', { maxBrands: 2, maxProcs: 2 });
  d.employees.push(e1.emp);
  d.employee_availability.push(e1.avail);
  d.brands.push(
    { id: 'B1', brand_code: 'BR1', name: 'Brand One', pod_id: 'pod-1', staffing_model: 'single_resource', operating_days: MON_SAT, is_active: true },
    { id: 'B2', brand_code: 'BR2', name: 'Brand Two', pod_id: 'pod-1', staffing_model: 'single_resource', operating_days: MON_SAT, is_active: true }
  );
  d.processes.push(
    { id: 'P1', code: 'CS', name: 'CS1', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true },
    { id: 'P2', code: 'CS', name: 'CS2', brand_id: 'B2', min_staffing: 1, priority: 1, is_active: true }
  );
  d.operating_rules.push(
    { id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off' },
    { id: 'R2', brand_id: 'B2', process_id: 'P2', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off' }
  );
  d.employee_assignments.push(
    { id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true },
    { id: 'A2', employee_id: 'E1', brand_id: 'B2', process_id: 'P2', assignment_role: 'primary', is_active: true }
  );
  d.leave_requests.push({ id: 'L1', employee_id: 'E1', leave_type: 'leave', start_date: '2026-12-16', end_date: '2026-12-16', status: 'approved' });

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  // On working day Dec 15, E1 covers BOTH brands with zero capacity conflict
  const dec15Asgs = res.roster_entry_assignments.filter((a) => a.entry_date === '2026-12-15');
  assert.equal(dec15Asgs.length, 2);
  assert.equal(res.scheduling_conflicts.filter((c) => c.conflict_date === '2026-12-15').length, 0);

  // On leave day Dec 16, cascade gap MUST be detected across both brands!
  const cascade = res.scheduling_conflicts.find((c) => c.conflict_date === '2026-12-16' && c.conflict_type === 'multi_brand_cascade_gap');
  assert.ok(cascade && cascade.severity === 'critical', 'Must flag multi_brand_cascade_gap when single leave breaks 2+ brands');
});

// ---------------------------------------------------------------------------
// SCENARIO 6: Different Sunday & Public Holiday rules (including BUG FIXES!)
// ---------------------------------------------------------------------------
test('6. Sunday & Public Holiday rules -> sunday_rule precedence, skeleton holidays, accurate PUBLIC HOLIDAY status', () => {
  const d = baseData();
  const eCS = mkEmp('E1', '365 CS', 'Wednesday');
  const eACC = mkEmp('E2', 'HolidayOff ACC', 'Wednesday');
  d.employees.push(eCS.emp, eACC.emp);
  d.employee_availability.push(eCS.avail, eACC.avail);
  d.brands.push({ id: 'B1', brand_code: 'MIX', name: 'MixedRules', pod_id: 'pod-1', staffing_model: 'multi_resource', operating_days: MON_SAT, operates_on_holidays: false, is_active: true });
  d.processes.push(
    { id: 'P1', code: 'CS', name: 'CS', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true },
    { id: 'P2', code: 'ACC', name: 'ACC', brand_id: 'B1', min_staffing: 1, priority: 2, is_active: true }
  );
  // BUG 1 TEST: operating_days omits Sun, BUT sunday_rule explicitly says 'working'!
  d.operating_rules.push(
    { id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: MON_SAT, sunday_rule: 'working', holiday_rule: 'working' },
    { id: 'R2', brand_id: 'B1', process_id: 'P2', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off' }
  );
  d.employee_assignments.push(
    { id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true },
    { id: 'A2', employee_id: 'E2', brand_id: 'B1', process_id: 'P2', assignment_role: 'primary', is_active: true }
  );
  d.public_holidays.push({ id: 'H1', name: 'Christmas', holiday_date: '2026-12-25', applies_to_all_brands: true, brand_ids: [], process_codes: [] });

  // sunday_rule: 'working' MUST override missing 'Sun' in operating_days
  const sunReq = isProcessRequiredOnDate(d.processes[0], d.brands[0], '2026-12-13', d.operating_rules, d.public_holidays);
  assert.equal(sunReq.required, true, 'sunday_rule: working must take precedence');

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  // Christmas 2026-12-25: CS works, ACC gets PUBLIC HOLIDAY
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-25').status, 'WORKING');
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E2' && e.entry_date === '2026-12-25').status, 'PUBLIC HOLIDAY');

  // BUG 2 TEST: Add second CS agent with holiday_rule: 'working' only — if they are off on Dec 25, status should NOT be PUBLIC HOLIDAY
  const eCS2 = mkEmp('E3', '365 CS Backup', 'Friday');
  d.employees.push(eCS2.emp);
  d.employee_availability.push(eCS2.avail);
  d.employee_assignments.push({ id: 'A3', employee_id: 'E3', brand_id: 'B1', process_id: 'P1', assignment_role: 'backup', is_active: true });
  const res2 = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  const e3Dec25 = res2.roster_entries.find((e) => e.employee_id === 'E3' && e.entry_date === '2026-12-25');
  assert.notEqual(e3Dec25.status, 'PUBLIC HOLIDAY', 'Employee whose only process has holiday_rule: working must not be marked PUBLIC HOLIDAY');
});

// ---------------------------------------------------------------------------
// EXTRA AUDIT TESTS: Orphaned assignments, unavailable dates, seed dataset
// ---------------------------------------------------------------------------
test('7. Validator catches orphaned assignments on LEAVE & explicit unavailable_dates', () => {
  const d = baseData();
  const e1 = mkEmp('E1', 'Unavail Agent', 'Sunday', { unavailableDates: ['2026-12-14'] });
  d.employees.push(e1.emp);
  d.employee_availability.push(e1.avail);
  d.brands.push({ id: 'B1', brand_code: 'TST', name: 'TestBrand', pod_id: 'pod-1', staffing_model: 'single_resource', operating_days: MON_SAT, is_active: true });
  d.processes.push({ id: 'P1', code: 'CS', name: 'CS', brand_id: 'B1', min_staffing: 1, priority: 1, is_active: true });
  d.operating_rules.push({ id: 'R1', brand_id: 'B1', process_id: 'P1', operating_days: MON_SAT, sunday_rule: 'off', holiday_rule: 'off' });
  d.employee_assignments.push({ id: 'A1', employee_id: 'E1', brand_id: 'B1', process_id: 'P1', assignment_role: 'primary', is_active: true });

  const res = generateMonthlyRoster({ year: 2026, month: 12, data: d });
  assert.equal(res.roster_entries.find((e) => e.employee_id === 'E1' && e.entry_date === '2026-12-14').status, 'NOT REQUIRED');
  assert.ok(res.scheduling_conflicts.some((c) => c.conflict_date === '2026-12-14' && c.conflict_type === 'no_employee_available'));

  // Force WORKING on unavailable date -> validator must flag CRITICAL
  const forcedEntries = res.roster_entries.map((e) => e.entry_date === '2026-12-14' ? { ...e, status: 'WORKING' } : e);
  const forcedCheck = validateRoster({ roster: res.roster, entries: forcedEntries, entryAssignments: res.roster_entry_assignments, data: d, targetDates: ['2026-12-14'] });
  assert.ok(forcedCheck.conflicts.some((c) => c.conflict_type === 'mandatory_constraint_violated' && c.severity === 'critical'));

  // Force orphaned assignment on LEAVE entry -> validator must flag CRITICAL & NOT count coverage
  const leaveEntries = res.roster_entries.map((e) => e.entry_date === '2026-12-15' ? { ...e, status: 'LEAVE' } : e);
  const orphCheck = validateRoster({ roster: res.roster, entries: leaveEntries, entryAssignments: res.roster_entry_assignments, data: d, targetDates: ['2026-12-15'] });
  assert.ok(orphCheck.conflicts.some((c) => c.conflict_date === '2026-12-15' && c.conflict_type === 'assigned_on_leave'));
  assert.ok(orphCheck.conflicts.some((c) => c.conflict_date === '2026-12-15' && c.conflict_type === 'no_employee_available'));
});

test('8. Full Datastraw seed dataset: invariants & leave revocation rollback', () => {
  const seed = createSeedData();
  const res = generateMonthlyRoster({ year: 2026, month: 12, data: seed });

  // Zero silent mandatory violations: every assigned employee must be WORKING, active, not on leave, not unavailable
  const leaveConflicts = res.scheduling_conflicts.filter((c) => c.conflict_type === 'assigned_on_leave');
  assert.equal(leaveConflicts.length, 0, 'Generator must NEVER assign someone on approved leave/comp-off');

  const incompatConflicts = res.scheduling_conflicts.filter((c) => c.conflict_type === 'incompatible_overlap');
  assert.equal(incompatConflicts.length, 0, 'Generator must NEVER assign incompatible overlapping processes');

  // Approve Aarav Mehta leave (LVR-001) -> critical gap -> assign top backup -> 0 gaps -> revoke leave test
  const dataWithLeave = {
    ...seed,
    leave_requests: seed.leave_requests.map((l) => (l.id === 'LVR-001' ? { ...l, status: 'approved' } : l)),
  };
  const reval = revalidateIncrementalChange({
    roster: res.roster,
    entries: res.roster_entries,
    entryAssignments: res.roster_entry_assignments,
    existingConflicts: res.scheduling_conflicts,
    data: dataWithLeave,
    affectedDates: ['2026-12-28'],
    syncLeaveForEmployeeId: 'DS-105',
  });
  const gaps = reval.affectedConflicts.filter((c) => c.brand_id === 'BRD-01' && c.severity === 'critical');
  assert.equal(gaps.length, 2);

  // Revoke leave -> status restores cleanly from LEAVE
  const revoked = revalidateIncrementalChange({
    roster: reval.roster,
    entries: reval.entries,
    entryAssignments: reval.entryAssignments,
    existingConflicts: reval.conflicts,
    data: seed,
    affectedDates: ['2026-12-28'],
    syncLeaveForEmployeeId: 'DS-105',
  });
  assert.notEqual(
    revoked.entries.find((e) => e.employee_id === 'DS-105' && e.entry_date === '2026-12-28').status,
    'LEAVE'
  );
  console.log(`        (Seed stats: ${res.roster.summary_stats.coveragePercent}% coverage, ${res.scheduling_conflicts.filter((c) => c.severity === 'critical').length} critical, ${res.scheduling_conflicts.filter((c) => c.severity === 'warning').length} warning)`);
});

console.log(`\nTotal passed: ${passed}/9\n`);
