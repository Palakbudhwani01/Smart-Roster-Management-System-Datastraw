import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Search,
  Filter,
  Sparkles,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { AutoResolveModal } from '../components/ai/AutoResolveModal';
import { StatusBadge, EmptyState } from '../components/ui/Common';
import { CONFLICT_TYPES, SEVERITY_STYLES } from '../lib/constants';
import { formatDisplayDate, formatMonthYear } from '../lib/dateUtils';
import { suggestBackupEmployees } from '../engine/scheduler';

export function ConflictsPage() {
  const { db, activeRoster, revalidateRoster, assignBackupForConflict } = useData();
  const [severityFilter, setSeverityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [resolving, setResolving] = useState(null);
  const [validating, setValidating] = useState(false);
  const [autoResolveOpen, setAutoResolveOpen] = useState(false);

  const conflicts = useMemo(() => {
    if (!db || !activeRoster) return [];
    const rId = activeRoster.id;
    return (db.scheduling_conflicts || []).filter((c) => {
      if (c.roster_id !== rId) return false;
      if (severityFilter !== 'all' && c.severity !== severityFilter) return false;
      if (typeFilter !== 'all' && c.conflict_type !== typeFilter) return false;
      if (brandFilter !== 'all' && c.brand_id !== brandFilter) return false;
      if (search.trim()) {
        const b = db.brands.find((x) => x.id === c.brand_id);
        const e = db.employees.find((x) => x.id === c.employee_id);
        const hay = `${c.id} ${c.explanation} ${b?.name || ''} ${e?.full_name || ''}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [db, activeRoster, severityFilter, typeFilter, brandFilter, search]);

  const counts = useMemo(() => {
    if (!db || !activeRoster) return { total: 0, critical: 0, warning: 0, info: 0 };
    const all = (db.scheduling_conflicts || []).filter((c) => c.roster_id === activeRoster.id);
    return {
      total: all.length,
      critical: all.filter((c) => c.severity === 'critical').length,
      warning: all.filter((c) => c.severity === 'warning').length,
      info: all.filter((c) => c.severity === 'informational').length,
    };
  }, [db, activeRoster]);

  const handleRevalidate = async () => {
    if (!activeRoster) return;
    setValidating(true);
    try {
      await revalidateRoster(activeRoster.id);
    } finally {
      setValidating(false);
    }
  };

  const handleAssignBackup = async (backupEmpId) => {
    if (!resolving) return;
    await assignBackupForConflict({ conflict: resolving, backupEmployeeId: backupEmpId });
    setResolving(null);
  };

  if (!db) return null;

  const backupCandidates = resolving
    ? suggestBackupEmployees({
        dateStr: resolving.conflict_date,
        brandId: resolving.brand_id,
        processId: resolving.process_id,
        excludeEmployeeIds: resolving.employee_id ? [resolving.employee_id] : [],
        data: db,
        entries: db.roster_entries.filter((e) => e.roster_id === resolving.roster_id),
        entryAssignments: db.roster_entry_assignments.filter((a) => a.roster_id === resolving.roster_id),
      })
    : [];

  return (
    <div className="space-y-5">
      {/* Top KPI summary & Revalidate button */}
      <div className="card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500">Active Roster</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">
              {activeRoster ? formatMonthYear(activeRoster.year, activeRoster.month) : 'None generated'}
            </p>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <p className="text-xs font-medium text-slate-500">Critical</p>
            <p className="text-xl font-bold text-rose-600 tabular-nums">{counts.critical}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Warning</p>
            <p className="text-xl font-bold text-amber-600 tabular-nums">{counts.warning}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Informational</p>
            <p className="text-xl font-bold text-sky-600 tabular-nums">{counts.info}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Coverage Score</p>
            <p className="text-xl font-bold text-indigo-600 tabular-nums">
              {activeRoster?.summary_stats?.coveragePercent ?? 0}%
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            onClick={() => setAutoResolveOpen(true)}
            disabled={!activeRoster || counts.critical === 0}
            className="btn-primary"
          >
            <Sparkles className="w-4 h-4" />
            AI Auto-Resolve ({counts.critical})
          </button>
          <button
            onClick={handleRevalidate}
            disabled={validating || !activeRoster}
            className="btn-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${validating ? 'animate-spin' : ''}`} />
            Re-Run Validation
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, brand, reason..."
            className="input-field pl-9"
          />
        </div>
        <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="input-field w-auto">
          <option value="all">All Severities</option>
          <option value="critical">Critical ({counts.critical})</option>
          <option value="warning">Warning ({counts.warning})</option>
          <option value="informational">Informational ({counts.info})</option>
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="input-field w-auto">
          <option value="all">All Conflict Types</option>
          {Object.entries(CONFLICT_TYPES).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="input-field w-auto">
          <option value="all">All Brands</option>
          {db.brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <span className="text-xs text-slate-500 ml-auto">
          {conflicts.length} conflict{conflicts.length !== 1 ? 's' : ''} shown
        </span>
      </div>

      {/* Conflicts list */}
      {conflicts.length === 0 ? (
        <EmptyState
          icon={counts.total === 0 ? ShieldCheck : Filter}
          title={counts.total === 0 ? 'Zero Scheduling Conflicts!' : 'No conflicts match these filters'}
          description={
            counts.total === 0
              ? 'All mandatory brand coverage, leave exclusions, capacity rules, and weekly-off preferences are verified clean.'
              : 'Try broadening your severity, brand, or conflict type filters.'
          }
        />
      ) : (
        <div className="space-y-3">
          {conflicts.map((c) => {
            const brand = db.brands.find((b) => b.id === c.brand_id);
            const proc = db.processes.find((p) => p.id === c.process_id);
            const emp = db.employees.find((e) => e.id === c.employee_id);
            const sev = SEVERITY_STYLES[c.severity] || SEVERITY_STYLES.warning;
            const canAssignBackup = Boolean(c.brand_id && c.process_id && ['no_employee_available', 'insufficient_staffing'].includes(c.conflict_type));

            return (
              <div
                key={c.id}
                className={`card p-4 border-l-4 ${sev.borderClass} flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge className={sev.badgeClass}>{sev.label}</StatusBadge>
                    <span className="text-xs font-semibold text-slate-800">
                      {CONFLICT_TYPES[c.conflict_type]?.label || c.conflict_type}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{c.id}</span>
                    <span className="text-xs font-medium text-slate-600">
                      • {formatDisplayDate(c.conflict_date)}
                    </span>
                    {brand && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-700">
                        {brand.name}{proc ? ` / ${proc.code}` : ''}
                      </span>
                    )}
                    {emp && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-[11px] font-medium text-indigo-700">
                        {emp.full_name}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">{c.explanation}</p>
                  <p className="text-xs text-slate-500">
                    <strong>Suggested Resolution:</strong> {c.suggested_resolution}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canAssignBackup && (
                    <button onClick={() => setResolving(c)} className="btn-primary text-xs py-2">
                      <UserPlus className="w-3.5 h-3.5" /> Assign Backup
                    </button>
                  )}
                  <button
                    onClick={handleRevalidate}
                    className="btn-secondary text-xs py-2"
                    title="Conflicts are never dismissed manually — RosterFlow re-checks real constraints."
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Recheck
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Honest resolution notice */}
      <div className="rounded-xl bg-slate-100 border border-slate-200 px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0" />
        Conflicts cannot be arbitrarily dismissed with a checkbox. Every conflict stays open until underlying assignments, availability, or leaves change and constraint revalidation confirms it is resolved.
      </div>

      {/* Backup Assignment Modal */}
      <Modal
        open={Boolean(resolving)}
        onClose={() => setResolving(null)}
        title="Assign Eligible Backup Employee"
        subtitle={
          resolving
            ? `${db.brands.find((b) => b.id === resolving.brand_id)?.name || ''} • ${db.processes.find((p) => p.id === resolving.process_id)?.name || ''} • ${formatDisplayDate(resolving.conflict_date)}`
            : ''
        }
        size="lg"
      >
        {resolving && (
          <div className="space-y-4">
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
              {resolving.explanation}
            </div>

            {backupCandidates.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No eligible backup employees found on this date (everyone is either on leave, hard weekly off, or incompatible).
              </p>
            ) : (
              <div className="space-y-2.5">
                {backupCandidates.map((cand) => (
                  <div
                    key={cand.employee.id}
                    className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-indigo-200 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{cand.employee.full_name}</p>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                          Match Score: {cand.score}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Load today: {cand.currentBrandsCount}B / {cand.currentProcessesCount}P
                        </span>
                        {cand.isWeeklyOff && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            Soft Weekly Off
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{cand.reasons.join(' · ')}</p>
                    </div>
                    <button
                      onClick={() => handleAssignBackup(cand.employee.id)}
                      className="btn-primary text-xs py-1.5 shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Assign &amp; Revalidate
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <AutoResolveModal
        open={autoResolveOpen}
        onClose={() => setAutoResolveOpen(false)}
        initialBrandId={brandFilter !== 'all' ? brandFilter : 'all'}
      />
    </div>
  );
}
