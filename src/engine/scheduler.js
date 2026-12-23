// ============================================================================
// RosterFlow — Deterministic Constraint-Based Scheduling & Validation Engine
// Pure JS module (zero React dependencies) — works client-side or server-side.
// ============================================================================

import {
  getDayFull,
  getDayShort,
  getMonthDates,
  getWeekDifference,
  isDateInRange,
  formatDisplayDate,
} from '../lib/dateUtils.js';

const ROLE_WEIGHT = { primary: 0, secondary: 1, backup: 2 };

export function findOperatingRule(brandId, processId, operatingRules = []) {
  return (
    operatingRules.find((r) => r.brand_id === brandId && r.process_id === processId) ||
    operatingRules.find((r) => r.brand_id === brandId && !r.process_id) ||
    null
  );
}

export function getApplicableHoliday(dateStr, brand, process, publicHolidays = []) {
  for (const h of publicHolidays) {
    if (h.holiday_date !== dateStr) continue;
    const brandMatches =
      h.applies_to_all_brands ||
      (Array.isArray(h.brand_ids) && h.brand_ids.includes(brand.id));
    if (!brandMatches) continue;
    const procCodes = Array.isArray(h.process_codes) ? h.process_codes : [];
    const procMatches =
      procCodes.length === 0 || (process && procCodes.includes(process.code));
    if (procMatches) return h;
  }
  return null;
}

/**
 * Determines whether a brand/process combination requires staffing on dateStr.
 * Explicitly separates brand operating calendar & process rules from employee availability.
 */
export function isProcessRequiredOnDate(process, brand, dateStr, operatingRules = [], publicHolidays = []) {
  if (!brand?.is_active || !process?.is_active) {
    return { required: false, reason: 'Inactive brand or process', holiday: null, isSunday: false };
  }

  const dayShort = getDayShort(dateStr);
  const isSunday = dayShort === 'Sun';
  const rule = findOperatingRule(brand.id, process.id, operatingRules);
  const operatingDays = rule?.operating_days?.length
    ? rule.operating_days
    : brand.operating_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Explicit Sunday rule check — sunday_rule takes precedence over generic operating_days checkbox
  if (isSunday && rule?.sunday_rule === 'off') {
    return { required: false, reason: 'Sunday off rule', holiday: null, isSunday: true };
  }

  const operatesThisDay =
    isSunday && (rule?.sunday_rule === 'working' || rule?.sunday_rule === 'reduced')
      ? true
      : operatingDays.includes(dayShort);

  if (!operatesThisDay) {
    return {
      required: false,
      reason: `Does not operate on ${getDayFull(dateStr)}`,
      holiday: null,
      isSunday,
    };
  }

  // Holiday applicability check
  const holiday = getApplicableHoliday(dateStr, brand, process, publicHolidays);
  if (holiday) {
    const holidayRule = rule?.holiday_rule ?? (brand.operates_on_holidays ? 'working' : 'off');
    if (holidayRule === 'off') {
      return {
        required: false,
        reason: `Public Holiday: ${holiday.name}`,
        holiday,
        isSunday,
      };
    }
    return {
      required: true,
      reason:
        holidayRule === 'skeleton'
          ? `Skeleton holiday coverage (${holiday.name})`
          : `Mandatory holiday coverage (${holiday.name})`,
      holiday,
      isSunday,
      isSkeleton: holidayRule === 'skeleton',
      isReduced: isSunday && rule?.sunday_rule === 'reduced',
    };
  }

  return {
    required: true,
    reason: isSunday
      ? rule?.sunday_rule === 'reduced'
        ? 'Sunday reduced operations'
        : 'Sunday SLA operations'
      : 'Standard operating day',
    holiday: null,
    isSunday,
    isReduced: isSunday && rule?.sunday_rule === 'reduced',
  };
}

/**
 * Checks whether an employee has a weekly off on dateStr (supports rotating schedules).
 */
export function isEmployeeOnWeeklyOff(employee, availability, dateStr) {
  const dayFull = getDayFull(dateStr);
  let activeOffDays = availability?.weekly_off_days?.length
    ? availability.weekly_off_days
    : [employee.preferred_weekly_off || 'Sunday'];

  if (availability?.is_rotating && Array.isArray(availability.rotation_pattern) && availability.rotation_pattern.length > 0) {
    const anchor = availability.rotation_anchor_date || `${dateStr.slice(0, 7)}-01`;
    const weeks = getWeekDifference(dateStr, anchor);
    const pattern = availability.rotation_pattern;
    const idx = ((weeks % pattern.length) + pattern.length) % pattern.length;
    activeOffDays = [pattern[idx]];
  }

  return {
    isWeeklyOff: activeOffDays.includes(dayFull),
    offDayName: activeOffDays.join(', '),
    isHardConstraint: Boolean(availability?.weekly_off_is_hard_constraint),
  };
}

export function getEmployeeLeaveOnDate(employeeId, dateStr, leaveRequests = []) {
  const approved = leaveRequests.find(
    (l) =>
      l.employee_id === employeeId &&
      l.status === 'approved' &&
      isDateInRange(dateStr, l.start_date, l.end_date)
  );
  if (!approved) return null;
  return {
    leave: approved,
    status: approved.leave_type === 'comp_off' ? 'COMP-OFF' : 'LEAVE',
  };
}

function getEffectiveMinStaffing(process, brand, dateStr, coverageRequirements = []) {
  const dayFull = getDayFull(dateStr);
  const specific = coverageRequirements.find(
    (c) => c.brand_id === brand.id && c.process_id === process.id && c.day_of_week === dayFull
  );
  if (specific) return specific.min_staffing;
  const general = coverageRequirements.find(
    (c) => c.brand_id === brand.id && c.process_id === process.id && !c.day_of_week
  );
  return general ? general.min_staffing : process.min_staffing ?? 1;
}

/**
 * Checks whether an employee already has an incompatible process on dateStr.
 */
function hasIncompatibleProcess(existingProcessIds, targetProcess, processMap) {
  const targetIncompat = targetProcess.incompatible_process_codes || [];
  for (const pid of existingProcessIds) {
    const other = processMap.get(pid);
    if (!other) continue;
    if (targetIncompat.includes(other.code)) return true;
    if ((other.incompatible_process_codes || []).includes(targetProcess.code)) return true;
  }
  return false;
}

/**
 * Suggests ranked eligible backup employees for a specific brand/process/date.
 */
export function suggestBackupEmployees({
  dateStr,
  brandId,
  processId,
  excludeEmployeeIds = [],
  data,
  entries = [],
  entryAssignments = [],
}) {
  const brand = data.brands.find((b) => b.id === brandId);
  const process = data.processes.find((p) => p.id === processId);
  if (!brand || !process) return [];

  const availabilityMap = new Map(data.employee_availability.map((a) => [a.employee_id, a]));
  const processMap = new Map(data.processes.map((p) => [p.id, p]));
  const excludeSet = new Set(excludeEmployeeIds);

  const candidates = [];

  for (const emp of data.employees) {
    if (emp.employment_status === 'inactive') continue;
    if (excludeSet.has(emp.id)) continue;

    const leaveInfo = getEmployeeLeaveOnDate(emp.id, dateStr, data.leave_requests);
    if (leaveInfo) continue; // Cannot suggest someone on approved leave/comp-off

    const availability = availabilityMap.get(emp.id);
    if (availability?.unavailable_dates?.includes(dateStr)) continue;

    const dayAssignments = entryAssignments.filter(
      (a) => a.employee_id === emp.id && a.entry_date === dateStr
    );
    const alreadyOnThisProcess = dayAssignments.some(
      (a) => a.brand_id === brandId && a.process_id === processId
    );
    if (alreadyOnThisProcess) continue;

    const existingProcessIds = dayAssignments.map((a) => a.process_id);
    if (hasIncompatibleProcess(existingProcessIds, process, processMap)) continue;

    const dayBrands = new Set(dayAssignments.map((a) => a.brand_id));
    const dayProcs = new Set(dayAssignments.map((a) => a.process_id));
    const nextBrandCount = dayBrands.has(brandId) ? dayBrands.size : dayBrands.size + 1;
    const nextProcCount = dayProcs.size + 1;

    const { isWeeklyOff, offDayName, isHardConstraint } = isEmployeeOnWeeklyOff(
      emp,
      availability,
      dateStr
    );
    if (isWeeklyOff && isHardConstraint) continue;

    const mappedAssignment = data.employee_assignments.find(
      (a) => a.is_active && a.employee_id === emp.id && a.brand_id === brandId && a.process_id === processId
    );
    const sameBrand = data.employee_assignments.some(
      (a) => a.is_active && a.employee_id === emp.id && a.brand_id === brandId
    );
    const samePod = emp.pod_id === brand.pod_id;
    const hasSkill = (emp.skills || []).includes(process.code);
    const withinCapacity =
      nextBrandCount <= (emp.max_brands_per_day || 2) &&
      nextProcCount <= (emp.max_processes_per_day || 3);

    const existingEntry = entries.find(
      (e) => e.employee_id === emp.id && e.entry_date === dateStr
    );

    let score = 0;
    const reasons = [];

    if (mappedAssignment) {
      score += mappedAssignment.assignment_role === 'primary' ? 50 : 40;
      reasons.push(`Mapped as ${mappedAssignment.assignment_role} for this process`);
    } else if (sameBrand) {
      score += 28;
      reasons.push('Already assigned to this brand');
    }

    if (samePod) {
      score += 25;
      reasons.push('Same pod team');
    }

    if (hasSkill) {
      score += 20;
      reasons.push(`Trained in ${process.code}`);
    }

    if (emp.designation?.toLowerCase().includes('backup')) {
      score += 12;
      reasons.push('Designated cross-brand backup');
    } else if (emp.is_pod_lead) {
      score += 8;
      reasons.push('Pod Lead escalation coverage');
    }

    if (withinCapacity) {
      score += 15;
      reasons.push('Within daily capacity limit');
    } else {
      score -= 18;
      reasons.push('Exceeds preferred daily brand/process capacity');
    }

    if (dayAssignments.length === 0 && !isWeeklyOff) {
      score += 18;
      reasons.push('Available with zero load today');
    }

    if (isWeeklyOff) {
      score -= 22;
      reasons.push(`Scheduled weekly off (${offDayName})`);
    }

    if (emp.employment_status === 'on_notice') {
      score -= 10;
      reasons.push('Currently on notice period');
    }

    if (score >= 10 || samePod || hasSkill) {
      candidates.push({
        employee: emp,
        score,
        reasons,
        isWeeklyOff,
        offDayName,
        withinCapacity,
        samePod,
        hasSkill,
        currentStatus: existingEntry?.status || 'NOT REQUIRED',
        currentBrandsCount: dayBrands.size,
        currentProcessesCount: dayProcs.size,
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 6);
}

/**
 * Generates a complete deterministic monthly roster respecting priority hierarchy:
 * 1. Mandatory brand/process coverage
 * 2. Employee availability
 * 3. Approved leave & comp-off (HARD constraint)
 * 4. Minimum staffing requirements
 * 5. Weekly-off preferences (SOFT unless flagged hard)
 * 6. Fair distribution of working days and load
 */
export function generateMonthlyRoster({
  year,
  month,
  scopeType = 'company',
  podId = null,
  data,
  actor = 'Operations Manager',
}) {
  const rosterId = `ROS-${year}-${String(month).padStart(2, '0')}-${scopeType}${podId ? `-${podId}` : ''}`;
  const dates = getMonthDates(year, month);

  const scopedEmployees = data.employees.filter((e) => {
    if (e.employment_status === 'inactive') return false;
    if (scopeType === 'pod' && podId) return e.pod_id === podId;
    return true;
  });
  const scopedEmpIds = new Set(scopedEmployees.map((e) => e.id));

  const scopedBrands = data.brands.filter((b) => {
    if (!b.is_active) return false;
    if (scopeType === 'pod' && podId) return b.pod_id === podId;
    return true;
  });
  const brandMap = new Map(scopedBrands.map((b) => [b.id, b]));
  const processMap = new Map(data.processes.map((p) => [p.id, p]));
  const availabilityMap = new Map(data.employee_availability.map((a) => [a.employee_id, a]));

  // Track fairness counters across the month
  const workingDaysCount = new Map(scopedEmployees.map((e) => [e.id, 0]));
  const consecutiveWork = new Map(scopedEmployees.map((e) => [e.id, 0]));
  const weeklyOffOverrides = []; // track soft weekly off overrides

  const rosterEntries = [];
  const entryAssignments = [];
  const entryByEmpDate = new Map();

  for (const dateStr of dates) {
    // Prepare per-employee daily tracking
    const dailyBrands = new Map(scopedEmployees.map((e) => [e.id, new Set()]));
    const dailyProcs = new Map(scopedEmployees.map((e) => [e.id, []]));
    const dailyAssignmentsByEmp = new Map(scopedEmployees.map((e) => [e.id, []]));

    // Step 1: Identify all mandatory brand/process demands on this date
    const demands = [];
    for (const proc of data.processes) {
      const brand = brandMap.get(proc.brand_id);
      if (!brand || !proc.is_active) continue;

      const req = isProcessRequiredOnDate(
        proc,
        brand,
        dateStr,
        data.operating_rules,
        data.public_holidays
      );
      if (!req.required) continue;

      const minStaff = getEffectiveMinStaffing(proc, brand, dateStr, data.coverage_requirements);
      if (minStaff <= 0) continue;

      demands.push({ brand, process: proc, minStaff, reqInfo: req });
    }

    // Sort demands: highest priority first, single-resource brands before multi-resource
    demands.sort((a, b) => {
      if (a.process.priority !== b.process.priority) return a.process.priority - b.process.priority;
      if (a.brand.staffing_model !== b.brand.staffing_model) {
        return a.brand.staffing_model === 'single_resource' ? -1 : 1;
      }
      return a.brand.name.localeCompare(b.brand.name);
    });

    // Helper: pick eligible employees for a demand
    const pickCandidates = (demand, allowSoftWeeklyOffOverride, allowCapacityStretch) => {
      const mapped = data.employee_assignments.filter(
        (a) =>
          a.is_active &&
          a.brand_id === demand.brand.id &&
          a.process_id === demand.process.id &&
          scopedEmpIds.has(a.employee_id)
      );

      const list = [];
      for (const asg of mapped) {
        const emp = scopedEmployees.find((e) => e.id === asg.employee_id);
        if (!emp) continue;

        // Already assigned to this exact process today
        const alreadyOn = dailyAssignmentsByEmp
          .get(emp.id)
          .some((x) => x.brand_id === demand.brand.id && x.process_id === demand.process.id);
        if (alreadyOn) continue;

        // Hard exclusion 1: approved leave / comp-off
        if (getEmployeeLeaveOnDate(emp.id, dateStr, data.leave_requests)) continue;

        // Hard exclusion 2: explicit unavailable dates
        const avail = availabilityMap.get(emp.id);
        if (avail?.unavailable_dates?.includes(dateStr)) continue;

        // Hard exclusion 3: incompatible process overlap
        if (hasIncompatibleProcess(dailyProcs.get(emp.id), demand.process, processMap)) continue;

        // Soft/Hard weekly off check
        const offInfo = isEmployeeOnWeeklyOff(emp, avail, dateStr);
        if (offInfo.isWeeklyOff) {
          if (offInfo.isHardConstraint || !allowSoftWeeklyOffOverride) continue;
        }

        // Capacity check
        const brandsSet = dailyBrands.get(emp.id);
        const nextBrandCount = brandsSet.has(demand.brand.id) ? brandsSet.size : brandsSet.size + 1;
        const nextProcCount = dailyProcs.get(emp.id).length + 1;
        const exceedsCapacity =
          nextBrandCount > (emp.max_brands_per_day || 2) ||
          nextProcCount > (emp.max_processes_per_day || 3);

        if (exceedsCapacity && !allowCapacityStretch) continue;

        list.push({ emp, asg, offInfo, exceedsCapacity });
      }

      // Fairness & role ranking
      list.sort((a, b) => {
        // Prefer employees NOT on weekly off
        if (a.offInfo.isWeeklyOff !== b.offInfo.isWeeklyOff) {
          return a.offInfo.isWeeklyOff ? 1 : -1;
        }
        // Prefer employee already working this same brand (consolidation reduces context switching)
        const aOnBrand = dailyBrands.get(a.emp.id).has(demand.brand.id);
        const bOnBrand = dailyBrands.get(b.emp.id).has(demand.brand.id);
        if (aOnBrand !== bOnBrand) return aOnBrand ? -1 : 1;

        // Role weight: primary > secondary > backup
        const roleDiff = (ROLE_WEIGHT[a.asg.assignment_role] ?? 2) - (ROLE_WEIGHT[b.asg.assignment_role] ?? 2);
        if (roleDiff !== 0) return roleDiff;

        // Fairness: fewer working days so far
        const wdDiff = (workingDaysCount.get(a.emp.id) || 0) - (workingDaysCount.get(b.emp.id) || 0);
        if (wdDiff !== 0) return wdDiff;

        // Avoid long streaks
        const consDiff = (consecutiveWork.get(a.emp.id) || 0) - (consecutiveWork.get(b.emp.id) || 0);
        if (consDiff !== 0) return consDiff;

        return a.emp.id.localeCompare(b.emp.id);
      });

      return list;
    };

    // Allocate staffing for each demand (multi-pass: strict -> soft weekly off override)
    for (const demand of demands) {
      let assignedCount = 0;

      // Pass 1: Respect weekly offs and capacities strictly
      for (const c of pickCandidates(demand, false, false)) {
        if (assignedCount >= demand.minStaff) break;
        dailyBrands.get(c.emp.id).add(demand.brand.id);
        dailyProcs.get(c.emp.id).push(demand.process.id);
        dailyAssignmentsByEmp.get(c.emp.id).push({
          brand_id: demand.brand.id,
          process_id: demand.process.id,
          source: 'auto',
        });
        assignedCount++;
      }

      // Pass 2: If STILL short, allow primary/mapped capacity stretch (NOT weekly off)
      if (assignedCount < demand.minStaff) {
        for (const c of pickCandidates(demand, false, true)) {
          if (assignedCount >= demand.minStaff) break;
          dailyBrands.get(c.emp.id).add(demand.brand.id);
          dailyProcs.get(c.emp.id).push(demand.process.id);
          dailyAssignmentsByEmp.get(c.emp.id).push({
            brand_id: demand.brand.id,
            process_id: demand.process.id,
            source: 'auto',
          });
          assignedCount++;
        }
      }

      // Pass 3: Soft preference override — a preferred weekly off must NOT override mandatory client coverage!
      // Only overrides if NO leave/comp-off and NOT a hard weekly off.
      if (assignedCount < demand.minStaff) {
        for (const c of pickCandidates(demand, true, true)) {
          if (assignedCount >= demand.minStaff) break;
          dailyBrands.get(c.emp.id).add(demand.brand.id);
          dailyProcs.get(c.emp.id).push(demand.process.id);
          dailyAssignmentsByEmp.get(c.emp.id).push({
            brand_id: demand.brand.id,
            process_id: demand.process.id,
            source: 'auto',
          });
          if (c.offInfo.isWeeklyOff) {
            weeklyOffOverrides.push({
              dateStr,
              employeeId: c.emp.id,
              brandId: demand.brand.id,
              processId: demand.process.id,
              offDayName: c.offInfo.offDayName,
            });
          }
          assignedCount++;
        }
      }
    }

    // Build final roster_entries for each employee on this date
    for (const emp of scopedEmployees) {
      const avail = availabilityMap.get(emp.id);
      const assignedList = dailyAssignmentsByEmp.get(emp.id);
      const leaveInfo = getEmployeeLeaveOnDate(emp.id, dateStr, data.leave_requests);
      const offInfo = isEmployeeOnWeeklyOff(emp, avail, dateStr);

      let status = 'NOT REQUIRED';
      let notes = '';

      if (assignedList.length > 0) {
        status = 'WORKING';
        const override = weeklyOffOverrides.find(
          (o) => o.dateStr === dateStr && o.employeeId === emp.id
        );
        if (override) {
          notes = `Preferred weekly off (${override.offDayName}) overridden for mandatory client coverage.`;
        }
        workingDaysCount.set(emp.id, (workingDaysCount.get(emp.id) || 0) + 1);
        consecutiveWork.set(emp.id, (consecutiveWork.get(emp.id) || 0) + 1);
      } else if (leaveInfo) {
        status = leaveInfo.status; // 'LEAVE' or 'COMP-OFF'
        notes = leaveInfo.leave.reason || '';
        consecutiveWork.set(emp.id, 0);
      } else {
        // Distinguish Public Holiday vs Weekly Off vs Not Required (brand calendar vs employee availability!)
        const empAsgsInScope = data.employee_assignments.filter(
          (a) => a.is_active && a.employee_id === emp.id && brandMap.has(a.brand_id)
        );
        const empBrandIds = new Set(empAsgsInScope.map((a) => a.brand_id));
        const empBrands = [...empBrandIds].map((bid) => brandMap.get(bid)).filter(Boolean);

        // Only mark PUBLIC HOLIDAY if at least one assigned brand/process actually observes a holiday-off rule on dateStr
        let holidayMatch = null;
        if (empAsgsInScope.length > 0) {
          for (const asg of empAsgsInScope) {
            const b = brandMap.get(asg.brand_id);
            const p = processMap.get(asg.process_id);
            if (!b || !p) continue;
            const h = getApplicableHoliday(dateStr, b, p, data.public_holidays);
            if (!h) continue;
            const rule = findOperatingRule(b.id, p.id, data.operating_rules);
            const hRule = rule?.holiday_rule ?? (b.operates_on_holidays ? 'working' : 'off');
            if (hRule === 'off') {
              holidayMatch = h;
              break;
            }
          }
        } else {
          holidayMatch =
            data.public_holidays.find((h) => h.holiday_date === dateStr && h.applies_to_all_brands) ||
            null;
        }

        if (holidayMatch) {
          status = 'PUBLIC HOLIDAY';
          notes = holidayMatch.name;
        } else if (offInfo.isWeeklyOff) {
          status = 'WEEKLY OFF';
          notes = avail?.is_rotating
            ? `Rotating weekly off (${offInfo.offDayName})`
            : `Scheduled weekly off (${offInfo.offDayName})`;
        } else {
          status = 'NOT REQUIRED';
          notes =
            empBrands.length === 0
              ? 'No active brand assignment'
              : 'Brand/process does not require coverage on this date';
        }
        consecutiveWork.set(emp.id, 0);
      }

      const entryId = `ENT-${rosterId}-${emp.id}-${dateStr}`;
      const entry = {
        id: entryId,
        roster_id: rosterId,
        employee_id: emp.id,
        entry_date: dateStr,
        status,
        is_manual_override: false,
        override_reason: '',
        notes,
      };
      rosterEntries.push(entry);
      entryByEmpDate.set(`${emp.id}:${dateStr}`, entry);

      for (const a of assignedList) {
        entryAssignments.push({
          id: `REA-${rosterId}-${emp.id}-${dateStr}-${a.process_id}`,
          roster_entry_id: entryId,
          roster_id: rosterId,
          employee_id: emp.id,
          entry_date: dateStr,
          brand_id: a.brand_id,
          process_id: a.process_id,
          source: a.source,
        });
      }
    }
  }

  const roster = {
    id: rosterId,
    month,
    year,
    scope_type: scopeType,
    pod_id: podId || null,
    status: 'generated',
    summary_stats: {},
    generated_by: actor,
    generated_at: new Date().toISOString(),
  };

  const { conflicts, stats } = validateRoster({
    roster,
    entries: rosterEntries,
    entryAssignments,
    data,
  });

  roster.summary_stats = stats;
  if (conflicts.some((c) => c.severity === 'critical')) {
    roster.status = 'needs_review';
  }

  return {
    roster,
    roster_entries: rosterEntries,
    roster_entry_assignments: entryAssignments,
    scheduling_conflicts: conflicts,
  };
}

/**
 * Validates a roster (full month or targeted subset of dates) and computes live coverage stats.
 * Never fakes resolution — always recomputes actual scheduling constraints.
 */
export function validateRoster({ roster, entries, entryAssignments, data, targetDates = null }) {
  const dates = targetDates ? [...new Set(targetDates)] : getMonthDates(roster.year, roster.month);
  const allMonthDates = getMonthDates(roster.year, roster.month);

  const scopedBrands = data.brands.filter((b) => {
    if (!b.is_active) return false;
    if (roster.scope_type === 'pod' && roster.pod_id) return b.pod_id === roster.pod_id;
    return true;
  });
  const brandMap = new Map(scopedBrands.map((b) => [b.id, b]));
  const empMap = new Map(data.employees.map((e) => [e.id, e]));
  const procMap = new Map(data.processes.map((p) => [p.id, p]));
  const availMap = new Map(data.employee_availability.map((a) => [a.employee_id, a]));

  const conflicts = [];
  const gapBrandsByEmpDate = new Map(); // Track cascade gaps across multiple brands

  for (const dateStr of dates) {
    const dayAssignments = entryAssignments.filter((a) => a.entry_date === dateStr);
    const dayEntries = entries.filter((e) => e.entry_date === dateStr);

    // 1. Check required brand/process coverage
    for (const proc of data.processes) {
      const brand = brandMap.get(proc.brand_id);
      if (!brand || !proc.is_active) continue;

      const req = isProcessRequiredOnDate(
        proc,
        brand,
        dateStr,
        data.operating_rules,
        data.public_holidays
      );
      if (!req.required) continue;

      const minStaff = getEffectiveMinStaffing(proc, brand, dateStr, data.coverage_requirements);
      if (minStaff <= 0) continue;

      // Count UNIQUE active, non-leave, non-unavailable WORKING employees for true SLA coverage
      const rawAssignees = dayAssignments.filter(
        (a) => a.brand_id === brand.id && a.process_id === proc.id
      );
      const uniqueAssigneeIds = new Set(
        rawAssignees
          .map((a) => a.employee_id)
          .filter((eid) => {
            const emp = empMap.get(eid);
            if (!emp || emp.employment_status === 'inactive') return false;
            const entry = dayEntries.find((e) => e.employee_id === eid);
            if (entry && entry.status !== 'WORKING') return false;
            if (getEmployeeLeaveOnDate(eid, dateStr, data.leave_requests)) return false;
            const avail = availMap.get(eid);
            if (avail?.unavailable_dates?.includes(dateStr)) return false;
            return true;
          })
      );
      const activeAssigneeCount = uniqueAssigneeIds.size;

      if (activeAssigneeCount < minStaff) {
        const mappedAsgs = data.employee_assignments.filter(
          (a) => a.is_active && a.brand_id === brand.id && a.process_id === proc.id
        );
        const mappedEmployees = mappedAsgs
          .map((a) => ({ emp: empMap.get(a.employee_id), role: a.assignment_role }))
          .filter((x) => Boolean(x.emp));

        const unavailableReasons = mappedEmployees.map(({ emp, role }) => {
          const trackCascade = () => {
            if (role === 'backup') return;
            const key = `${emp.id}:${dateStr}`;
            const set = gapBrandsByEmpDate.get(key) || new Set();
            set.add(brand.id);
            gapBrandsByEmpDate.set(key, set);
          };

          const lv = getEmployeeLeaveOnDate(emp.id, dateStr, data.leave_requests);
          if (lv) {
            trackCascade();
            return `${emp.full_name} is on approved ${lv.status === 'COMP-OFF' ? 'comp-off' : 'leave'}`;
          }
          const avail = availMap.get(emp.id);
          if (avail?.unavailable_dates?.includes(dateStr)) {
            trackCascade();
            return `${emp.full_name} is marked unavailable on ${formatDisplayDate(dateStr)}`;
          }
          const off = isEmployeeOnWeeklyOff(emp, avail, dateStr);
          if (off.isWeeklyOff) {
            if (off.isHardConstraint) trackCascade();
            return `${emp.full_name} has ${off.isHardConstraint ? 'hard ' : ''}weekly off (${off.offDayName})`;
          }
          if (emp.employment_status === 'inactive') {
            trackCascade();
            return `${emp.full_name} is inactive`;
          }
          if (uniqueAssigneeIds.has(emp.id)) return `${emp.full_name} is already assigned`;
          return `${emp.full_name} is assigned elsewhere or at capacity`;
        });

        const backups = suggestBackupEmployees({
          dateStr,
          brandId: brand.id,
          processId: proc.id,
          excludeEmployeeIds: [...uniqueAssigneeIds],
          data,
          entries,
          entryAssignments,
        });

        const conflictType =
          activeAssigneeCount === 0 ? 'no_employee_available' : 'insufficient_staffing';

        conflicts.push({
          id: `CNF-${roster.id}-${dateStr}-${proc.id}`,
          roster_id: roster.id,
          conflict_date: dateStr,
          brand_id: brand.id,
          process_id: proc.id,
          employee_id: mappedEmployees.length === 1 ? mappedEmployees[0].emp.id : null,
          conflict_type: conflictType,
          severity: 'critical',
          explanation: `${brand.name} — ${proc.name} (${proc.code}) requires ${minStaff} staff on ${formatDisplayDate(dateStr)}, but ${activeAssigneeCount} ${activeAssigneeCount === 1 ? 'is' : 'are'} validly assigned.${
            unavailableReasons.length ? ` Reason: ${unavailableReasons.join('; ')}.` : ' No active employee is mapped to this process.'
          }`,
          suggested_resolution:
            backups.length > 0
              ? `Assign backup: ${backups
                  .slice(0, 2)
                  .map((b) => b.employee.full_name)
                  .join(' or ')}.`
              : 'Map a cross-trained employee or temporarily waive process SLA.',
          suggested_backup_ids: backups.map((b) => b.employee.id),
          status: 'open',
          resolved_at: null,
        });
      }
    }

    // 2. Check employee-level violations (orphaned assignments, leave, unavailable dates, weekly off, inactive, capacity, incompatible overlap)
    for (const entry of dayEntries) {
      const emp = empMap.get(entry.employee_id);
      if (!emp) continue;

      const empDayAsgs = dayAssignments.filter((a) => a.employee_id === emp.id);

      // Orphaned process assignments on non-WORKING days (e.g., LEAVE/COMP-OFF/WEEKLY OFF)
      if (entry.status !== 'WORKING') {
        if (empDayAsgs.length > 0) {
          conflicts.push({
            id: `CNF-${roster.id}-${dateStr}-ORPH-${emp.id}`,
            roster_id: roster.id,
            conflict_date: dateStr,
            brand_id: empDayAsgs[0]?.brand_id || null,
            process_id: empDayAsgs[0]?.process_id || null,
            employee_id: emp.id,
            conflict_type:
              entry.status === 'LEAVE' || entry.status === 'COMP-OFF'
                ? 'assigned_on_leave'
                : 'mandatory_constraint_violated',
            severity: 'critical',
            explanation: `${emp.full_name} is marked ${entry.status} on ${formatDisplayDate(dateStr)} but still holds ${empDayAsgs.length} process assignment(s).`,
            suggested_resolution: 'Clear orphaned assignments on non-working days and reassign coverage.',
            suggested_backup_ids: [],
            status: 'open',
            resolved_at: null,
          });
        }
        continue;
      }

      // Check employee explicitly marked unavailable on this date
      const availCheck = availMap.get(emp.id);
      if (availCheck?.unavailable_dates?.includes(dateStr)) {
        conflicts.push({
          id: `CNF-${roster.id}-${dateStr}-UNAV-${emp.id}`,
          roster_id: roster.id,
          conflict_date: dateStr,
          brand_id: empDayAsgs[0]?.brand_id || null,
          process_id: empDayAsgs[0]?.process_id || null,
          employee_id: emp.id,
          conflict_type: 'mandatory_constraint_violated',
          severity: 'critical',
          explanation: `${emp.full_name} is marked unavailable on ${formatDisplayDate(dateStr)} but scheduled WORKING.`,
          suggested_resolution: 'Remove shift and assign an available backup specialist.',
          suggested_backup_ids: [],
          status: 'open',
          resolved_at: null,
        });
      }

      // Check if assigned to a process that does NOT operate on this date (closed Sunday / holiday)
      for (const asg of empDayAsgs) {
        const b = brandMap.get(asg.brand_id);
        const p = procMap.get(asg.process_id);
        if (!b || !p) continue;
        const reqInfo = isProcessRequiredOnDate(p, b, dateStr, data.operating_rules, data.public_holidays);
        if (!reqInfo.required) {
          conflicts.push({
            id: `CNF-${roster.id}-${dateStr}-NREQ-${emp.id}-${p.id}`,
            roster_id: roster.id,
            conflict_date: dateStr,
            brand_id: b.id,
            process_id: p.id,
            employee_id: emp.id,
            conflict_type: 'mandatory_constraint_violated',
            severity: 'warning',
            explanation: `${emp.full_name} is assigned to ${b.name} (${p.code}) on ${formatDisplayDate(dateStr)}, but the process is not required (${reqInfo.reason}).`,
            suggested_resolution: 'Remove unnecessary shift assignment or update the process operating calendar.',
            suggested_backup_ids: [],
            status: 'open',
            resolved_at: null,
          });
        }
      }

      // Inactive employee scheduled
      if (emp.employment_status === 'inactive') {
        conflicts.push({
          id: `CNF-${roster.id}-${dateStr}-INACT-${emp.id}`,
          roster_id: roster.id,
          conflict_date: dateStr,
          brand_id: empDayAsgs[0]?.brand_id || null,
          process_id: empDayAsgs[0]?.process_id || null,
          employee_id: emp.id,
          conflict_type: 'mandatory_constraint_violated',
          severity: 'critical',
          explanation: `${emp.full_name} is marked inactive but scheduled WORKING on ${formatDisplayDate(dateStr)}.`,
          suggested_resolution: 'Remove this shift and reassign coverage to an active employee.',
          suggested_backup_ids: [],
          status: 'open',
          resolved_at: null,
        });
      }

      // Assigned while on approved leave or comp-off
      const lv = getEmployeeLeaveOnDate(emp.id, dateStr, data.leave_requests);
      if (lv) {
        conflicts.push({
          id: `CNF-${roster.id}-${dateStr}-LV-${emp.id}`,
          roster_id: roster.id,
          conflict_date: dateStr,
          brand_id: empDayAsgs[0]?.brand_id || null,
          process_id: empDayAsgs[0]?.process_id || null,
          employee_id: emp.id,
          conflict_type: 'assigned_on_leave',
          severity: 'critical',
          explanation: `${emp.full_name} is scheduled WORKING on ${formatDisplayDate(dateStr)} during an approved ${lv.status === 'COMP-OFF' ? 'comp-off' : 'leave'} (${lv.leave.reason || 'Approved'}).`,
          suggested_resolution: `Update status to ${lv.status} and assign a backup for their brand/process coverage.`,
          suggested_backup_ids: [],
          status: 'open',
          resolved_at: null,
        });
      }

      // Assigned on weekly off (Warning for soft preference, Critical if hard constraint)
      const avail = availMap.get(emp.id);
      const off = isEmployeeOnWeeklyOff(emp, avail, dateStr);
      if (off.isWeeklyOff && !lv) {
        const firstBrand = empDayAsgs[0] ? brandMap.get(empDayAsgs[0].brand_id) : null;
        conflicts.push({
          id: `CNF-${roster.id}-${dateStr}-WO-${emp.id}`,
          roster_id: roster.id,
          conflict_date: dateStr,
          brand_id: empDayAsgs[0]?.brand_id || null,
          process_id: empDayAsgs[0]?.process_id || null,
          employee_id: emp.id,
          conflict_type: 'assigned_on_weekly_off',
          severity: off.isHardConstraint ? 'critical' : 'warning',
          explanation: `${emp.full_name}'s preferred weekly off (${off.offDayName}) was overridden on ${formatDisplayDate(dateStr)} to maintain mandatory coverage${firstBrand ? ` for ${firstBrand.name}` : ''}.`,
          suggested_resolution: 'Grant a comp-off or assign a cross-trained backup to honor the weekly off preference.',
          suggested_backup_ids: [],
          status: 'open',
          resolved_at: null,
        });
      }

      // Capacity exceeded check
      const brandIds = new Set(empDayAsgs.map((a) => a.brand_id));
      const procIds = new Set(empDayAsgs.map((a) => a.process_id));
      if (
        brandIds.size > (emp.max_brands_per_day || 2) ||
        procIds.size > (emp.max_processes_per_day || 3)
      ) {
        conflicts.push({
          id: `CNF-${roster.id}-${dateStr}-CAP-${emp.id}`,
          roster_id: roster.id,
          conflict_date: dateStr,
          brand_id: empDayAsgs[0]?.brand_id || null,
          process_id: empDayAsgs[0]?.process_id || null,
          employee_id: emp.id,
          conflict_type: 'capacity_exceeded',
          severity: 'warning',
          explanation: `${emp.full_name} is assigned ${brandIds.size} brand(s) and ${procIds.size} process(es) on ${formatDisplayDate(dateStr)}, exceeding configured capacity (${emp.max_brands_per_day} brands / ${emp.max_processes_per_day} processes).`,
          suggested_resolution: 'Redistribute secondary process duties to a pod teammate or backup specialist.',
          suggested_backup_ids: [],
          status: 'open',
          resolved_at: null,
        });
      }

      // Incompatible overlapping responsibilities
      const procList = [...procIds].map((pid) => procMap.get(pid)).filter(Boolean);
      for (let i = 0; i < procList.length; i++) {
        for (let j = i + 1; j < procList.length; j++) {
          const pA = procList[i];
          const pB = procList[j];
          if (
            (pA.incompatible_process_codes || []).includes(pB.code) ||
            (pB.incompatible_process_codes || []).includes(pA.code)
          ) {
            conflicts.push({
              id: `CNF-${roster.id}-${dateStr}-INC-${emp.id}-${pA.code}-${pB.code}`,
              roster_id: roster.id,
              conflict_date: dateStr,
              brand_id: pA.brand_id,
              process_id: pA.id,
              employee_id: emp.id,
              conflict_type: 'incompatible_overlap',
              severity: 'critical',
              explanation: `${emp.full_name} is assigned incompatible processes (${pA.code} & ${pB.code}) simultaneously on ${formatDisplayDate(dateStr)}.`,
              suggested_resolution: 'Separate incompatible process queues across two different employees.',
              suggested_backup_ids: [],
              status: 'open',
              resolved_at: null,
            });
          }
        }
      }
    }
  }

  // 3. Detect multi-brand cascade gaps (single employee leave impacting 2+ brands on same day)
  for (const [key, brandSet] of gapBrandsByEmpDate.entries()) {
    if (brandSet.size >= 2) {
      const [empId, dateStr] = key.split(':');
      const emp = empMap.get(empId);
      const bNames = [...brandSet].map((bid) => brandMap.get(bid)?.name || bid).join(', ');
      conflicts.push({
        id: `CNF-${roster.id}-${dateStr}-CAS-${empId}`,
        roster_id: roster.id,
        conflict_date: dateStr,
        brand_id: [...brandSet][0],
        process_id: null,
        employee_id: empId,
        conflict_type: 'multi_brand_cascade_gap',
        severity: 'critical',
        explanation: `${emp?.full_name || empId}'s unavailability on ${formatDisplayDate(dateStr)} created cascading coverage gaps across ${brandSet.size} brands: ${bNames}.`,
        suggested_resolution: 'Stagger backup assignments across pods so one specialist absence does not cascade.',
        suggested_backup_ids: [],
        status: 'open',
        resolved_at: null,
      });
    }
  }

  // Compute full-month coverage statistics (always derived from valid, unique WORKING assignments!)
  let totalRequiredSlots = 0;
  let totalCoveredSlots = 0;
  const brandCoverage = new Map();
  const entryStatusMap = new Map(entries.map((e) => [`${e.employee_id}:${e.entry_date}`, e.status]));

  for (const dateStr of allMonthDates) {
    const dayAsgs = entryAssignments.filter((a) => a.entry_date === dateStr);
    for (const proc of data.processes) {
      const brand = brandMap.get(proc.brand_id);
      if (!brand || !proc.is_active) continue;
      const req = isProcessRequiredOnDate(proc, brand, dateStr, data.operating_rules, data.public_holidays);
      if (!req.required) continue;
      const minStaff = getEffectiveMinStaffing(proc, brand, dateStr, data.coverage_requirements);
      if (minStaff <= 0) continue;

      const validEmpIds = new Set(
        dayAsgs
          .filter((a) => a.brand_id === brand.id && a.process_id === proc.id)
          .map((a) => a.employee_id)
          .filter((eid) => {
            const emp = empMap.get(eid);
            if (!emp || emp.employment_status === 'inactive') return false;
            const st = entryStatusMap.get(`${eid}:${dateStr}`);
            if (st && st !== 'WORKING') return false;
            if (getEmployeeLeaveOnDate(eid, dateStr, data.leave_requests)) return false;
            const av = availMap.get(eid);
            if (av?.unavailable_dates?.includes(dateStr)) return false;
            return true;
          })
      );
      const count = validEmpIds.size;
      const covered = Math.min(count, minStaff);
      totalRequiredSlots += minStaff;
      totalCoveredSlots += covered;

      const prev = brandCoverage.get(brand.id) || { required: 0, covered: 0 };
      prev.required += minStaff;
      prev.covered += covered;
      brandCoverage.set(brand.id, prev);
    }
  }

  const coveragePercent =
    totalRequiredSlots > 0 ? Math.round((totalCoveredSlots / totalRequiredSlots) * 1000) / 10 : 100;

  const brandsWithGaps = [...brandCoverage.entries()]
    .filter(([, v]) => v.covered < v.required)
    .map(([id]) => id);

  const stats = {
    totalRequiredSlots,
    totalCoveredSlots,
    coveragePercent,
    totalWorkingEntries: entries.filter((e) => e.status === 'WORKING').length,
    totalWeeklyOffEntries: entries.filter((e) => e.status === 'WEEKLY OFF').length,
    totalLeaveEntries: entries.filter((e) => e.status === 'LEAVE').length,
    totalCompOffEntries: entries.filter((e) => e.status === 'COMP-OFF').length,
    totalHolidayEntries: entries.filter((e) => e.status === 'PUBLIC HOLIDAY').length,
    totalNotRequiredEntries: entries.filter((e) => e.status === 'NOT REQUIRED').length,
    brandsWithGaps,
    criticalConflicts: conflicts.filter((c) => c.severity === 'critical').length,
    warningConflicts: conflicts.filter((c) => c.severity === 'warning').length,
  };

  // Sort conflicts: critical first, then date ascending
  const sevRank = { critical: 0, warning: 1, informational: 2 };
  conflicts.sort((a, b) => {
    if (sevRank[a.severity] !== sevRank[b.severity]) return sevRank[a.severity] - sevRank[b.severity];
    return a.conflict_date.localeCompare(b.conflict_date);
  });

  return { conflicts, stats };
}

/**
 * Incremental change revalidation — updates ONLY affected dates & employees without
 * rebuilding the entire monthly roster (Section 13 requirement).
 */
export function revalidateIncrementalChange({
  roster,
  entries,
  entryAssignments,
  existingConflicts,
  data,
  affectedDates,
  syncLeaveForEmployeeId = null,
}) {
  const affectedDateSet = new Set(affectedDates);

  // Clone only what we touch
  let updatedEntries = entries.map((e) => ({ ...e }));
  let updatedAssignments = [...entryAssignments];

  // If a leave/comp-off was approved/changed for one employee, update ONLY their affected entries
  if (syncLeaveForEmployeeId) {
    for (const dateStr of affectedDateSet) {
      const lv = getEmployeeLeaveOnDate(syncLeaveForEmployeeId, dateStr, data.leave_requests);
      const entryIdx = updatedEntries.findIndex(
        (e) => e.employee_id === syncLeaveForEmployeeId && e.entry_date === dateStr
      );
      if (entryIdx === -1) continue;

      if (lv) {
        updatedEntries[entryIdx] = {
          ...updatedEntries[entryIdx],
          status: lv.status,
          notes: lv.leave.reason || `Approved ${lv.status}`,
          is_manual_override: false,
        };
        // Remove daily process assignments for this employee on leave date (flagging gaps rather than double-booking)
        updatedAssignments = updatedAssignments.filter(
          (a) => !(a.employee_id === syncLeaveForEmployeeId && a.entry_date === dateStr)
        );
      } else if (['LEAVE', 'COMP-OFF'].includes(updatedEntries[entryIdx].status)) {
        // Leave was revoked/rejected — restore to honest non-leave availability status
        const emp = data.employees.find((e) => e.id === syncLeaveForEmployeeId);
        const avail = data.employee_availability.find((a) => a.employee_id === syncLeaveForEmployeeId);
        const off = emp ? isEmployeeOnWeeklyOff(emp, avail, dateStr) : { isWeeklyOff: false, offDayName: '' };
        updatedEntries[entryIdx] = {
          ...updatedEntries[entryIdx],
          status: off.isWeeklyOff ? 'WEEKLY OFF' : 'NOT REQUIRED',
          notes: off.isWeeklyOff
            ? `Scheduled weekly off (${off.offDayName})`
            : 'Leave revoked — regenerate or assign shifts if coverage is required',
          is_manual_override: false,
        };
      }
    }
  }

  // Revalidate ONLY the affected dates
  const { conflicts: dateConflicts, stats } = validateRoster({
    roster,
    entries: updatedEntries,
    entryAssignments: updatedAssignments,
    data,
    targetDates: [...affectedDateSet],
  });

  // Preserve conflicts on untouched dates!
  const untouchedConflicts = existingConflicts.filter(
    (c) => c.roster_id === roster.id && !affectedDateSet.has(c.conflict_date)
  );
  const mergedConflicts = [...untouchedConflicts, ...dateConflicts];

  const sevRank = { critical: 0, warning: 1, informational: 2 };
  mergedConflicts.sort((a, b) => {
    if (sevRank[a.severity] !== sevRank[b.severity]) return sevRank[a.severity] - sevRank[b.severity];
    return a.conflict_date.localeCompare(b.conflict_date);
  });

  const updatedRoster = {
    ...roster,
    status: mergedConflicts.some((c) => c.severity === 'critical') ? 'needs_review' : 'generated',
    summary_stats: {
      ...stats,
      criticalConflicts: mergedConflicts.filter((c) => c.severity === 'critical').length,
      warningConflicts: mergedConflicts.filter((c) => c.severity === 'warning').length,
    },
  };

  return {
    roster: updatedRoster,
    entries: updatedEntries,
    entryAssignments: updatedAssignments,
    conflicts: mergedConflicts,
    affectedConflicts: dateConflicts,
  };
}
