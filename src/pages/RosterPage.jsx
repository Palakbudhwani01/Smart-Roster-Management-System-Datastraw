import React, { useMemo, useState } from 'react';
import {
  Play,
  RefreshCw,
  SlidersHorizontal,
  Building2,
  Network,
  Store,
  Workflow,
  User,
  Download,
  AlertTriangle,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/Common';
import {
  MONTHS,
  ROSTER_STATUSES,
  PROCESS_CATALOG,
  DEFAULT_MONTH,
  DEFAULT_YEAR,
} from '../lib/constants';
import {
  getMonthDates,
  getDayShort,
  formatDisplayDate,
  formatMonthYear,
  csvEscape,
} from '../lib/dateUtils';
import { isProcessRequiredOnDate } from '../engine/scheduler';

const VIEWS = [
  { id: 'company', label: 'Company-Wide', icon: Building2 },
  { id: 'pod', label: 'Pod-Wise', icon: Network },
  { id: 'brand', label: 'Brand-Wise', icon: Store },
  { id: 'process', label: 'Process-Wise', icon: Workflow },
  { id: 'employee', label: 'Employee-Wise', icon: User },
];

export function RosterPage() {
  const {
    db,
    activeRoster,
    setActiveRosterId,
    generateRoster,
    revalidateRoster,
    updateRosterEntry,
  } = useData();

  const [genMonth, setGenMonth] = useState(activeRoster?.month || DEFAULT_MONTH);
  const [genYear, setGenYear] = useState(activeRoster?.year || DEFAULT_YEAR);
  const [genScope, setGenScope] = useState('company');
  const [genPodId, setGenPodId] = useState('pod-alpha');
  const [generating, setGenerating] = useState(false);
  const [showRulesPreview, setShowRulesPreview] = useState(false);

  const [viewMode, setViewMode] = useState('company');
  const [podFilter, setPodFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [processFilter, setProcessFilter] = useState('all');
  const [empFilter, setEmpFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedEmpId, setSelectedEmpId] = useState('DS-105'); // Default to Aarav Mehta for instant insight

  // Cell edit modal state
  const [editCell, setEditCell] = useState(null);
  const [editStatus, setEditStatus] = useState('WORKING');
  const [editProcIds, setEditProcIds] = useState([]);
  const [editReason, setEditReason] = useState('');

  // Select roster matching exact month/year/scope (honestly show empty state if not generated yet)
  const currentRoster = useMemo(() => {
    if (!db?.rosters?.length) return null;
    return (
      db.rosters.find(
        (r) =>
          r.month === genMonth &&
          r.year === genYear &&
          (genScope === 'company' ? r.scope_type === 'company' : r.scope_type === 'pod' && r.pod_id === genPodId)
      ) || null
    );
  }, [db, genMonth, genYear, genScope, genPodId]);

  const dates = useMemo(() => {
    if (!currentRoster) return [];
    return getMonthDates(currentRoster.year, currentRoster.month);
  }, [currentRoster]);

  const { entriesMap, asgsByEmpDate, asgsByBrandProcDate, conflictsByDate } = useMemo(() => {
    const eMap = new Map();
    const empDateMap = new Map();
    const bpDateMap = new Map();
    const cDateMap = new Map();

    if (!db || !currentRoster) {
      return { entriesMap: eMap, asgsByEmpDate: empDateMap, asgsByBrandProcDate: bpDateMap, conflictsByDate: cDateMap };
    }

    const rId = currentRoster.id;
    for (const e of db.roster_entries) {
      if (e.roster_id !== rId) continue;
      eMap.set(`${e.employee_id}:${e.entry_date}`, e);
    }
    for (const a of db.roster_entry_assignments) {
      if (a.roster_id !== rId) continue;
      const k1 = `${a.employee_id}:${a.entry_date}`;
      if (!empDateMap.has(k1)) empDateMap.set(k1, []);
      empDateMap.get(k1).push(a);

      const k2 = `${a.brand_id}:${a.process_id}:${a.entry_date}`;
      if (!bpDateMap.has(k2)) bpDateMap.set(k2, []);
      bpDateMap.get(k2).push(a);
    }
    for (const c of db.scheduling_conflicts) {
      if (c.roster_id !== rId) continue;
      if (!cDateMap.has(c.conflict_date)) cDateMap.set(c.conflict_date, []);
      cDateMap.get(c.conflict_date).push(c);
    }
    return {
      entriesMap: eMap,
      asgsByEmpDate: empDateMap,
      asgsByBrandProcDate: bpDateMap,
      conflictsByDate: cDateMap,
    };
  }, [db, currentRoster]);

  const filteredEmployees = useMemo(() => {
    if (!db || !currentRoster) return [];
    return db.employees.filter((emp) => {
      if (emp.employment_status === 'inactive') return false;
      if (currentRoster.scope_type === 'pod' && currentRoster.pod_id && emp.pod_id !== currentRoster.pod_id) {
        return false;
      }
      if (podFilter !== 'all' && emp.pod_id !== podFilter) return false;
      if (empFilter !== 'all' && emp.id !== empFilter) return false;

      const empAsgs = db.employee_assignments.filter((a) => a.is_active && a.employee_id === emp.id);
      if (brandFilter !== 'all' && !empAsgs.some((a) => a.brand_id === brandFilter)) return false;
      if (
        processFilter !== 'all' &&
        !empAsgs.some((a) => db.processes.find((p) => p.id === a.process_id)?.code === processFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [db, currentRoster, podFilter, empFilter, brandFilter, processFilter]);

  const filteredBrands = useMemo(() => {
    if (!db || !currentRoster) return [];
    return db.brands.filter((b) => {
      if (!b.is_active) return false;
      if (currentRoster.scope_type === 'pod' && currentRoster.pod_id && b.pod_id !== currentRoster.pod_id) {
        return false;
      }
      if (podFilter !== 'all' && b.pod_id !== podFilter) return false;
      if (brandFilter !== 'all' && b.id !== brandFilter) return false;
      return true;
    });
  }, [db, currentRoster, podFilter, brandFilter]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await generateRoster({
        year: genYear,
        month: genMonth,
        scopeType: genScope,
        podId: genScope === 'pod' ? genPodId : null,
      });
      setActiveRosterId(res.roster.id);
    } finally {
      setGenerating(false);
    }
  };

  const openCellEditor = (emp, dateStr) => {
    const entry = entriesMap.get(`${emp.id}:${dateStr}`);
    const asgs = asgsByEmpDate.get(`${emp.id}:${dateStr}`) || [];
    setEditCell({ emp, dateStr, entry });
    setEditStatus(entry?.status || 'NOT REQUIRED');
    setEditProcIds(asgs.map((a) => a.process_id));
    setEditReason(entry?.override_reason || '');
  };

  const handleSaveCell = async (e) => {
    e.preventDefault();
    if (!editCell || !currentRoster) return;
    const assignments =
      editStatus === 'WORKING'
        ? editProcIds.map((pid) => {
            const proc = db.processes.find((p) => p.id === pid);
            return { brand_id: proc?.brand_id, process_id: pid, source: 'manual' };
          }).filter((a) => a.brand_id)
        : [];
    await updateRosterEntry({
      rosterId: currentRoster.id,
      employeeId: editCell.emp.id,
      entryDate: editCell.dateStr,
      status: editStatus,
      assignments,
      overrideReason: editReason,
    });
    setEditCell(null);
  };

  const handleExportCSV = () => {
    if (!currentRoster) return;
    const header = ['Employee ID', 'Employee Name', 'Pod', ...dates.map((d) => d)];
    const rows = filteredEmployees.map((emp) => {
      const pod = db.pods.find((p) => p.id === emp.pod_id);
      const cells = dates.map((d) => {
        const ent = entriesMap.get(`${emp.id}:${d}`);
        if (!ent) return '';
        const asgs = asgsByEmpDate.get(`${emp.id}:${d}`) || [];
        if (ent.status === 'WORKING' && asgs.length) {
          const tags = asgs
            .map((a) => {
              const b = db.brands.find((x) => x.id === a.brand_id)?.brand_code || a.brand_id;
              const p = db.processes.find((x) => x.id === a.process_id)?.code || '';
              return `${b}:${p}`;
            })
            .join('; ');
          return `WORKING (${tags})`;
        }
        return ent.status;
      });
      return [emp.employee_code, emp.full_name, pod?.code || '', ...cells].map(csvEscape).join(',');
    });
    const csv = [header.map(csvEscape).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rosterflow-${currentRoster.year}-${String(currentRoster.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderEmployeeGrid = (empList, groupHeader = null) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200">
            <th className="sticky left-0 z-10 bg-slate-50 sticky-col-shadow px-3 py-2.5 text-left font-semibold text-slate-600 min-w-[210px] border-r border-slate-200">
              {groupHeader || 'Employee'}
            </th>
            {dates.map((d) => {
              const dayShort = getDayShort(d);
              const isSun = dayShort === 'Sun';
              const dayNum = Number(d.slice(8, 10));
              const isHol = db.public_holidays.some((h) => h.holiday_date === d);
              const hasCrit = (conflictsByDate.get(d) || []).some((c) => c.severity === 'critical');
              return (
                <th
                  key={d}
                  className={`px-1 py-2 text-center min-w-[40px] border-r border-slate-100 ${
                    isHol ? 'bg-indigo-50/70' : isSun ? 'bg-slate-100/80' : ''
                  }`}
                  title={formatDisplayDate(d)}
                >
                  <div className="text-[10px] font-medium text-slate-400">{dayShort}</div>
                  <div className="text-xs font-bold text-slate-800 relative inline-flex items-center justify-center">
                    {dayNum}
                    {hasCrit && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-rose-500 absolute -top-0.5 -right-2"
                        title="Critical conflict on this date"
                      />
                    )}
                  </div>
                </th>
              );
            })}
            <th className="px-2.5 py-2 text-center font-semibold text-slate-500 min-w-[56px]">W</th>
            <th className="px-2.5 py-2 text-center font-semibold text-slate-500 min-w-[56px]">WO</th>
            <th className="px-2.5 py-2 text-center font-semibold text-slate-500 min-w-[56px]">LV</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {empList.map((emp) => {
            const pod = db.pods.find((p) => p.id === emp.pod_id);
            let wCount = 0;
            let woCount = 0;
            let lvCount = 0;

            return (
              <tr key={emp.id} className="hover:bg-slate-50/60">
                <td className="sticky left-0 z-10 bg-white sticky-col-shadow px-3 py-2 border-r border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{emp.full_name}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {emp.employee_code} · {pod?.code || '—'} · WO: {emp.preferred_weekly_off.slice(0, 3)}
                      </p>
                    </div>
                  </div>
                </td>
                {dates.map((d) => {
                  const ent = entriesMap.get(`${emp.id}:${d}`);
                  const asgs = asgsByEmpDate.get(`${emp.id}:${d}`) || [];
                  const status = ent?.status || 'NOT REQUIRED';
                  if (status === 'WORKING') wCount++;
                  else if (status === 'WEEKLY OFF') woCount++;
                  else if (status === 'LEAVE' || status === 'COMP-OFF') lvCount++;

                  const matchesFilter = statusFilter === 'all' || status === statusFilter;
                  const meta = ROSTER_STATUSES[status] || ROSTER_STATUSES['NOT REQUIRED'];
                  const empConflict = (conflictsByDate.get(d) || []).find((c) => c.employee_id === emp.id);

                  const tooltip = `${emp.full_name} • ${formatDisplayDate(d)}\nStatus: ${status}${
                    asgs.length
                      ? `\nAssignments: ${asgs
                          .map((a) => {
                            const b = db.brands.find((x) => x.id === a.brand_id)?.name || a.brand_id;
                            const p = db.processes.find((x) => x.id === a.process_id)?.code || '';
                            return `${b} (${p})`;
                          })
                          .join(', ')}`
                      : ''
                  }${ent?.notes ? `\nNote: ${ent.notes}` : ''}`;

                  return (
                    <td key={d} className="p-0.5 border-r border-slate-100 text-center">
                      <button
                        type="button"
                        onClick={() => openCellEditor(emp, d)}
                        title={tooltip}
                        className={`w-full h-8 rounded-md border text-[10px] font-bold transition-all relative flex items-center justify-center ${
                          meta.cellClass
                        } ${matchesFilter ? 'opacity-100' : 'opacity-20'}`}
                      >
                        {meta.short}
                        {ent?.is_manual_override && (
                          <span className="absolute top-0.5 left-0.5 w-1.5 h-1.5 rounded-full bg-indigo-600" />
                        )}
                        {empConflict && (
                          <span
                            className={`absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                              empConflict.severity === 'critical' ? 'bg-rose-600' : 'bg-amber-500'
                            }`}
                          />
                        )}
                      </button>
                    </td>
                  );
                })}
                <td className="px-2 py-2 text-center font-bold text-emerald-700 tabular-nums">{wCount}</td>
                <td className="px-2 py-2 text-center font-semibold text-slate-600 tabular-nums">{woCount}</td>
                <td className="px-2 py-2 text-center font-semibold text-rose-600 tabular-nums">{lvCount}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  if (!db) return null;

  const stats = currentRoster?.summary_stats || {};
  const selectedEmp = db.employees.find((e) => e.id === selectedEmpId) || filteredEmployees[0] || db.employees[0];

  return (
    <div className="space-y-5">
      {/* Generation Control Bar */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="label-field">Month</label>
              <select
                value={genMonth}
                onChange={(e) => setGenMonth(Number(e.target.value))}
                className="input-field w-36"
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Year</label>
              <select
                value={genYear}
                onChange={(e) => setGenYear(Number(e.target.value))}
                className="input-field w-24"
              >
                {[2026, 2027].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Scope</label>
              <select
                value={genScope}
                onChange={(e) => setGenScope(e.target.value)}
                className="input-field w-40"
              >
                <option value="company">All Employees</option>
                <option value="pod">Specific Pod</option>
              </select>
            </div>
            {genScope === 'pod' && (
              <div>
                <label className="label-field">Pod</label>
                <select
                  value={genPodId}
                  onChange={(e) => setGenPodId(e.target.value)}
                  className="input-field w-52"
                >
                  {db.pods.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowRulesPreview((v) => !v)}
              className="btn-secondary"
            >
              <SlidersHorizontal className="w-4 h-4" /> Preview Rules
            </button>
            {currentRoster && (
              <button onClick={() => revalidateRoster(currentRoster.id)} className="btn-secondary">
                <RefreshCw className="w-4 h-4" /> Revalidate
              </button>
            )}
            <button onClick={handleGenerate} disabled={generating} className="btn-primary">
              <Play className="w-4 h-4" />
              {generating ? 'Generating…' : currentRoster ? 'Regenerate Roster' : 'Generate Monthly Roster'}
            </button>
            <button onClick={handleExportCSV} disabled={!currentRoster} className="btn-secondary">
              <Download className="w-4 h-4" /> CSV
            </button>
          </div>
        </div>

        {/* Rules preview drawer */}
        {showRulesPreview && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid md:grid-cols-2 gap-4 text-xs">
            <div>
              <h5 className="font-bold text-slate-900 mb-2">Scheduling Priority Hierarchy</h5>
              <ol className="space-y-1 text-slate-700 list-decimal list-inside">
                <li><strong>Mandatory Brand/Process Coverage</strong> (operating days + Sunday/holiday rules)</li>
                <li><strong>Employee Availability</strong> (excludes inactive &amp; explicitly unavailable dates)</li>
                <li><strong>Approved Leave &amp; Comp-Off</strong> (hard constraint — never overridden)</li>
                <li><strong>Minimum Staffing Requirements</strong> (single-resource brands prioritized first)</li>
                <li><strong>Weekly-Off Preferences</strong> (soft unless marked hard; flagged if overridden)</li>
                <li><strong>Fair Distribution</strong> (balances working days &amp; consecutive shifts)</li>
              </ol>
            </div>
            <div>
              <h5 className="font-bold text-slate-900 mb-2">Active Month Holidays &amp; Rules</h5>
              <ul className="space-y-1.5 text-slate-700">
                {db.public_holidays
                  .filter((h) => h.holiday_date.startsWith(`${genYear}-${String(genMonth).padStart(2, '0')}`))
                  .map((h) => (
                    <li key={h.id} className="flex items-start gap-2">
                      <span className="font-semibold text-indigo-700 whitespace-nowrap">{formatDisplayDate(h.holiday_date)}:</span>
                      <span>{h.name} ({h.applies_to_all_brands ? 'all brands' : `${h.brand_ids.length} scoped brands`})</span>
                    </li>
                  ))}
                <li className="text-slate-500 pt-1">
                  365-day CS queues stay active on Sundays &amp; holidays; Mon–Sat ACC/NDR and Mon–Fri Retention pause automatically.
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Roster KPI bar */}
        {currentRoster && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-bold text-slate-900">
                {formatMonthYear(currentRoster.year, currentRoster.month)} ({currentRoster.scope_type})
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> {stats.coveragePercent ?? 0}% Coverage ({stats.totalCoveredSlots}/{stats.totalRequiredSlots} slots)
              </span>
              <span className={`inline-flex items-center gap-1 font-semibold ${stats.criticalConflicts > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                <AlertTriangle className="w-3.5 h-3.5" /> {stats.criticalConflicts ?? 0} Critical · {stats.warningConflicts ?? 0} Warnings
              </span>
            </div>

            {/* Color legend */}
            <div className="flex flex-wrap items-center gap-2">
              {Object.values(ROSTER_STATUSES).map((s) => (
                <span key={s.label} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${s.cellClass}`}>
                  <span>{s.short}</span> {s.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5 View Switcher + Filters */}
      {currentRoster ? (
        <>
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-xl bg-white border border-slate-200 p-1 shadow-sm">
              {VIEWS.map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    onClick={() => setViewMode(v.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      viewMode === v.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {v.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select value={podFilter} onChange={(e) => setPodFilter(e.target.value)} className="input-field py-1.5 text-xs w-auto">
                <option value="all">All Pods</option>
                {db.pods.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name.split('—')[1]?.trim() || p.name}</option>
                ))}
              </select>
              <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="input-field py-1.5 text-xs w-auto">
                <option value="all">All Brands</option>
                {db.brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <select value={processFilter} onChange={(e) => setProcessFilter(e.target.value)} className="input-field py-1.5 text-xs w-auto">
                <option value="all">All Processes</option>
                {Object.keys(PROCESS_CATALOG).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field py-1.5 text-xs w-auto">
                <option value="all">All Statuses</option>
                {Object.keys(ROSTER_STATUSES).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {viewMode === 'company' && (
                <select value={empFilter} onChange={(e) => setEmpFilter(e.target.value)} className="input-field py-1.5 text-xs w-auto">
                  <option value="all">All Employees</option>
                  {db.employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* VIEW A: COMPANY-WIDE */}
          {viewMode === 'company' && (
            <div className="card overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
                <span>Click any cell to manually edit status/assignments and revalidate incrementally.</span>
                <span>{filteredEmployees.length} employees shown</span>
              </div>
              {renderEmployeeGrid(filteredEmployees)}
            </div>
          )}

          {/* VIEW B: POD-WISE */}
          {viewMode === 'pod' && (
            <div className="space-y-5">
              {db.pods
                .filter((p) => podFilter === 'all' || p.id === podFilter)
                .map((pod) => {
                  const members = filteredEmployees.filter((e) => e.pod_id === pod.id);
                  if (!members.length) return null;
                  const lead = db.employees.find((e) => e.id === pod.lead_employee_id);
                  return (
                    <div key={pod.id} className="card overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                        <div className="flex items-center gap-2.5">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pod.color }} />
                          <h4 className="text-sm font-bold text-slate-900">{pod.name}</h4>
                          <span className="text-xs text-slate-500">Lead: {lead?.full_name || '—'}</span>
                        </div>
                        <span className="text-xs font-medium text-slate-500">{members.length} members</span>
                      </div>
                      {renderEmployeeGrid(members, `${pod.code} Member`)}
                    </div>
                  );
                })}
            </div>
          )}

          {/* VIEW C: BRAND-WISE COVERAGE MATRIX */}
          {viewMode === 'brand' && (
            <div className="card overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                Each cell shows <strong className="text-slate-800">assigned / required</strong> staff. Grey dash = process not required on that day (brand calendar). Red = understaffed gap.
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="sticky left-0 z-10 bg-slate-50 sticky-col-shadow px-3 py-2.5 text-left font-semibold text-slate-600 min-w-[240px] border-r border-slate-200">
                        Brand / Process
                      </th>
                      {dates.map((d) => (
                        <th key={d} className="px-1 py-2 text-center min-w-[36px] border-r border-slate-100">
                          <div className="text-[10px] text-slate-400">{getDayShort(d)}</div>
                          <div className="font-bold text-slate-800">{Number(d.slice(8, 10))}</div>
                        </th>
                      ))}
                      <th className="px-3 py-2 text-center font-semibold text-slate-600 min-w-[68px]">SLA %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBrands.map((brand) => {
                      const procs = db.processes.filter(
                        (p) => p.brand_id === brand.id && p.is_active && (processFilter === 'all' || p.code === processFilter)
                      );
                      return procs.map((proc, idx) => {
                        let reqSum = 0;
                        let covSum = 0;
                        return (
                          <tr key={proc.id} className="hover:bg-slate-50/60">
                            <td className="sticky left-0 z-10 bg-white sticky-col-shadow px-3 py-2 border-r border-slate-200">
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  {idx === 0 && (
                                    <p className="font-bold text-slate-900 truncate">{brand.name}</p>
                                  )}
                                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                                    <span className={`px-1.5 py-0 rounded text-[9px] font-bold ${PROCESS_CATALOG[proc.code]?.bgClass || 'bg-slate-100'}`}>
                                      {proc.code}
                                    </span>
                                    <span>Min {proc.min_staffing}</span>
                                  </p>
                                </div>
                              </div>
                            </td>
                            {dates.map((d) => {
                              const req = isProcessRequiredOnDate(proc, brand, d, db.operating_rules, db.public_holidays);
                              if (!req.required) {
                                return (
                                  <td key={d} className="p-0.5 border-r border-slate-100 text-center bg-slate-50/60 text-slate-300" title={req.reason}>
                                    —
                                  </td>
                                );
                              }
                              const asgs = asgsByBrandProcDate.get(`${brand.id}:${proc.id}:${d}`) || [];
                              const validCount = new Set(
                                asgs
                                  .map((a) => a.employee_id)
                                  .filter((eid) => entriesMap.get(`${eid}:${d}`)?.status === 'WORKING')
                              ).size;
                              reqSum += proc.min_staffing;
                              covSum += Math.min(validCount, proc.min_staffing);
                              const ok = validCount >= proc.min_staffing;
                              return (
                                <td
                                  key={d}
                                  className={`p-0.5 border-r border-slate-100 text-center font-bold text-[10px] ${
                                    ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-100 text-rose-800'
                                  }`}
                                  title={`${brand.name} (${proc.code}) • ${formatDisplayDate(d)}: ${validCount}/${proc.min_staffing} (${asgs.map((a) => db.employees.find((e) => e.id === a.employee_id)?.full_name).join(', ') || 'UNCOVERED'})`}
                                >
                                  {validCount}/{proc.min_staffing}
                                </td>
                              );
                            })}
                            <td className={`px-2 py-2 text-center font-bold tabular-nums ${reqSum && covSum < reqSum ? 'text-rose-600' : 'text-emerald-700'}`}>
                              {reqSum ? Math.round((covSum / reqSum) * 100) : 100}%
                            </td>
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW D: PROCESS-WISE */}
          {viewMode === 'process' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.values(PROCESS_CATALOG)
                .filter((p) => processFilter === 'all' || p.code === processFilter)
                .map((cat) => {
                  const procs = db.processes.filter((p) => p.code === cat.code && p.is_active);
                  let totalReq = 0;
                  let totalCov = 0;
                  const rows = procs.map((proc) => {
                    const brand = db.brands.find((b) => b.id === proc.brand_id);
                    if (!brand) return null;
                    let req = 0;
                    let cov = 0;
                    for (const d of dates) {
                      const info = isProcessRequiredOnDate(proc, brand, d, db.operating_rules, db.public_holidays);
                      if (!info.required) continue;
                      req += proc.min_staffing;
                      const cnt = (asgsByBrandProcDate.get(`${brand.id}:${proc.id}:${d}`) || []).length;
                      cov += Math.min(cnt, proc.min_staffing);
                    }
                    totalReq += req;
                    totalCov += cov;
                    return { proc, brand, req, cov, pct: req ? Math.round((cov / req) * 100) : 100 };
                  }).filter(Boolean);

                  const overallPct = totalReq ? Math.round((totalCov / totalReq) * 1000) / 10 : 100;

                  return (
                    <div key={cat.code} className="card p-5">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className={`badge ${cat.bgClass}`}>{cat.code}</span>
                          <h4 className="text-sm font-bold text-slate-900">{cat.name}</h4>
                        </div>
                        <span className={`text-sm font-bold tabular-nums ${overallPct < 100 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {overallPct}%
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                        {rows.map((r) => (
                          <div key={r.proc.id} className="py-2 flex items-center justify-between text-xs gap-2">
                            <span className="font-medium text-slate-800 truncate">{r.brand.name}</span>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-slate-400">{r.cov}/{r.req} shifts</span>
                              <span className={`font-bold w-10 text-right ${r.pct < 100 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                {r.pct}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* VIEW E: EMPLOYEE-WISE */}
          {viewMode === 'employee' && selectedEmp && (
            <div className="space-y-4">
              <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="text-xs font-semibold uppercase text-slate-500">Select Employee</label>
                  <select
                    value={selectedEmp.id}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="input-field w-64"
                  >
                    {db.employees.map((e) => (
                      <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>
                    ))}
                  </select>
                </div>
                <p className="text-xs text-slate-500">
                  Weekly Off: <strong className="text-slate-800">{selectedEmp.preferred_weekly_off}</strong> · Capacity: {selectedEmp.max_brands_per_day}B/{selectedEmp.max_processes_per_day}P
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                {Object.keys(ROSTER_STATUSES).map((st) => {
                  const cnt = dates.filter((d) => (entriesMap.get(`${selectedEmp.id}:${d}`)?.status || 'NOT REQUIRED') === st).length;
                  const meta = ROSTER_STATUSES[st];
                  return (
                    <div key={st} className={`rounded-xl border p-3 ${meta.cellClass}`}>
                      <p className="text-[10px] font-bold uppercase tracking-wide">{st}</p>
                      <p className="text-2xl font-bold tabular-nums mt-1">{cnt}</p>
                    </div>
                  );
                })}
              </div>

              <div className="card p-5">
                <h4 className="text-sm font-bold text-slate-900 mb-3">
                  {selectedEmp.full_name} — {formatMonthYear(currentRoster.year, currentRoster.month)} Schedule
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
                  {dates.map((d) => {
                    const ent = entriesMap.get(`${selectedEmp.id}:${d}`);
                    const st = ent?.status || 'NOT REQUIRED';
                    const asgs = asgsByEmpDate.get(`${selectedEmp.id}:${d}`) || [];
                    const meta = ROSTER_STATUSES[st] || ROSTER_STATUSES['NOT REQUIRED'];
                    return (
                      <button
                        key={d}
                        onClick={() => openCellEditor(selectedEmp, d)}
                        className={`rounded-xl border p-2.5 text-left transition-all ${meta.cellClass}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">{Number(d.slice(8, 10))}</span>
                          <span className="text-[10px] font-medium opacity-75">{getDayShort(d)}</span>
                        </div>
                        <p className="text-[10px] font-bold mt-1.5 leading-tight">{st}</p>
                        {asgs.length > 0 && (
                          <div className="mt-1 space-y-0.5">
                            {asgs.map((a) => {
                              const b = db.brands.find((x) => x.id === a.brand_id);
                              const p = db.processes.find((x) => x.id === a.process_id);
                              return (
                                <p key={a.id} className="text-[10px] truncate opacity-90">
                                  {b?.brand_code}:{p?.code}
                                </p>
                              );
                            })}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon={Info}
          title="No roster generated yet"
          description="Select a month and click Generate Monthly Roster above to run the deterministic scheduling engine."
          action={
            <button onClick={handleGenerate} className="btn-primary">
              <Play className="w-4 h-4" /> Generate Monthly Roster
            </button>
          }
        />
      )}

      {/* Manual Cell Edit & Revalidate Modal */}
      <Modal
        open={Boolean(editCell)}
        onClose={() => setEditCell(null)}
        title={editCell ? `Edit Shift — ${editCell.emp.full_name}` : ''}
        subtitle={editCell ? `Date: ${formatDisplayDate(editCell.dateStr)} • Saving triggers incremental revalidation.` : ''}
        size="md"
        footer={
          <>
            <button onClick={() => setEditCell(null)} className="btn-secondary">Cancel</button>
            <button type="submit" form="cell-edit-form" className="btn-primary">Save &amp; Revalidate</button>
          </>
        }
      >
        {editCell && (
          <form id="cell-edit-form" onSubmit={handleSaveCell} className="space-y-4">
            <div>
              <label className="label-field">Daily Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="input-field"
              >
                {Object.keys(ROSTER_STATUSES).map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            {editStatus === 'WORKING' && (
              <div>
                <label className="label-field">Assigned Brand Processes</label>
                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {db.processes.map((proc) => {
                    const brand = db.brands.find((b) => b.id === proc.brand_id);
                    const checked = editProcIds.includes(proc.id);
                    return (
                      <label
                        key={proc.id}
                        className="flex items-center justify-between px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditProcIds((prev) =>
                                checked ? prev.filter((id) => id !== proc.id) : [...prev, proc.id]
                              )
                            }
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span className="font-medium text-slate-800">{brand?.name}</span>
                          <span className="text-slate-400">({proc.code})</span>
                        </div>
                        <span className="text-[10px] text-slate-400">Min {proc.min_staffing}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="label-field">Override / Edit Reason</label>
              <input
                className="input-field"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g. Swap with teammate, backup coverage..."
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
