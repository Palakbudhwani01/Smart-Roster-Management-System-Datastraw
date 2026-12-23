// ============================================================================
// RosterFlow — Grounded AI Operations Copilot
// - Uses optional server-side Supabase Edge Function (`ai-copilot`) when
//   VITE_ENABLE_REMOTE_LLM=true (Gemini LLM key stays strictly server-side!).
// - Falls back transparently to the live DB-grounded deterministic AI engine
//   so every query works accurately out of the box with zero external API keys.
// ============================================================================

import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { suggestBackupEmployees } from './scheduler.js';
import {
  buildAutoResolutionPlan,
  computePredictiveRiskReport,
  generateShiftHandoverDigest,
} from './aiResolver.js';
import { formatDisplayDate, formatMonthYear } from '../lib/dateUtils.js';

const ENABLE_REMOTE_LLM = import.meta.env.VITE_ENABLE_REMOTE_LLM === 'true';

function findBrandInQuery(q, brands) {
  const lower = q.toLowerCase();
  return (
    brands.find((b) => lower.includes(b.name.toLowerCase())) ||
    brands.find((b) => b.brand_code && new RegExp(`\\b${b.brand_code.toLowerCase()}\\b`).test(lower)) ||
    null
  );
}

function findProcessCodeInQuery(q) {
  const lower = q.toLowerCase();
  if (/\bcs\b|customer support/.test(lower)) return 'CS';
  if (/\bacc\b|abandoned cart/.test(lower)) return 'ACC';
  if (/\bndr\b|non-delivery/.test(lower)) return 'NDR';
  if (/\bret\b|retention/.test(lower)) return 'RET';
  if (/\both\b|warranty|other/.test(lower)) return 'OTH';
  return null;
}

function findDateInQuery(q, roster) {
  const iso = q.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const dayMonth = q.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s*(20\d{2})?\b/i);
  if (dayMonth) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const mIdx = months.indexOf(dayMonth[2].toLowerCase().slice(0, 3)) + 1;
    const d = String(Number(dayMonth[1])).padStart(2, '0');
    const y = dayMonth[3] || String(roster?.year || 2026);
    return `${y}-${String(mIdx).padStart(2, '0')}-${d}`;
  }
  if (roster) {
    return `${roster.year}-${String(roster.month).padStart(2, '0')}-01`;
  }
  return '2026-12-28';
}

function runLocalGroundedAssistant(query, data, roster) {
  const q = query.trim().toLowerCase();
  const rConfs = roster
    ? data.scheduling_conflicts.filter((c) => c.roster_id === roster.id)
    : [];
  const critConfs = rConfs.filter((c) => c.severity === 'critical');
  const monthLabel = roster ? formatMonthYear(roster.year, roster.month) : 'current period';

  // 1. Auto-resolve intent
  if (/auto[- ]?resolve|fix (all )?conflict|resolve (all )?conflict|solve conflict/.test(q)) {
    const brand = findBrandInQuery(q, data.brands);
    const plan = buildAutoResolutionPlan({
      roster,
      entries: roster ? data.roster_entries.filter((e) => e.roster_id === roster.id) : [],
      entryAssignments: roster ? data.roster_entry_assignments.filter((a) => a.roster_id === roster.id) : [],
      conflicts: rConfs,
      data,
      options: { brandId: brand?.id || 'all' },
    });

    return {
      mode: 'local_ai',
      title: 'AI Conflict Auto-Resolution Preview',
      text: `I analyzed **${plan.summary.totalTargeted} critical conflict(s)**${brand ? ` for **${brand.name}**` : ''} in **${monthLabel}** using safe constraint simulation (zero hard-constraint violations).\n\n- **${plan.actions.length}** safe fix action(s) ready\n- **${plan.summary.willResolveConflicts}** critical conflict(s) will be eliminated\n- **${plan.summary.needsHumanReview}** need human review\n- Projected SLA coverage: **${plan.summary.currentCoveragePct}% → ${plan.summary.projectedCoveragePct}%**`,
      actions: [
        { type: 'open_auto_resolve', label: 'Preview & Apply Auto-Resolve', brandId: brand?.id || 'all' },
        { type: 'navigate', label: 'Open Conflict Management', to: '/conflicts' },
      ],
    };
  }

  // 2. Who can cover <brand> <process> on <date>?
  if (/who can cover|backup|replacement|cover\b/.test(q)) {
    const brand = findBrandInQuery(q, data.brands) || (critConfs[0] ? data.brands.find((b) => b.id === critConfs[0].brand_id) : data.brands[0]);
    const procCode = findProcessCodeInQuery(q) || 'CS';
    const proc =
      data.processes.find((p) => p.brand_id === brand?.id && p.code === procCode) ||
      data.processes.find((p) => p.brand_id === brand?.id);
    const dateStr = findDateInQuery(q, roster);

    if (!brand || !proc) {
      return {
        mode: 'local_ai',
        title: 'Backup Search',
        text: 'Please mention a brand name (for example: *"Who can cover VelvetGlow Skincare CS on 28 Dec 2026?"*).',
        actions: [],
      };
    }

    const backups = suggestBackupEmployees({
      dateStr,
      brandId: brand.id,
      processId: proc.id,
      excludeEmployeeIds: [],
      data,
      entries: roster ? data.roster_entries.filter((e) => e.roster_id === roster.id) : [],
      entryAssignments: roster ? data.roster_entry_assignments.filter((a) => a.roster_id === roster.id) : [],
    });

    const lines = backups.length
      ? backups.slice(0, 5).map(
          (b, i) =>
            `${i + 1}. **${b.employee.full_name}** (Score **${b.score}**) — ${b.reasons.slice(0, 3).join(' · ')}`
        )
      : ['No eligible backup available without violating approved leaves or hard weekly offs.'];

    return {
      mode: 'local_ai',
      title: `Top Backup Matches — ${brand.name} (${proc.code})`,
      text: `Evaluated all active specialists for **${brand.name} — ${proc.name}** on **${formatDisplayDate(dateStr)}**:\n\n${lines.join('\n')}`,
      actions: [
        { type: 'open_auto_resolve', label: `Auto-Resolve ${brand.name}`, brandId: brand.id },
      ],
    };
  }

  // 3. Handover digest / summary
  if (/handover|digest|slack|email summary|shift summary/.test(q)) {
    const digest = generateShiftHandoverDigest(data, roster);
    return {
      mode: 'local_ai',
      title: 'Shift Handover Digest',
      text: digest,
      copyText: digest.replace(/\*\*/g, ''),
      actions: [{ type: 'copy_text', label: 'Copy Digest' }],
    };
  }

  // 4. Risk / vulnerable / pending leave impact
  if (/risk|vulnerab|single[- ]resource|pending leave|forecast|predict/.test(q)) {
    const risk = computePredictiveRiskReport(data, roster);
    const leaveLines = risk.pendingLeaveRisks.length
      ? risk.pendingLeaveRisks.slice(0, 5).map(
          (p) =>
            `- **${p.employee?.full_name || p.leave.employee_id}** (${formatDisplayDate(p.leave.start_date)}): ${
              p.newGapCount > 0
                ? `would cause **${p.newGapCount} critical gap(s)** on ${p.affectedBrands.join(', ')}`
                : 'safe — remaining staff can cover'
            }`
        )
      : ['- No pending leaves affecting the active roster month.'];

    const spbLines = risk.singlePointBrands.slice(0, 5).map(
      (b) => `- **${b.brand.name}** (${b.riskLevel.toUpperCase()}) — primary: ${b.primaryNames.join(', ') || 'None'}, 0 backups`
    );

    return {
      mode: 'local_ai',
      title: 'Predictive Coverage Risk Forecast',
      text: `**Pending Leave Simulation (${monthLabel}):**\n${leaveLines.join('\n')}\n\n**Single-Resource Exposure (${risk.singlePointBrands.length} brand(s) without backups):**\n${spbLines.join('\n') || '- All single-resource brands have backups.'}`,
      actions: [
        { type: 'navigate', label: 'Review Pending Leaves', to: '/availability' },
        { type: 'open_auto_resolve', label: 'Auto-Resolve Active Gaps', brandId: 'all' },
      ],
    };
  }

  // 5. Workload / busiest / fairness
  if (/workload|busiest|overwork|fair|most shifts|hours/.test(q)) {
    if (!roster) {
      return { mode: 'local_ai', title: 'Workload Analysis', text: 'Generate a monthly roster first to compute workload balance.', actions: [] };
    }
    const rEntries = data.roster_entries.filter((e) => e.roster_id === roster.id);
    const rAsgs = data.roster_entry_assignments.filter((a) => a.roster_id === roster.id);
    const load = data.employees
      .filter((e) => e.employment_status !== 'inactive')
      .map((emp) => ({
        name: emp.full_name,
        days: rEntries.filter((e) => e.employee_id === emp.id && e.status === 'WORKING').length,
        shifts: rAsgs.filter((a) => a.employee_id === emp.id).length,
      }))
      .sort((a, b) => b.shifts - a.shifts);

    const top = load.slice(0, 5).map((x, i) => `${i + 1}. **${x.name}** — ${x.days} working days · ${x.shifts} process shifts`);
    const avg = load.length ? (load.reduce((s, x) => s + x.days, 0) / load.length).toFixed(1) : 0;

    return {
      mode: 'local_ai',
      title: `Workload Fairness — ${monthLabel}`,
      text: `Average working days per active specialist: **${avg} days**.\n\n**Highest Load Specialists:**\n${top.join('\n')}`,
      actions: [{ type: 'navigate', label: 'Open Reports & CSV Export', to: '/reports' }],
    };
  }

  // 6. Why conflicts / analyze conflicts (default rich answer!)
  const risk = computePredictiveRiskReport(data, roster);
  const hotspotText = risk.hotspots.length
    ? risk.hotspots.map((h) => `- **${h.brandName} (${h.processCode})**: ${h.count} critical gap(s)`).join('\n')
    : '- Zero critical coverage gaps right now!';

  return {
    mode: 'local_ai',
    title: `Live Operations Snapshot — ${monthLabel}`,
    text: `Roster SLA coverage is **${roster?.summary_stats?.coveragePercent ?? 0}%** with **${critConfs.length} critical** and **${rConfs.length - critConfs.length} warning** conflict(s) across **${data.employees.length} employees** and **${data.brands.length} brands**.\n\n**Top Conflict Hotspots:**\n${hotspotText}\n\nTry asking: *"Auto-resolve conflicts"*, *"Who can cover VelvetGlow CS on 28 Dec?"*, *"Show pending leave risks"*, or *"Generate handover digest"*.`,
    actions:
      critConfs.length > 0
        ? [
            { type: 'open_auto_resolve', label: `Auto-Resolve ${critConfs.length} Critical Conflict(s)`, brandId: 'all' },
            { type: 'navigate', label: 'Open Conflict Management', to: '/conflicts' },
          ]
        : [{ type: 'navigate', label: 'Open Monthly Roster', to: '/roster' }],
  };
}

/**
 * Main Copilot entry point: calls secure server-side Gemini Edge Function when enabled,
 * otherwise uses live DB-grounded local AI tools transparently.
 */
export async function askAICopilot(query, data, roster) {
  if (ENABLE_REMOTE_LLM && isSupabaseConfigured && supabase && roster) {
    try {
      const risk = computePredictiveRiskReport(data, roster);
      const contextSummary = {
        rosterMonth: formatMonthYear(roster.year, roster.month),
        stats: roster.summary_stats,
        totalEmployees: data.employees.length,
        totalBrands: data.brands.length,
        hotspots: risk.hotspots,
        pendingLeaveRisks: risk.pendingLeaveRisks.slice(0, 6).map((p) => ({
          employee: p.employee?.full_name,
          date: p.leave.start_date,
          newGapCount: p.newGapCount,
          affectedBrands: p.affectedBrands,
        })),
        singlePointBrands: risk.singlePointBrands.slice(0, 8).map((b) => ({
          brand: b.brand.name,
          risk: b.riskLevel,
          primary: b.primaryNames,
        })),
      };

      const { data: resp, error } = await supabase.functions.invoke('ai-copilot', {
        body: { query, context: contextSummary },
      });

      if (!error && resp?.answer) {
        return {
          mode: 'remote_llm',
          title: 'RosterFlow Gemini Copilot',
          text: resp.answer,
          actions: [
            { type: 'open_auto_resolve', label: 'Preview Auto-Resolve Plan', brandId: 'all' },
          ],
        };
      }
    } catch (err) {
      console.warn('Remote LLM unavailable, using grounded local AI engine:', err);
    }
  }

  return runLocalGroundedAssistant(query, data, roster);
}
