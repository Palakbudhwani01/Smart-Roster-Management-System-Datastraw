import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Store,
  Network,
  Workflow,
  UserCheck,
  UserMinus,
  Clock,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  CalendarRange,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { useData } from '../context/DataContext';
import { StatCard, StatusBadge } from '../components/ui/Common';
import {
  DEFAULT_REFERENCE_DATE,
  PROCESS_CATALOG,
  SEVERITY_STYLES,
} from '../lib/constants';
import {
  formatDisplayDate,
  formatMonthYear,
  formatRelativeTime,
} from '../lib/dateUtils';

export function DashboardPage() {
  const { db, activeRoster, isSupabaseConfigured, seedRemoteSupabase } = useData();
  const navigate = useNavigate();

  const metrics = useMemo(() => {
    if (!db) return null;
    const activeEmployees = db.employees.filter((e) => e.employment_status !== 'inactive');
    const activeBrands = db.brands.filter((b) => b.is_active);
    const singleBrands = activeBrands.filter((b) => b.staffing_model === 'single_resource');
    const activeProcesses = db.processes.filter((p) => p.is_active);

    const ymPrefix = activeRoster
      ? `${activeRoster.year}-${String(activeRoster.month).padStart(2, '0')}`
      : DEFAULT_REFERENCE_DATE.slice(0, 7);
    const refDate = DEFAULT_REFERENCE_DATE.startsWith(ymPrefix)
      ? DEFAULT_REFERENCE_DATE
      : `${ymPrefix}-01`;
    const rId = activeRoster?.id;
    const rEntries = (db.roster_entries || []).filter((e) => e.roster_id === rId);
    const todayEntries = rEntries.filter((e) => e.entry_date === refDate);

    const workingToday = todayEntries.filter((e) => e.status === 'WORKING').length;
    const onLeaveToday = todayEntries.filter((e) => e.status === 'LEAVE' || e.status === 'COMP-OFF').length;
    const pendingLeaves = db.leave_requests.filter((l) => l.status === 'pending');

    const conflicts = (db.scheduling_conflicts || []).filter((c) => !rId || c.roster_id === rId);
    const criticalConflicts = conflicts.filter((c) => c.severity === 'critical');
    const brandsWithGapsSet = new Set(
      criticalConflicts
        .filter((c) => ['no_employee_available', 'insufficient_staffing'].includes(c.conflict_type))
        .map((c) => c.brand_id)
        .filter(Boolean)
    );

    // Chart 1: Employee distribution by pod
    const podChart = db.pods.map((pod) => ({
      name: pod.code,
      fullName: pod.name,
      employees: activeEmployees.filter((e) => e.pod_id === pod.id).length,
      brands: activeBrands.filter((b) => b.pod_id === pod.id).length,
      color: pod.color || '#4f46e5',
    }));

    // Chart 2: Brand-wise unique assigned employees
    const brandChart = activeBrands.map((b) => {
      const assignedEmpIds = new Set(
        db.employee_assignments
          .filter((a) => a.is_active && a.brand_id === b.id && a.assignment_role !== 'backup')
          .map((a) => a.employee_id)
      );
      const allEmpIds = new Set(
        db.employee_assignments
          .filter((a) => a.is_active && a.brand_id === b.id)
          .map((a) => a.employee_id)
      );
      return {
        name: b.brand_code,
        fullName: b.name,
        primary: assignedEmpIds.size,
        backup: Math.max(0, allEmpIds.size - assignedEmpIds.size),
        model: b.staffing_model,
      };
    });

    // Chart 3: Process-wise staffing demand vs unique assigned staff
    const processChart = Object.keys(PROCESS_CATALOG).map((code) => {
      const procs = activeProcesses.filter((p) => p.code === code);
      const requiredStaff = procs.reduce((sum, p) => sum + (p.min_staffing || 0), 0);
      const assignedSet = new Set(
        db.employee_assignments
          .filter((a) => {
            if (!a.is_active) return false;
            const p = activeProcesses.find((x) => x.id === a.process_id);
            return p?.code === code;
          })
          .map((a) => a.employee_id)
      );
      return {
        name: code,
        fullName: PROCESS_CATALOG[code].name,
        required: requiredStaff,
        staffed: assignedSet.size,
        color: PROCESS_CATALOG[code].color,
      };
    });

    // Upcoming leaves relative to active roster month
    const upcomingCutoff = activeRoster
      ? `${activeRoster.year}-${String(activeRoster.month).padStart(2, '0')}-01`
      : '2026-12-01';
    const upcomingLeaves = [...db.leave_requests]
      .filter((l) => l.status !== 'rejected' && l.end_date >= upcomingCutoff)
      .sort((a, b) => a.start_date.localeCompare(b.start_date))
      .slice(0, 6);

    return {
      totalEmployees: db.employees.length,
      activeEmployeesCount: activeEmployees.length,
      totalBrands: activeBrands.length,
      singleBrandPct: activeBrands.length
        ? Math.round((singleBrands.length / activeBrands.length) * 100)
        : 0,
      singleBrandCount: singleBrands.length,
      multiBrandCount: activeBrands.length - singleBrands.length,
      totalPods: db.pods.length,
      totalProcesses: activeProcesses.length,
      workingToday,
      onLeaveToday,
      pendingLeavesCount: pendingLeaves.length,
      totalConflicts: conflicts.length,
      criticalCount: criticalConflicts.length,
      brandsWithGapsCount: brandsWithGapsSet.size,
      coveragePercent: activeRoster?.summary_stats?.coveragePercent ?? 0,
      podChart,
      brandChart,
      processChart,
      criticalAlerts: criticalConflicts.slice(0, 5),
      upcomingLeaves,
      recentActivities: (db.activity_logs || []).slice(0, 6),
      refDate,
    };
  }, [db, activeRoster]);

  if (!metrics) return null;

  return (
    <div className="space-y-6">
      {isSupabaseConfigured && metrics.totalEmployees === 0 && (
        <div className="ds-bracket bg-[#f0f4ff] border border-[#c7d4ff] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-bold text-[#191c1d]">Your Supabase Database is Connected &amp; Empty</h4>
            <p className="text-xs text-[#4c4546] mt-1">
              Load the realistic Datastraw dataset (32 employees, 15 brands, 33 processes, 4 pods, rules, leaves &amp; December 2026 roster) directly into PostgreSQL with one click.
            </p>
          </div>
          <button onClick={seedRemoteSupabase} className="btn-primary shrink-0">
            Seed Supabase Database
          </button>
        </div>
      )}

      {/* Operational hero summary — crisp Datastraw architectural style */}
      <div className="ds-bracket bg-white border border-[#e2e8f0] rounded-xl p-5 sm:p-6 shadow-card">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-[#f0f4ff] border border-[#c7d4ff] text-[11px] font-semibold uppercase tracking-wider text-[#1f40cb]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1f40cb]" />
              Active Roster • {activeRoster ? formatMonthYear(activeRoster.year, activeRoster.month) : 'Not Generated'}
            </div>
            <h3 className="text-2xl sm:text-3xl font-bold mt-2.5 tracking-tight text-[#191c1d]">
              {metrics.coveragePercent}%{' '}
              <span className="text-[#5e5e5e] font-semibold text-lg sm:text-xl">Scheduled SLA Coverage</span>
            </h3>
            <p className="text-sm text-[#4c4546] mt-1">
              {metrics.singleBrandCount} single-resource brands ({metrics.singleBrandPct}%) • {metrics.multiBrandCount} multi-resource brands • Snapshot: {formatDisplayDate(metrics.refDate)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button onClick={() => navigate('/roster')} className="btn-primary">
              <CalendarRange className="w-4 h-4" /> Open Monthly Roster
            </button>
            <button onClick={() => navigate('/conflicts')} className="btn-secondary">
              <AlertTriangle className="w-4 h-4 text-rose-500" /> Review {metrics.criticalCount} Critical Alerts
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid (All 9 required metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label="Total Employees"
          value={metrics.totalEmployees}
          helper={`${metrics.activeEmployeesCount} active specialists`}
          icon={Users}
          tone="indigo"
          onClick={() => navigate('/employees')}
        />
        <StatCard
          label="Total Brands"
          value={metrics.totalBrands}
          helper={`${metrics.singleBrandCount} single (${metrics.singleBrandPct}%) · ${metrics.multiBrandCount} multi`}
          icon={Store}
          tone="sky"
          onClick={() => navigate('/brands')}
        />
        <StatCard
          label="Operational Pods"
          value={metrics.totalPods}
          helper="Each led by a dedicated Pod Lead"
          icon={Network}
          tone="violet"
          onClick={() => navigate('/pods')}
        />
        <StatCard
          label="Active Processes"
          value={metrics.totalProcesses}
          helper="CS, ACC, NDR, RET & Other SLAs"
          icon={Workflow}
          tone="indigo"
          onClick={() => navigate('/processes')}
        />
        <StatCard
          label="Working Today"
          value={metrics.workingToday}
          helper={`Scheduled on ${formatDisplayDate(metrics.refDate)}`}
          icon={UserCheck}
          tone="emerald"
          onClick={() => navigate('/roster')}
        />
        <StatCard
          label="On Leave Today"
          value={metrics.onLeaveToday}
          helper="Approved leaves & comp-offs"
          icon={UserMinus}
          tone="slate"
          onClick={() => navigate('/availability')}
        />
        <StatCard
          label="Pending Leave Requests"
          value={metrics.pendingLeavesCount}
          helper="Awaiting manager decision"
          icon={Clock}
          tone="amber"
          onClick={() => navigate('/availability')}
        />
        <StatCard
          label="Scheduling Conflicts"
          value={metrics.totalConflicts}
          helper={`${metrics.criticalCount} critical · ${metrics.totalConflicts - metrics.criticalCount} warning`}
          icon={AlertTriangle}
          tone={metrics.criticalCount > 0 ? 'rose' : 'emerald'}
          onClick={() => navigate('/conflicts')}
        />
        <StatCard
          label="Brands w/ Coverage Gaps"
          value={metrics.brandsWithGapsCount}
          helper="Require backup or reassignment"
          icon={ShieldAlert}
          tone={metrics.brandsWithGapsCount > 0 ? 'rose' : 'emerald'}
          onClick={() => navigate('/conflicts')}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pod Distribution */}
        <div className="card p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">Employee Distribution by Pod</h4>
            <p className="text-xs text-slate-500 mt-0.5">Active headcount & brand ownership per pod</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.podChart} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                  formatter={(val, name) => [val, name === 'employees' ? 'Employees' : 'Brands']}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label}
                />
                <Bar dataKey="employees" radius={[6, 6, 0, 0]} maxBarSize={38}>
                  {metrics.podChart.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
                <Bar dataKey="brands" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Process Staffing */}
        <div className="card p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">Process-Wise Staffing</h4>
            <p className="text-xs text-slate-500 mt-0.5">Required min seats vs assigned unique specialists</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.processChart} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                  formatter={(val, name) => [val, name === 'staffed' ? 'Assigned Specialists' : 'Min Required Seats']}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label}
                />
                <Bar dataKey="required" fill="#e2e8f0" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="staffed" fill="#1f40cb" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Brand-wise Distribution */}
        <div className="card p-5">
          <div className="mb-4">
            <h4 className="text-sm font-semibold text-slate-900">Brand-Wise Employee Coverage</h4>
            <p className="text-xs text-slate-500 mt-0.5">Primary vs backup mapped specialists across 15 brands</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.brandChart} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} interval={0} angle={-45} textAnchor="end" height={48} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label}
                />
                <Bar dataKey="primary" stackId="a" fill="#1f40cb" name="Primary/Secondary" radius={[0, 0, 0, 0]} />
                <Bar dataKey="backup" stackId="a" fill="#93c5fd" name="Backup" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom 3 Panels: Critical Alerts, Upcoming Leaves, Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Critical Coverage Alerts */}
        <div className="card flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              <h4 className="text-sm font-semibold text-slate-900">Critical Coverage Alerts</h4>
            </div>
            <button onClick={() => navigate('/conflicts')} className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {metrics.criticalAlerts.length === 0 ? (
              <div className="p-6 text-center text-sm text-emerald-700 bg-emerald-50/40 h-full flex items-center justify-center">
                No critical coverage gaps in the active roster.
              </div>
            ) : (
              metrics.criticalAlerts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => navigate('/conflicts')}
                  className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge className={SEVERITY_STYLES[c.severity].badgeClass}>
                      {SEVERITY_STYLES[c.severity].label}
                    </StatusBadge>
                    <span className="text-[11px] font-medium text-slate-500">
                      {formatDisplayDate(c.conflict_date)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 mt-1.5 leading-relaxed line-clamp-2">{c.explanation}</p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Upcoming Leaves */}
        <div className="card flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              <h4 className="text-sm font-semibold text-slate-900">Upcoming Employee Leaves</h4>
            </div>
            <button onClick={() => navigate('/availability')} className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1">
              Manage <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {metrics.upcomingLeaves.map((lv) => {
              const emp = db.employees.find((e) => e.id === lv.employee_id);
              const statusTone =
                lv.status === 'approved'
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  : 'bg-amber-50 text-amber-800 ring-amber-200';
              return (
                <div key={lv.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {emp?.full_name || lv.employee_id}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatDisplayDate(lv.start_date)}
                      {lv.end_date !== lv.start_date ? ` – ${formatDisplayDate(lv.end_date)}` : ''} ·{' '}
                      {lv.leave_type === 'comp_off' ? 'Comp-Off' : 'Leave'}
                    </p>
                  </div>
                  <StatusBadge className={statusTone}>
                    {lv.status === 'approved' ? 'Approved' : 'Pending'}
                  </StatusBadge>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="card flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-500" />
            <h4 className="text-sm font-semibold text-slate-900">Recent Roster Activities</h4>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {metrics.recentActivities.map((act) => (
              <div key={act.id} className="px-5 py-3">
                <p className="text-xs text-slate-700 leading-relaxed">{act.summary}</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  {act.actor} · {formatRelativeTime(act.created_at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
