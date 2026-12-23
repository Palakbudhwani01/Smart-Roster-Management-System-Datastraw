import React, { useMemo, useState } from 'react';
import { Plus, Edit2, Trash2, Search } from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PROCESS_CATALOG, WEEK_DAYS_ORDERED } from '../lib/constants';

const EMPTY_PROC = {
  id: '',
  code: 'CS',
  name: 'Customer Support',
  description: '',
  brand_id: '',
  min_staffing: 1,
  priority: 1,
  incompatible_process_codes: [],
  is_active: true,
};

const EMPTY_RULE = {
  operating_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  sunday_rule: 'off',
  holiday_rule: 'off',
  notes: '',
};

export function ProcessesPage() {
  const { db, saveProcess, deleteProcess } = useData();
  const [search, setSearch] = useState('');
  const [codeFilter, setCodeFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingProc, setEditingProc] = useState(EMPTY_PROC);
  const [editingRule, setEditingRule] = useState(EMPTY_RULE);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const rows = useMemo(() => {
    if (!db) return [];
    return db.processes
      .filter((p) => {
        if (codeFilter !== 'all' && p.code !== codeFilter) return false;
        if (brandFilter !== 'all' && p.brand_id !== brandFilter) return false;
        if (search.trim()) {
          const brand = db.brands.find((b) => b.id === p.brand_id);
          const hay = `${p.code} ${p.name} ${brand?.name || ''}`.toLowerCase();
          if (!hay.includes(search.toLowerCase())) return false;
        }
        return true;
      })
      .map((p) => {
        const brand = db.brands.find((b) => b.id === p.brand_id);
        const rule = db.operating_rules.find((r) => r.brand_id === p.brand_id && r.process_id === p.id);
        const asgs = db.employee_assignments.filter((a) => a.is_active && a.process_id === p.id);
        return { proc: p, brand, rule, asgs };
      });
  }, [db, search, codeFilter, brandFilter]);

  const openEdit = (proc, rule) => {
    setEditingProc({ ...proc });
    setEditingRule(
      rule
        ? { ...rule }
        : {
            operating_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            sunday_rule: 'off',
            holiday_rule: 'off',
            notes: '',
          }
    );
    setFormOpen(true);
  };

  const toggleRuleDay = (day) => {
    setEditingRule((prev) => ({
      ...prev,
      operating_days: prev.operating_days.includes(day)
        ? prev.operating_days.filter((d) => d !== day)
        : [...prev.operating_days, day],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    await saveProcess(editingProc, editingRule);
    setFormOpen(false);
  };

  if (!db) return null;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search process or brand..."
              className="input-field pl-9"
            />
          </div>
          <select value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)} className="input-field w-auto">
            <option value="all">All Process Types</option>
            {Object.values(PROCESS_CATALOG).map((p) => (
              <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
            ))}
          </select>
          <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="input-field w-auto">
            <option value="all">All Brands</option>
            {db.brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        <button
          onClick={() => {
            setEditingProc({ ...EMPTY_PROC, brand_id: db.brands[0]?.id || '' });
            setEditingRule({ ...EMPTY_RULE });
            setFormOpen(true);
          }}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" /> Add Process Rule
        </button>
      </div>

      {/* Info callout demonstrating heterogeneity */}
      <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 px-4 py-3 text-xs text-indigo-900">
        <strong>Independent Process Schedules:</strong> Processes belonging to the same brand can follow completely different operating calendars. For example, <strong>VelvetGlow Skincare</strong> runs Customer Support (CS) 7 days &amp; holidays while Abandoned Cart Conversion (ACC) runs Monday–Saturday only.
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Brand</th>
                <th className="px-4 py-3">Process</th>
                <th className="px-4 py-3">Working Days</th>
                <th className="px-4 py-3">Sunday Rule</th>
                <th className="px-4 py-3">Holiday Rule</th>
                <th className="px-4 py-3">Min Staff</th>
                <th className="px-4 py-3">Assigned Staff</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ proc, brand, rule, asgs }) => (
                <tr key={proc.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 text-xs">{brand?.name || proc.brand_id}</p>
                    <p className="text-[11px] text-slate-400">Priority {proc.priority}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`badge text-[10px] ${PROCESS_CATALOG[proc.code]?.bgClass || 'bg-slate-100 text-slate-600'}`}>
                        {proc.code}
                      </span>
                      <span className="text-xs font-medium text-slate-800">{proc.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {rule?.operating_days?.length === 7
                      ? '7 Days (365)'
                      : (rule?.operating_days || brand?.operating_days || []).join(', ')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`badge text-[11px] ${
                        rule?.sunday_rule === 'working'
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                          : 'bg-slate-100 text-slate-600 ring-slate-200'
                      }`}
                    >
                      {rule?.sunday_rule || 'off'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`badge text-[11px] ${
                        rule?.holiday_rule === 'working'
                          ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                          : rule?.holiday_rule === 'skeleton'
                          ? 'bg-amber-50 text-amber-800 ring-amber-200'
                          : 'bg-slate-100 text-slate-600 ring-slate-200'
                      }`}
                    >
                      {rule?.holiday_rule || 'off'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums text-xs">
                    {proc.min_staffing}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                      {asgs.map((a) => {
                        const emp = db.employees.find((e) => e.id === a.employee_id);
                        return (
                          <span
                            key={a.id}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              a.assignment_role === 'backup'
                                ? 'bg-slate-100 text-slate-500 border border-dashed border-slate-300'
                                : 'bg-indigo-50 text-indigo-700'
                            }`}
                            title={`${emp?.full_name} (${a.assignment_role})`}
                          >
                            {emp?.full_name?.split(' ')[0] || a.employee_id}
                          </span>
                        );
                      })}
                      {asgs.length === 0 && <span className="text-[11px] text-rose-600 font-medium">Unstaffed!</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => openEdit(proc, rule)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title="Edit process rule"
                        aria-label={`Edit ${proc.name} for ${brand?.name || proc.brand_id}`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(proc)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        title="Delete process rule"
                        aria-label={`Delete ${proc.name} for ${brand?.name || proc.brand_id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Process Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProc.id ? `Configure ${editingProc.code} — ${editingProc.name}` : 'Add Operational Process'}
        subtitle="Set process-specific working days, Sunday policy, holiday behavior & minimum staffing."
        size="lg"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" form="proc-form" className="btn-primary">Save Process Rule</button>
          </>
        }
      >
        <form id="proc-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label-field">Brand</label>
              <select
                required
                className="input-field"
                value={editingProc.brand_id}
                onChange={(e) => setEditingProc({ ...editingProc, brand_id: e.target.value })}
              >
                {db.brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Process Type</label>
              <select
                className="input-field"
                value={editingProc.code}
                onChange={(e) => {
                  const code = e.target.value;
                  setEditingProc({
                    ...editingProc,
                    code,
                    name: PROCESS_CATALOG[code]?.name || code,
                  });
                }}
              >
                {Object.values(PROCESS_CATALOG).map((p) => (
                  <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Display Name</label>
              <input
                required
                className="input-field"
                value={editingProc.name}
                onChange={(e) => setEditingProc({ ...editingProc, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label-field">Min Staffing</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  className="input-field"
                  value={editingProc.min_staffing}
                  onChange={(e) => setEditingProc({ ...editingProc, min_staffing: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label-field">Priority (1=High)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="input-field"
                  value={editingProc.priority}
                  onChange={(e) => setEditingProc({ ...editingProc, priority: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <label className="label-field">Sunday Rule</label>
              <select
                className="input-field"
                value={editingRule.sunday_rule}
                onChange={(e) => setEditingRule({ ...editingRule, sunday_rule: e.target.value })}
              >
                <option value="working">Working (Mandatory Coverage)</option>
                <option value="off">Off (Not Required)</option>
                <option value="reduced">Reduced Operations</option>
              </select>
            </div>
            <div>
              <label className="label-field">Public Holiday Rule</label>
              <select
                className="input-field"
                value={editingRule.holiday_rule}
                onChange={(e) => setEditingRule({ ...editingRule, holiday_rule: e.target.value })}
              >
                <option value="working">Working (365-Day SLA)</option>
                <option value="off">Off (Holiday Closed)</option>
                <option value="skeleton">Skeleton Coverage</option>
              </select>
            </div>
          </div>

          <div>
            <label className="label-field">Working Days</label>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS_ORDERED.map((d) => {
                const on = editingRule.operating_days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleRuleDay(d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      on
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="label-field">Notes</label>
            <input
              className="input-field"
              value={editingRule.notes || ''}
              onChange={(e) => setEditingRule({ ...editingRule, notes: e.target.value })}
              placeholder="e.g. No outbound calls on Sundays"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteProcess(deleteTarget.id)}
        title="Delete Process Rule"
        message={`Delete "${deleteTarget?.name}" (${deleteTarget?.code})? Associated employee assignments for this process will also be removed.`}
        confirmLabel="Delete Process"
        danger
      />
    </div>
  );
}
