// ============================================================================
// RosterFlow — Deterministic AI Conflict Auto-Resolver & Risk Intelligence
// Pure JS module — proposes safe, constraint-verified fixes WITHOUT overriding
// hard constraints (approved leaves, comp-offs, inactive staff, hard offs, or
// incompatible process overlaps). Every applied plan is revalidated live.
// ============================================================================

import {
  getEmployeeLeaveOnDate,
  isEmployeeOnWeeklyOff,
  isProcessRequiredOnDate,
  validateRoster,
  revalidateIncrementalChange,
} from './scheduler.js';
import { formatDisplayDate, formatMonthYear, expandDateRange } from '../lib/dateUtils.js';

function hasIncompatibleCode(existingProcIds, targetProc, procMap) {
  const tCodes = targetProc.incompatible_process_codes || [];
  for (const pid of existingProcIds) {
    const other = procMap.get(pid);
    if (!other) continue;
    if (tCodes.includes(other.code)) return true;
    if ((other.incompatible_process_codes || []).includes(targetProc.code)) return true;
  }
  return false;
}

/**
 * Picks the highest-scoring eligible backup candidate using simulated in-memory
 * assignments so multiple simultaneous fixes NEVER double-book the same person.
 */
function pickBestSimulatedBackup({
  dateStr,
  brand,
  process,
  excludeIds,
  data,
  simAssignmentsByEmpDate,
  availMap,
  procMap,
  allowSoftWeeklyOffOverride,
  allowCapacityStretch,
  prioritizeSamePod,
}) {
  const candidates = [];

  for (const emp of data.employees) {
    if (emp.employment_status === 'inactive') continue;
    if (excludeIds.has(emp.id)) continue;

    // Hard exclusions: leave, comp-off, explicit unavailable date
    if (getEmployeeLeaveOnDate(emp.id, dateStr, data.leave_requests)) continue;
    const avail = availMap.get(emp.id);
    if (avail?.unavailable_dates?.includes(dateStr)) continue;

    const key = `${emp.id}:${dateStr}`;
    const dayAsgs = simAssignmentsByEmpDate.get(key) || [];

    // Already assigned to this exact brand/process today
    if (dayAsgs.some((a) => a.brand_id === brand.id && a.process_id === process.id)) continue;

    // Incompatible overlap check
    if (hasIncompatibleCode(dayAsgs.map((a) => a.process_id), process, procMap)) continue;

    // Weekly off check
    const offInfo = isEmployeeOnWeeklyOff(emp, avail, dateStr);
    if (offInfo.isWeeklyOff) {
      if (offInfo.isHardConstraint || !allowSoftWeeklyOffOverride) continue;
    }

    // Capacity check
    const dayBrands = new Set(dayAsgs.map((a) => a.brand_id));
    const dayProcs = new Set(dayAsgs.map((a) => a.process_id));
    const nextBrandCount = dayBrands.has(brand.id) ? dayBrands.size : dayBrands.size + 1;
    const nextProcCount = dayProcs.size + 1;
    const exceedsCapacity =
      nextBrandCount > (emp.max_brands_per_day || 2) ||
      nextProcCount > (emp.max_processes_per_day || 3);
    if (exceedsCapacity && !allowCapacityStretch) continue;

    // Weighted multi-factor scoring
    const mapped = data.employee_assignments.find(
      (a) => a.is_active && a.employee_id === emp.id && a.brand_id === brand.id && a.process_id === process.id
    );
    const sameBrand = data.employee_assignments.some(
      (a) => a.is_active && a.employee_id === emp.id && a.brand_id === brand.id
    );
    const samePod = emp.pod_id === brand.pod_id;
    const hasSkill = (emp.skills || []).includes(process.code);

    let score = 0;
    const reasons = [];

    if (mapped) {
      score += mapped.assignment_role === 'primary' ? 55 : mapped.assignment_role === 'secondary' ? 45 : 40;
      reasons.push(`Mapped ${mapped.assignment_role}`);
    } else if (sameBrand) {
      score += 30;
      reasons.push('Knows brand');
    }

    if (samePod) {
      score += prioritizeSamePod ? 30 : 12;
      reasons.push('Same pod');
    }

    if (hasSkill) {
      score += 22;
      reasons.push(`Trained in ${process.code}`);
    }

    if (emp.designation?.toLowerCase().includes('backup')) {
      score += 14;
      reasons.push('Backup specialist');
    } else if (emp.is_pod_lead) {
      score += 8;
      reasons.push('Pod Lead');
    }

    if (dayAsgs.length === 0 && !offInfo.isWeeklyOff) {
      score += 20;
      reasons.push('Zero load today');
    } else {
      score -= dayAsgs.length * 6;
    }

    if (!exceedsCapacity) {
      score += 12;
      reasons.push('Within capacity');
    } else {
      score -= 22;
      reasons.push('Capacity stretch');
    }

    if (offInfo.isWeeklyOff) {
      score -= 26;
      reasons.push(`Soft WO override (${offInfo.offDayName})`);
    }

    if (emp.employment_status === 'on_notice') {
      score -= 10;
      reasons.push('On notice');
    }

    // Require minimum fitness (either mapped, same brand, same pod, or has required skill)
    if (mapped || sameBrand || samePod || hasSkill) {
      candidates.push({
        employee: emp,
        score,
        reasons,
        isWeeklyOffOverride: offInfo.isWeeklyOff,
        offDayName: offInfo.offDayName,
        exceedsCapacity,
      });
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.employee.id.localeCompare(b.employee.id);
  });

  return candidates[0] || null;
}

/**
 * Generates a previewable, simulation-verified auto-resolution plan for open conflicts.
 * Never mutates the database until the manager confirms & applies.
 */
export function buildAutoResolutionPlan({
  roster,
  entries,
  entryAssignments,
  conflicts,
  data,
  options = {},
}) {
  const {
    allowSoftWeeklyOffOverride = false,
    allowCapacityStretch = false,
    prioritizeSamePod = true,
    brandId = 'all',
    conflictIds = null,
  } = options;

  if (!roster) {
    return {
      actions: [],
      unresolved: [],
      summary: {
        totalTargeted: 0,
        willResolveConflicts: 0,
        needsHumanReview: 0,
        currentCoveragePct: 0,
        projectedCoveragePct: 0,
        currentCritical: 0,
        projectedCritical: 0,
        projectedWarning: 0,
      },
    };
  }

  const brandMap = new Map(data.brands.map((b) => [b.id, b]));
  const procMap = new Map(data.processes.map((p) => [p.id, p]));
  const empMap = new Map(data.employees.map((e) => [e.id, e]));
  const availMap = new Map(data.employee_availability.map((a) => [a.employee_id, a]));

  // Clone simulated state so we can compute exact projected post-fix coverage & conflicts
  const simEntries = entries.map((e) => ({ ...e }));
  let simAssignments = entryAssignments.map((a) => ({ ...a }));
  const simAssignmentsByEmpDate = new Map();
  for (const a of simAssignments) {
    const k = `${a.employee_id}:${a.entry_date}`;
    if (!simAssignmentsByEmpDate.has(k)) simAssignmentsByEmpDate.set(k, []);
    simAssignmentsByEmpDate.get(k).push(a);
  }

  const idFilter = conflictIds ? new Set(conflictIds) : null;
  const targetConflicts = conflicts
    .filter((c) => c.roster_id === roster.id && c.severity === 'critical')
    .filter((c) => brandId === 'all' || c.brand_id === brandId)
    .filter((c) => !idFilter || idFilter.has(c.id))
    .sort((a, b) => a.conflict_date.localeCompare(b.conflict_date));

  const actions = [];
  const unresolved = [];
  let actionSeq = 1;

  for (const c of targetConflicts) {
    // 1. Handle employee scheduled while on approved leave/comp-off
    if (c.conflict_type === 'assigned_on_leave' && c.employee_id) {
      const lv = getEmployeeLeaveOnDate(c.employee_id, c.conflict_date, data.leave_requests);
      const emp = empMap.get(c.employee_id);
      if (lv) {
        const key = `${c.employee_id}:${c.conflict_date}`;
        const displaced = [...(simAssignmentsByEmpDate.get(key) || [])];

        // Update simulated entry & clear displaced assignments
        const entIdx = simEntries.findIndex(
          (e) => e.employee_id === c.employee_id && e.entry_date === c.conflict_date
        );
        if (entIdx !== -1) simEntries[entIdx].status = lv.status;
        simAssignments = simAssignments.filter(
          (a) => !(a.employee_id === c.employee_id && a.entry_date === c.conflict_date)
        );
        simAssignmentsByEmpDate.set(key, []);

        actions.push({
          id: `PLAN-${actionSeq++}`,
          conflictId: c.id,
          conflictType: c.conflict_type,
          actionType: 'clear_leave_assignment',
          dateStr: c.conflict_date,
          brandId: c.brand_id,
          brandName: brandMap.get(c.brand_id)?.name || '—',
          processId: c.process_id,
          processCode: procMap.get(c.process_id)?.code || '—',
          employeeId: c.employee_id,
          employeeName: emp?.full_name || c.employee_id,
          newStatus: lv.status,
          score: 100,
          reasons: [`Respects approved ${lv.status === 'COMP-OFF' ? 'comp-off' : 'leave'}`, 'Clears shift conflict'],
          isWeeklyOffOverride: false,
          exceedsCapacity: false,
          displacedCount: displaced.length,
        });
        continue;
      }
    }

    // 2. Handle coverage gaps (no_employee_available / insufficient_staffing)
    if (['no_employee_available', 'insufficient_staffing'].includes(c.conflict_type)) {
      const brand = brandMap.get(c.brand_id);
      const proc = procMap.get(c.process_id);
      if (!brand || !proc) {
        unresolved.push({
          conflictId: c.id,
          dateStr: c.conflict_date,
          brandName: c.brand_id || 'Unknown',
          processCode: c.process_id || '—',
          reason: 'Referenced brand or process no longer exists.',
          suggestion: 'Revalidate the roster.',
        });
        continue;
      }

      const existingIds = new Set(
        simAssignments
          .filter(
            (a) =>
              a.entry_date === c.conflict_date &&
              a.brand_id === brand.id &&
              a.process_id === proc.id
          )
          .map((a) => a.employee_id)
      );
      const needed = Math.max(0, (proc.min_staffing || 1) - existingIds.size);

      if (needed === 0) continue; // Already fixed by an earlier simulated action

      let filled = 0;
      for (let slot = 0; slot < needed; slot++) {
        const best = pickBestSimulatedBackup({
          dateStr: c.conflict_date,
          brand,
          process: proc,
          excludeIds: existingIds,
          data,
          simAssignmentsByEmpDate,
          availMap,
          procMap,
          allowSoftWeeklyOffOverride,
          allowCapacityStretch,
          prioritizeSamePod,
        });

        if (!best) break;

        const bEmp = best.employee;
        existingIds.add(bEmp.id);
        const k = `${bEmp.id}:${c.conflict_date}`;
        const entIdx = simEntries.findIndex(
          (e) => e.employee_id === bEmp.id && e.entry_date === c.conflict_date
        );
        const entryId =
          entIdx !== -1
            ? simEntries[entIdx].id
            : `ENT-${roster.id}-${bEmp.id}-${c.conflict_date}`;
        if (entIdx !== -1) {
          simEntries[entIdx].status = 'WORKING';
        } else {
          simEntries.push({
            id: entryId,
            roster_id: roster.id,
            employee_id: bEmp.id,
            entry_date: c.conflict_date,
            status: 'WORKING',
            is_manual_override: true,
            override_reason: 'AI Auto-Resolve backup assignment',
            notes: '',
          });
        }

        const newAsg = {
          id: `REA-${roster.id}-${bEmp.id}-${c.conflict_date}-${proc.id}`,
          roster_entry_id: entryId,
          roster_id: roster.id,
          employee_id: bEmp.id,
          entry_date: c.conflict_date,
          brand_id: brand.id,
          process_id: proc.id,
          source: 'backup',
        };
        simAssignments.push(newAsg);
        if (!simAssignmentsByEmpDate.has(k)) simAssignmentsByEmpDate.set(k, []);
        simAssignmentsByEmpDate.get(k).push(newAsg);

        actions.push({
          id: `PLAN-${actionSeq++}`,
          conflictId: c.id,
          conflictType: c.conflict_type,
          actionType: 'assign_backup',
          dateStr: c.conflict_date,
          brandId: brand.id,
          brandName: brand.name,
          processId: proc.id,
          processCode: proc.code,
          employeeId: bEmp.id,
          employeeName: bEmp.full_name,
          newStatus: 'WORKING',
          score: best.score,
          reasons: best.reasons,
          isWeeklyOffOverride: best.isWeeklyOffOverride,
          exceedsCapacity: best.exceedsCapacity,
        });
        filled++;
      }

      if (filled < needed) {
        unresolved.push({
          conflictId: c.id,
          dateStr: c.conflict_date,
          brandName: brand.name,
          processCode: proc.code,
          reason: `Still short ${needed - filled} staff after exhausting safe candidates.`,
          suggestion: !allowCapacityStretch || !allowSoftWeeklyOffOverride
            ? 'Try enabling Capacity Stretch or Soft Weekly-Off Override in the options above, or add a cross-trained specialist.'
            : 'Lower min_staffing or hire/map an additional eligible employee to this process.',
        });
      }
      continue;
    }

    // 3. Other critical conflicts (cascade alerts, hard violations) require human review or clear automatically once gaps fix
    if (c.conflict_type !== 'multi_brand_cascade_gap') {
      unresolved.push({
        conflictId: c.id,
        dateStr: c.conflict_date,
        brandName: brandMap.get(c.brand_id)?.name || '—',
        processCode: procMap.get(c.process_id)?.code || '—',
        reason: c.explanation,
        suggestion: c.suggested_resolution || 'Review manually in Conflict Management.',
      });
    }
  }

  // Validate projected simulated roster to report TRUE projected metrics!
  const beforeValidation = validateRoster({
    roster,
    entries,
    entryAssignments,
    data,
  });
  const afterValidation = validateRoster({
    roster,
    entries: simEntries,
    entryAssignments: simAssignments,
    data,
  });

  return {
    actions,
    unresolved,
    summary: {
      totalTargeted: targetConflicts.length,
      willResolveConflicts: Math.max(
        0,
        beforeValidation.stats.criticalConflicts - afterValidation.stats.criticalConflicts
      ),
      needsHumanReview: unresolved.length,
      currentCoveragePct: beforeValidation.stats.coveragePercent,
      projectedCoveragePct: afterValidation.stats.coveragePercent,
      currentCritical: beforeValidation.stats.criticalConflicts,
      projectedCritical: afterValidation.stats.criticalConflicts,
      projectedWarning: afterValidation.stats.warningConflicts,
    },
  };
}

/**
 * Predictive Risk Intelligence — surfaces single-resource exposure, multi-brand
 * cascade risk, and simulates pending leaves BEFORE approval.
 */
export function computePredictiveRiskReport(data, roster) {
  if (!data) {
    return {
      singlePointBrands: [],
      cascadeEmployees: [],
      pendingLeaveRisks: [],
      hotspots: [],
    };
  }

  const empMap = new Map(data.employees.map((e) => [e.id, e]));
  const brandMap = new Map(data.brands.map((b) => [b.id, b]));
  const procMap = new Map(data.processes.map((p) => [p.id, p]));

  // 1. Single-resource brands with zero backup mapped
  const singlePointBrands = data.brands
    .filter((b) => b.is_active && b.staffing_model === 'single_resource')
    .map((brand) => {
      const asgs = data.employee_assignments.filter((a) => a.is_active && a.brand_id === brand.id);
      const primaryIds = [...new Set(asgs.filter((a) => a.assignment_role === 'primary').map((a) => a.employee_id))];
      const backupIds = [...new Set(asgs.filter((a) => a.assignment_role === 'backup').map((a) => a.employee_id))];
      const procs = data.processes.filter((p) => p.brand_id === brand.id && p.is_active);
      const has365 = data.operating_rules.some(
        (r) => r.brand_id === brand.id && r.sunday_rule === 'working'
      );
      return {
        brand,
        primaryNames: primaryIds.map((id) => empMap.get(id)?.full_name || id),
        backupCount: backupIds.length,
        processCount: procs.length,
        has365,
        riskLevel:
          backupIds.length === 0 && has365
            ? 'high'
            : backupIds.length === 0
            ? 'medium'
            : 'low',
      };
    })
    .filter((x) => x.riskLevel !== 'low')
    .sort((a, b) => (a.riskLevel === 'high' ? -1 : b.riskLevel === 'high' ? 1 : 0));

  // 2. Multi-brand cascade employees (primary across 2+ brands)
  const cascadeEmployees = data.employees
    .filter((e) => e.employment_status !== 'inactive')
    .map((emp) => {
      const primaryBrands = [
        ...new Set(
          data.employee_assignments
            .filter((a) => a.is_active && a.employee_id === emp.id && a.assignment_role === 'primary')
            .map((a) => a.brand_id)
        ),
      ];
      return {
        employee: emp,
        brandNames: primaryBrands.map((bid) => brandMap.get(bid)?.name || bid),
        brandCount: primaryBrands.length,
      };
    })
    .filter((x) => x.brandCount >= 2)
    .sort((a, b) => b.brandCount - a.brandCount);

  // 3. Simulate EVERY pending leave against active roster (zero mutation!)
  const pendingLeaveRisks = [];
  if (roster) {
    const rEntries = data.roster_entries.filter((e) => e.roster_id === roster.id);
    const rAsgs = data.roster_entry_assignments.filter((a) => a.roster_id === roster.id);
    const rConfs = data.scheduling_conflicts.filter((c) => c.roster_id === roster.id);
    const ym = `${roster.year}-${String(roster.month).padStart(2, '0')}`;

    for (const lv of data.leave_requests.filter((l) => l.status === 'pending')) {
      const dates = expandDateRange(lv.start_date, lv.end_date).filter((d) => d.startsWith(ym));
      if (dates.length === 0) continue;
      const simData = {
        ...data,
        leave_requests: data.leave_requests.map((l) =>
          l.id === lv.id ? { ...l, status: 'approved' } : l
        ),
      };
      const reval = revalidateIncrementalChange({
        roster,
        entries: rEntries,
        entryAssignments: rAsgs,
        existingConflicts: rConfs,
        data: simData,
        affectedDates: dates,
        syncLeaveForEmployeeId: lv.employee_id,
      });
      const existingIds = new Set(rConfs.map((c) => c.id));
      const newGaps = reval.affectedConflicts.filter(
        (c) => c.severity === 'critical' && !existingIds.has(c.id)
      );
      pendingLeaveRisks.push({
        leave: lv,
        employee: empMap.get(lv.employee_id),
        newGapCount: newGaps.length,
        affectedBrands: [...new Set(newGaps.map((g) => brandMap.get(g.brand_id)?.name).filter(Boolean))],
      });
    }
    pendingLeaveRisks.sort((a, b) => b.newGapCount - a.newGapCount);
  }

  // 4. Recurring conflict hotspots by brand/process
  const hotspotMap = new Map();
  if (roster) {
    for (const c of data.scheduling_conflicts.filter(
      (x) => x.roster_id === roster.id && x.severity === 'critical'
    )) {
      const key = `${c.brand_id}:${c.process_id || 'all'}`;
      const prev = hotspotMap.get(key) || {
        brandName: brandMap.get(c.brand_id)?.name || 'Unknown',
        processCode: procMap.get(c.process_id)?.code || '—',
        brandId: c.brand_id,
        count: 0,
      };
      prev.count++;
      hotspotMap.set(key, prev);
    }
  }
  const hotspots = [...hotspotMap.values()].sort((a, b) => b.count - a.count).slice(0, 6);

  return { singlePointBrands, cascadeEmployees, pendingLeaveRisks, hotspots };
}

/**
 * Generates an executive shift-handover digest for Pod Leads (ready to copy to Slack/Email).
 */
export function generateShiftHandoverDigest(data, roster) {
  if (!data || !roster) {
    return 'No active roster found. Generate a monthly roster first to create a handover digest.';
  }
  const monthLabel = formatMonthYear(roster.year, roster.month);
  const rConfs = data.scheduling_conflicts.filter((c) => c.roster_id === roster.id);
  const crit = rConfs.filter((c) => c.severity === 'critical');
  const warn = rConfs.filter((c) => c.severity === 'warning');
  const pending = data.leave_requests.filter((l) => l.status === 'pending');
  const risk = computePredictiveRiskReport(data, roster);

  const lines = [
    `📋 **RosterFlow Operations Digest — ${monthLabel}**`,
    `Coverage SLA: **${roster.summary_stats?.coveragePercent ?? 0}%** (${roster.summary_stats?.totalCoveredSlots ?? 0}/${roster.summary_stats?.totalRequiredSlots ?? 0} shifts)`,
    `Open Conflicts: **${crit.length} Critical** · **${warn.length} Warning**`,
    `Pending Leave/Comp-Off Requests: **${pending.length}**`,
    '',
  ];

  if (risk.hotspots.length > 0) {
    lines.push('**Top Coverage Hotspots:**');
    for (const h of risk.hotspots.slice(0, 4)) {
      lines.push(`- ${h.brandName} (${h.processCode}): ${h.count} critical gap(s)`);
    }
    lines.push('');
  }

  if (risk.pendingLeaveRisks.length > 0) {
    lines.push('**Pending Leave Impact Forecast:**');
    for (const p of risk.pendingLeaveRisks.slice(0, 4)) {
      lines.push(
        `- ${p.employee?.full_name || p.leave.employee_id} (${formatDisplayDate(p.leave.start_date)}): ${
          p.newGapCount > 0
            ? `⚠️ would trigger ${p.newGapCount} new gap(s) on ${p.affectedBrands.join(', ')}`
            : '✅ covered safely by existing team'
        }`
      );
    }
    lines.push('');
  }

  if (risk.singlePointBrands.length > 0) {
    lines.push(
      `**Single-Resource Risk:** ${risk.singlePointBrands.length} brand(s) have zero backup specialist mapped (top: ${risk.singlePointBrands
        .slice(0, 3)
        .map((b) => b.brand.name)
        .join(', ')}).`
    );
  }

  // Upcoming holiday reminder
  const ym = `${roster.year}-${String(roster.month).padStart(2, '0')}`;
  const monthHolidays = data.public_holidays.filter((h) => h.holiday_date.startsWith(ym));
  if (monthHolidays.length > 0) {
    lines.push(
      '',
      '**Upcoming Holidays:** ' +
        monthHolidays.map((h) => `${h.name} (${formatDisplayDate(h.holiday_date)})`).join(', ')
    );
  }

  return lines.join('\n');
}

// Re-export helper for convenient AI Copilot checks
export { isProcessRequiredOnDate };
