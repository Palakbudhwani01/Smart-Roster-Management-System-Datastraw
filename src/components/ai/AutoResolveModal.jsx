import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  UserPlus,
  CalendarX,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { Modal } from '../ui/Modal';
import { buildAutoResolutionPlan } from '../../engine/aiResolver';
import { formatDisplayDate, formatMonthYear } from '../../lib/dateUtils';

export function AutoResolveModal({ open, onClose, initialBrandId = 'all' }) {
  const { db, activeRoster, applyAutoResolutionPlan } = useData();
  const [brandId, setBrandId] = useState(initialBrandId || 'all');
  const [allowSoftWO, setAllowSoftWO] = useState(false);
  const [allowCapStretch, setAllowCapStretch] = useState(false);
  const [excludedIds, setExcludedIds] = useState(() => new Set());
  const [applying, setApplying] = useState(false);

  // Sync brand filter when modal re-opens with a different target brand
  React.useEffect(() => {
    if (open) {
      setBrandId(initialBrandId || 'all');
      setExcludedIds(new Set());
    }
  }, [open, initialBrandId]);

  const plan = useMemo(() => {
    if (!open || !db || !activeRoster) return null;
    return buildAutoResolutionPlan({
      roster: activeRoster,
      entries: db.roster_entries.filter((e) => e.roster_id === activeRoster.id),
      entryAssignments: db.roster_entry_assignments.filter((a) => a.roster_id === activeRoster.id),
      conflicts: db.scheduling_conflicts.filter((c) => c.roster_id === activeRoster.id),
      data: db,
      options: {
        allowSoftWeeklyOffOverride: allowSoftWO,
        allowCapacityStretch: allowCapStretch,
        brandId,
      },
    });
  }, [open, db, activeRoster, allowSoftWO, allowCapStretch, brandId]);

  if (!db || !activeRoster || !plan) return null;

  const selectedActions = plan.actions.filter((a) => !excludedIds.has(a.id));

  const toggleAction = (id) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApply = async () => {
    if (selectedActions.length === 0) return;
    setApplying(true);
    try {
      await applyAutoResolutionPlan(activeRoster.id, selectedActions);
      onClose?.();
    } finally {
      setApplying(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI Conflict Auto-Resolver"
      subtitle={`Constraint-verified resolution plan for ${formatMonthYear(activeRoster.year, activeRoster.month)} — zero hard-constraint violations.`}
      size="2xl"
      footer={
        <>
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button
            onClick={handleApply}
            disabled={applying || selectedActions.length === 0}
            className="btn-primary"
          >
            <Sparkles className="w-4 h-4" />
            {applying
              ? 'Applying & Revalidating…'
              : `Apply ${selectedActions.length} Fix${selectedActions.length !== 1 ? 'es' : ''} & Revalidate`}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Controls */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowSoftWO}
                onChange={(e) => {
                  setAllowSoftWO(e.target.checked);
                  setExcludedIds(new Set());
                }}
                className="rounded border-slate-300 text-[#1f40cb] focus:ring-[#1f40cb]"
              />
              Allow soft weekly-off override (logs warning)
            </label>
            <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={allowCapStretch}
                onChange={(e) => {
                  setAllowCapStretch(e.target.checked);
                  setExcludedIds(new Set());
                }}
                className="rounded border-slate-300 text-[#1f40cb] focus:ring-[#1f40cb]"
              />
              Allow capacity stretch
            </label>
          </div>
          <select
            value={brandId}
            onChange={(e) => {
              setBrandId(e.target.value);
              setExcludedIds(new Set());
            }}
            className="input-field py-1.5 text-xs w-auto min-w-[180px]"
          >
            <option value="all">All Brands</option>
            {db.brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        {/* Before -> After Impact Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
            <p className="text-[11px] font-medium text-slate-500">Critical Conflicts</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-lg font-bold text-rose-600 tabular-nums">{plan.summary.currentCritical}</span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
              <span className="text-lg font-bold text-emerald-600 tabular-nums">{plan.summary.projectedCritical}</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
            <p className="text-[11px] font-medium text-slate-500">SLA Coverage</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-lg font-bold text-slate-700 tabular-nums">{plan.summary.currentCoveragePct}%</span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
              <span className="text-lg font-bold text-[#1f40cb] tabular-nums">{plan.summary.projectedCoveragePct}%</span>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 p-3.5 bg-emerald-50/60">
            <p className="text-[11px] font-medium text-emerald-800">Proposed Safe Fixes</p>
            <p className="text-xl font-bold text-emerald-700 tabular-nums mt-1">{plan.actions.length}</p>
          </div>
          <div className="rounded-xl border border-amber-200 p-3.5 bg-amber-50/60">
            <p className="text-[11px] font-medium text-amber-800">Needs Human Review</p>
            <p className="text-xl font-bold text-amber-800 tabular-nums mt-1">{plan.unresolved.length}</p>
          </div>
        </div>

        {/* Proposed Actions List */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" /> Proposed Fixes (Uncheck any you wish to skip)
          </h4>
          {plan.actions.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
              {plan.summary.currentCritical === 0 ? (
                <span className="inline-flex items-center gap-2 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4" /> Zero critical conflicts to resolve!
                </span>
              ) : (
                'No safe auto-fixes available with the current constraint toggles. Try allowing soft weekly-off override or capacity stretch, or assign staff manually.'
              )}
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {plan.actions.map((a) => {
                const checked = !excludedIds.has(a.id);
                return (
                  <label
                    key={a.id}
                    className={`flex items-start gap-3 px-4 py-3 text-xs cursor-pointer transition-colors ${
                      checked ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/60 opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAction(a.id)}
                      className="mt-0.5 rounded border-slate-300 text-[#1f40cb] focus:ring-[#1f40cb]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {a.actionType === 'assign_backup' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                            <UserPlus className="w-3 h-3" /> Assign {a.employeeName}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                            <CalendarX className="w-3 h-3" /> Move {a.employeeName} → {a.newStatus}
                          </span>
                        )}
                        <span className="font-semibold text-slate-800">
                          {a.brandName} ({a.processCode})
                        </span>
                        <span className="text-slate-400">• {formatDisplayDate(a.dateStr)}</span>
                        {a.actionType === 'assign_backup' && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                            Score {a.score}
                          </span>
                        )}
                        {a.isWeeklyOffOverride && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[10px]">
                            Soft WO Override
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{a.reasons.join(' · ')}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Unresolved / Needs Human */}
        {plan.unresolved.length > 0 && (
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-2 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Cannot Auto-Resolve Safely ({plan.unresolved.length})
            </h4>
            <div className="border border-amber-200 bg-amber-50/40 rounded-xl divide-y divide-amber-100 max-h-40 overflow-y-auto">
              {plan.unresolved.slice(0, 12).map((u) => (
                <div key={u.conflictId} className="px-4 py-2.5 text-xs">
                  <p className="font-semibold text-amber-900">
                    {u.brandName} ({u.processCode}) • {formatDisplayDate(u.dateStr)} — {u.reason}
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">{u.suggestion}</p>
                </div>
              ))}
              {plan.unresolved.length > 12 && (
                <div className="px-4 py-2 text-[11px] text-amber-800 font-medium">
                  + {plan.unresolved.length - 12} more requiring manual staffing/calendar review.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
