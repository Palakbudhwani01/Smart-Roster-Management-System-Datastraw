import React, { useMemo } from 'react';
import { Download, BarChart3, CheckCircle2, AlertTriangle, Users, CalendarOff } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { useData } from '../context/DataContext';
import { StatCard } from '../components/ui/Common';
import { PROCESS_CATALOG } from '../lib/constants';
import { csvEscape, formatMonthYear, getMonthDates } from '../lib/dateUtils';
import { isProcessRequiredOnDate } from '../engine/scheduler';

const PIE_COLORS = ['#10b981', '#94a3b8', '#f43f5e', '#f59e0b', '#6366f1', '#cbd5e1'];

export function ReportsPage() {
  const { db, activeRoster } = useData();

  const report = useMemo(() => {
    if (!db || !activeRoster) return null;
    const rId = activeRoster.id;
    const dates = getMonthDates(activeRoster.year, activeRoster.month);
    const entries = db.roster_entries.filter((e) => e.roster_id === rId);
    const asgs = db.roster_entry_assignments.filter((a) => a.roster_id === rId);
    const conflicts = db.scheduling_conflicts.filter((c) => c.roster_id === rId);

    // Employee workload distribution
    const employeeStats = db.employees
      .filter((e) => e.employment_status !== 'inactive')
      .map((emp) => {
        const empEntries = entries.filter((e) => e.employee_id === emp.id);
        return {
          id: emp.employee_code,
          name: emp.full_name.split(' ')[0],
          fullName: emp.full_name,
          working: empEntries.filter((e) => e.status === 'WORKING').length,
          weeklyOff: empEntries.filter((e) => e.status === 'WEEKLY OFF').length,
          leave: empEntries.filter((e) => e.status === 'LEAVE' || e.status === 'COMP-OFF').length,
          holiday: empEntries.filter((e) => e.status === 'PUBLIC HOLIDAY').length,
          notRequired: empEntries.filter((e) => e.status === 'NOT REQUIRED').length,
          shiftsAssigned: asgs.filter((a) => a.employee_id === emp.id).length,
        };
      });

    // Status breakdown pie
    const statusPie = [
      { name: 'Working', value: entries.filter((e) => e.status === 'WORKING').length },
      { name: 'Weekly Off', value: entries.filter((e) => e.status === 'WEEKLY OFF').length },
      { name: 'Leave', value: entries.filter((e) => e.status === 'LEAVE').length },
      { name: 'Comp-Off', value: entries.filter((e) => e.status === 'COMP-OFF').length },
      { name: 'Public Holiday', value: entries.filter((e) => e.status === 'PUBLIC HOLIDAY').length },
      { name: 'Not Required', value: entries.filter((e) => e.status === 'NOT REQUIRED').length },
    ].filter((s) => s.value > 0);

    // Brand coverage table (count unique valid WORKING employees)
    const entryStatusMap = new Map(entries.map((e) => [`${e.employee_id}:${e.entry_date}`, e.status]));
    const brandCoverage = db.brands.map((brand) => {
      const procs = db.processes.filter((p) => p.brand_id === brand.id && p.is_active);
      let req = 0;
      let cov = 0;
      for (const proc of procs) {
        for (const d of dates) {
          const info = isProcessRequiredOnDate(proc, brand, d, db.operating_rules, db.public_holidays);
          if (!info.required) continue;
          req += proc.min_staffing;
          const cnt = new Set(
            asgs
              .filter((a) => a.brand_id === brand.id && a.process_id === proc.id && a.entry_date === d)
              .map((a) => a.employee_id)
              .filter((eid) => entryStatusMap.get(`${eid}:${d}`) === 'WORKING')
          ).size;
          cov += Math.min(cnt, proc.min_staffing);
        }
      }
      const gapCount = conflicts.filter((c) => c.brand_id === brand.id && c.severity === 'critical').length;
      return {
        brand,
        req,
        cov,
        pct: req ? Math.round((cov / req) * 1000) / 10 : 100,
        gapCount,
      };
    });

    // Process coverage chart (unique valid WORKING employees)
    const processCoverage = Object.keys(PROCESS_CATALOG).map((code) => {
      const procs = db.processes.filter((p) => p.code === code && p.is_active);
      let req = 0;
      let cov = 0;
      for (const proc of procs) {
        const brand = db.brands.find((b) => b.id === proc.brand_id);
        if (!brand) continue;
        for (const d of dates) {
          const info = isProcessRequiredOnDate(proc, brand, d, db.operating_rules, db.public_holidays);
          if (!info.required) continue;
          req += proc.min_staffing;
          const cnt = new Set(
            asgs
              .filter((a) => a.brand_id === brand.id && a.process_id === proc.id && a.entry_date === d)
              .map((a) => a.employee_id)
              .filter((eid) => entryStatusMap.get(`${eid}:${d}`) === 'WORKING')
          ).size;
          cov += Math.min(cnt, proc.min_staffing);
        }
      }
      return {
        code,
        name: PROCESS_CATALOG[code].name,
        coveragePct: req ? Math.round((cov / req) * 1000) / 10 : 100,
        req,
        cov,
      };
    });

    const totalLeaveDays = entries.filter((e) => e.status === 'LEAVE' || e.status === 'COMP-OFF').length;
    const avgWorkDays = employeeStats.length
      ? Math.round((employeeStats.reduce((s, e) => s + e.working, 0) / employeeStats.length) * 10) / 10
      : 0;

    return {
      employeeStats,
      statusPie,
      brandCoverage,
      processCoverage,
      totalLeaveDays,
      avgWorkDays,
      coveragePercent: activeRoster.summary_stats?.coveragePercent ?? 0,
      unresolvedConflicts: conflicts.length,
    };
  }, [db, activeRoster]);

  const exportRosterCSV = () => {
    if (!db || !activeRoster) return;
    const header = ['Employee ID', 'Name', 'Pod', 'Date', 'Status', 'Brand', 'Process', 'Source'];
    const rows = [];
    for (const e of db.roster_entries.filter((x) => x.roster_id === activeRoster.id)) {
      const emp = db.employees.find((x) => x.id === e.employee_id);
      const pod = db.pods.find((p) => p.id === emp?.pod_id);
      const dayAsgs = db.roster_entry_assignments.filter(
        (a) => a.roster_id === activeRoster.id && a.employee_id === e.employee_id && a.entry_date === e.entry_date
      );
      if (dayAsgs.length === 0) {
        rows.push([e.employee_id, emp?.full_name || '', pod?.code || '', e.entry_date, e.status, '', '', ''].map(csvEscape).join(','));
      } else {
        for (const a of dayAsgs) {
          const b = db.brands.find((x) => x.id === a.brand_id);
          const p = db.processes.find((x) => x.id === a.process_id);
          rows.push([e.employee_id, emp?.full_name || '', pod?.code || '', e.entry_date, e.status, b?.name || '', p?.code || '', a.source].map(csvEscape).join(','));
        }
      }
    }
    const csv = [header.map(csvEscape).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rosterflow-detailed-${activeRoster.year}-${String(activeRoster.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSummaryCSV = () => {
    if (!report || !activeRoster) return;
    const header = ['Employee ID', 'Name', 'Working Days', 'Weekly Offs', 'Leave/Comp-Off', 'Public Holidays', 'Not Required', 'Total Process Shifts'];
    const rows = report.employeeStats.map((s) =>
      [s.id, s.fullName, s.working, s.weeklyOff, s.leave, s.holiday, s.notRequired, s.shiftsAssigned].map(csvEscape).join(',')
    );
    const csv = [header.map(csvEscape).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rosterflow-employee-summary-${activeRoster.year}-${String(activeRoster.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!db || !report) {
    return (
      <div className="card p-10 text-center text-sm text-slate-500">
        Generate a monthly roster first to inspect reports and analytics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Analytics for {formatMonthYear(activeRoster.year, activeRoster.month)}
          </h3>
          <p className="text-xs text-slate-500">All charts &amp; tables computed directly from persisted roster entries.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportSummaryCSV} className="btn-secondary text-xs">
            <Download className="w-4 h-4" /> Export Employee Summary CSV
          </button>
          <button onClick={exportRosterCSV} className="btn-primary text-xs">
            <Download className="w-4 h-4" /> Export Full Roster CSV
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Overall Coverage %" value={`${report.coveragePercent}%`} helper="Required SLA slots fulfilled" icon={CheckCircle2} tone="emerald" />
        <StatCard label="Avg Working Days / Emp" value={report.avgWorkDays} helper="Monthly workload fairness metric" icon={Users} tone="indigo" />
        <StatCard label="Total Leave / Comp-Off Days" value={report.totalLeaveDays} helper="Approved days off in roster" icon={CalendarOff} tone="amber" />
        <StatCard label="Unresolved Conflicts" value={report.unresolvedConflicts} helper="Critical + warning findings" icon={AlertTriangle} tone={report.unresolvedConflicts > 0 ? 'rose' : 'emerald'} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5 lg:col-span-2">
          <h4 className="text-sm font-semibold text-slate-900 mb-1">Employee Workload Distribution</h4>
          <p className="text-xs text-slate-500 mb-4">Working days vs weekly offs vs leaves per specialist</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.employeeStats} margin={{ top: 5, right: 10, left: -18, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: '#64748b' }} interval={0} angle={-45} textAnchor="end" />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                <Bar dataKey="working" stackId="a" fill="#10b981" name="Working" />
                <Bar dataKey="weeklyOff" stackId="a" fill="#94a3b8" name="Weekly Off" />
                <Bar dataKey="leave" stackId="a" fill="#f43f5e" name="Leave/CO" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h4 className="text-sm font-semibold text-slate-900 mb-1">Schedule Status Mix</h4>
          <p className="text-xs text-slate-500 mb-4">Share of employee-days across all statuses</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={report.statusPie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {report.statusPie.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Brand Coverage Table */}
      <div className="card p-5">
        <h4 className="text-sm font-semibold text-slate-900 mb-1">Process-Wise SLA Coverage (%)</h4>
        <p className="text-xs text-slate-500 mb-4">Fulfillment percentage across CS, ACC, NDR, RET &amp; OTH</p>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.processCoverage} margin={{ top: 5, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#4c4546' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#5e5e5e' }} axisLine={false} tickLine={false} unit="%" />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                formatter={(val) => [`${val}%`, 'Coverage']}
                labelFormatter={(label, payload) => payload?.[0]?.payload?.name || label}
              />
              <Bar dataKey="coveragePct" fill="#1f40cb" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-500" />
          <h4 className="text-sm font-semibold text-slate-900">Brand-Wise Coverage &amp; Risk Breakdown</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5">Brand</th>
                <th className="px-4 py-2.5">Model</th>
                <th className="px-4 py-2.5">Required Shifts</th>
                <th className="px-4 py-2.5">Covered Shifts</th>
                <th className="px-4 py-2.5">Coverage %</th>
                <th className="px-4 py-2.5">Critical Conflicts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.brandCoverage.map((row) => (
                <tr key={row.brand.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{row.brand.name}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {row.brand.staffing_model === 'single_resource' ? 'Single (1P)' : 'Multi (MP)'}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{row.req}</td>
                  <td className="px-4 py-2.5 tabular-nums">{row.cov}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.pct < 100 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                          style={{ width: `${Math.min(100, row.pct)}%` }}
                        />
                      </div>
                      <span className={`font-bold tabular-nums ${row.pct < 100 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {row.pct}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    {row.gapCount > 0 ? (
                      <span className="badge bg-rose-50 text-rose-700 ring-rose-200">{row.gapCount} open</span>
                    ) : (
                      <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-200">Clean</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
