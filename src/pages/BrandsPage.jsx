import React, { useMemo, useState } from 'react';
import { Plus, Edit2, Trash2, Search, CalendarCheck, ShieldAlert, UserPlus, Power } from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusBadge } from '../components/ui/Common';
import { PROCESS_CATALOG, WEEK_DAYS_ORDERED } from '../lib/constants';

const EMPTY_BRAND = {
  id: '',
  brand_code: '',
  name: '',
  category: 'D2C',
  description: '',
  pod_id: 'pod-alpha',
  staffing_model: 'single_resource',
  operating_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  operates_on_holidays: false,
  is_active: true,
};

export function BrandsPage() {
  const { db, activeRoster, saveBrand, deleteBrand, saveProcess, upsertAssignment, removeAssignment } = useData();
  const [search, setSearch] = useState('');
  const [podFilter, setPodFilter] = useState('all');
  const [modelFilter, setModelFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(EMPTY_BRAND);
  const [initialProcCodes, setInitialProcCodes] = useState(['CS']);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [manageBrand, setManageBrand] = useState(null);
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignProcId, setAssignProcId] = useState('');
  const [assignRole, setAssignRole] = useState('primary');

  const brandStats = useMemo(() => {
    if (!db) return [];
    const rId = activeRoster?.id;
    const conflicts = (db.scheduling_conflicts || []).filter((c) => !rId || c.roster_id === rId);

    return db.brands
      .filter((b) => {
        if (podFilter !== 'all' && b.pod_id !== podFilter) return false;
        if (modelFilter !== 'all' && b.staffing_model !== modelFilter) return false;
        if (search.trim()) {
          const hay = `${b.name} ${b.brand_code} ${b.category} ${b.description}`.toLowerCase();
          if (!hay.includes(search.toLowerCase())) return false;
        }
        return true;
      })
      .map((brand) => {
        const pod = db.pods.find((p) => p.id === brand.pod_id);
        const procs = db.processes.filter((p) => p.brand_id === brand.id && p.is_active);
        const asgs = db.employee_assignments.filter((a) => a.is_active && a.brand_id === brand.id);
        const primaryStaffIds = [...new Set(asgs.filter((a) => a.assignment_role !== 'backup').map((a) => a.employee_id))];
        const allStaffIds = [...new Set(asgs.map((a) => a.employee_id))];
        const minTotal = procs.reduce((s, p) => s + (p.min_staffing || 0), 0);
        const brandCrit = conflicts.filter((c) => c.brand_id === brand.id && c.severity === 'critical').length;
        return { brand, pod, procs, primaryStaffIds, allStaffIds, minTotal, brandCrit };
      });
  }, [db, activeRoster, search, podFilter, modelFilter]);

  const singlePct = useMemo(() => {
    if (!db?.brands.length) return 0;
    const single = db.brands.filter((b) => b.staffing_model === 'single_resource').length;
    return Math.round((single / db.brands.length) * 100);
  }, [db]);

  const toggleDay = (day) => {
    setEditing((prev) => ({
      ...prev,
      operating_days: prev.operating_days.includes(day)
        ? prev.operating_days.filter((d) => d !== day)
        : [...prev.operating_days, day],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const isNew = !editing.id;
    const saved = await saveBrand({
      ...editing,
      pod_id: editing.pod_id || null,
      brand_code: (editing.brand_code || editing.name.slice(0, 3)).toUpperCase(),
    });
    if (isNew && saved?.id && initialProcCodes.length > 0) {
      for (const code of initialProcCodes) {
        const meta = PROCESS_CATALOG[code];
        await saveProcess(
          {
            code,
            name: meta?.name || code,
            description: `${meta?.name || code} for ${saved.name}`,
            brand_id: saved.id,
            min_staffing: 1,
            priority: code === 'CS' ? 1 : code === 'RET' ? 3 : 2,
          },
          {
            operating_days: saved.operating_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            sunday_rule: (saved.operating_days || []).includes('Sun') ? 'working' : 'off',
            holiday_rule: saved.operates_on_holidays ? 'working' : 'off',
            notes: '',
          }
        );
      }
    }
    setFormOpen(false);
  };

  if (!db) return null;

  return (
    <div className="space-y-5">
      {/* Header summary strip */}
      <div className="card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search brand name or code..."
              className="input-field pl-9"
            />
          </div>
          <select value={podFilter} onChange={(e) => setPodFilter(e.target.value)} className="input-field w-auto">
            <option value="all">All Pods</option>
            {db.pods.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select value={modelFilter} onChange={(e) => setModelFilter(e.target.value)} className="input-field w-auto">
            <option value="all">All Staffing Models</option>
            <option value="single_resource">Single-Resource ({singlePct}%)</option>
            <option value="multi_resource">Multi-Resource ({100 - singlePct}%)</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
            Distribution: {singlePct}% Single / {100 - singlePct}% Multi
          </span>
          <button
            onClick={() => {
              setEditing({ ...EMPTY_BRAND, pod_id: db.pods[0]?.id || '' });
              setInitialProcCodes(['CS']);
              setFormOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" /> Add Brand
          </button>
        </div>
      </div>

      {/* Brand Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {brandStats.map(({ brand, pod, procs, primaryStaffIds, allStaffIds, minTotal, brandCrit }) => (
          <div key={brand.id} className="card-hover p-5 flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0"
                  style={{ backgroundColor: pod?.color || '#4f46e5' }}
                >
                  {brand.brand_code}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 truncate">{brand.name}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {brand.category} · {pod?.code || 'Unassigned'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => {
                    setManageBrand(brand);
                    setAssignEmpId(db.employees.find((e) => e.pod_id === brand.pod_id && e.employment_status !== 'inactive')?.id || db.employees[0]?.id || '');
                    setAssignProcId(procs[0]?.id || 'CREATE:CS');
                    setAssignRole('primary');
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-indigo-50 hover:text-indigo-700"
                  title="Assign employees to this brand"
                >
                  <UserPlus className="w-4 h-4" />
                </button>
                <button
                  onClick={() => saveBrand({ ...brand, is_active: !brand.is_active })}
                  className={`p-1.5 rounded-lg transition-colors ${
                    brand.is_active
                      ? 'text-slate-400 hover:bg-amber-50 hover:text-amber-700'
                      : 'text-emerald-600 hover:bg-emerald-50'
                  }`}
                  title={brand.is_active ? 'Deactivate brand' : 'Reactivate brand'}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setEditing({ ...brand });
                    setFormOpen(true);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Edit brand"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setDeleteTarget(brand)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete brand"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-600 mt-3 line-clamp-2 leading-relaxed flex-1">
              {brand.description || 'No description configured.'}
            </p>

            <div className="flex flex-wrap items-center gap-1.5 mt-3">
              <StatusBadge
                className={
                  brand.staffing_model === 'single_resource'
                    ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                    : 'bg-sky-50 text-sky-700 ring-sky-200'
                }
              >
                {brand.staffing_model === 'single_resource' ? 'Single-Resource' : 'Multi-Resource'}
              </StatusBadge>
              <StatusBadge className="bg-slate-100 text-slate-600 ring-slate-200">
                <CalendarCheck className="w-3 h-3" />
                {brand.operating_days.length === 7 ? '365-Day' : brand.operating_days.join('/')}
              </StatusBadge>
              {brandCrit > 0 && (
                <StatusBadge className="bg-rose-50 text-rose-700 ring-rose-200">
                  <ShieldAlert className="w-3 h-3" /> {brandCrit} Gap{brandCrit > 1 ? 's' : ''}
                </StatusBadge>
              )}
            </div>

            {/* Process pills */}
            <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {procs.map((p) => (
                  <span
                    key={p.id}
                    className={`badge text-[10px] ${PROCESS_CATALOG[p.code]?.bgClass || 'bg-slate-100 text-slate-600'}`}
                    title={`${p.name} (Min staff: ${p.min_staffing})`}
                  >
                    {p.code} · Min {p.min_staffing}
                  </span>
                ))}
                {procs.length === 0 && <span className="text-[11px] text-slate-400">No processes configured</span>}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="truncate">
                  Core:{' '}
                  <strong className="text-slate-800">
                    {primaryStaffIds.length
                      ? primaryStaffIds
                          .map((id) => db.employees.find((e) => e.id === id)?.full_name?.split(' ')[0] || id)
                          .join(', ')
                      : 'None'}
                  </strong>
                </span>
                <span className="shrink-0 ml-2">
                  {allStaffIds.length} total / {minTotal} min seats
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing.id ? `Edit ${editing.name}` : 'Add Client Brand'}
        subtitle="Define brand calendar, pod ownership, and staffing model."
        size="lg"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" form="brand-form" className="btn-primary">Save Brand</button>
          </>
        }
      >
        <form id="brand-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label-field">Brand Name</label>
              <input
                required
                className="input-field"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g. VelvetGlow Skincare"
              />
            </div>
            <div>
              <label className="label-field">Brand Code</label>
              <input
                required
                maxLength={5}
                className="input-field uppercase"
                value={editing.brand_code}
                onChange={(e) => setEditing({ ...editing, brand_code: e.target.value.toUpperCase() })}
                placeholder="VGS"
              />
            </div>
            <div>
              <label className="label-field">Category</label>
              <input
                className="input-field"
                value={editing.category}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              />
            </div>
            <div>
              <label className="label-field">Assigned Pod</label>
              <select
                className="input-field"
                value={editing.pod_id || ''}
                onChange={(e) => setEditing({ ...editing, pod_id: e.target.value || null })}
              >
                {db.pods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Staffing Model</label>
              <select
                className="input-field"
                value={editing.staffing_model}
                onChange={(e) => setEditing({ ...editing, staffing_model: e.target.value })}
              >
                <option value="single_resource">Single-Resource (1 Dedicated Employee)</option>
                <option value="multi_resource">Multi-Resource (2–3+ Employees)</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.operates_on_holidays}
                  onChange={(e) => setEditing({ ...editing, operates_on_holidays: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Default: operates on public holidays
              </label>
            </div>
          </div>

          <div>
            <label className="label-field">Description</label>
            <textarea
              rows={2}
              className="input-field"
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
          </div>

          <div>
            <label className="label-field">Brand Operating Calendar</label>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS_ORDERED.map((d) => {
                const on = editing.operating_days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleDay(d)}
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

          {!editing.id && (
            <div>
              <label className="label-field">Initial Processes to Configure</label>
              <div className="flex flex-wrap gap-2">
                {Object.values(PROCESS_CATALOG).map((p) => {
                  const selected = initialProcCodes.includes(p.code);
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() =>
                        setInitialProcCodes((prev) =>
                          selected ? prev.filter((c) => c !== p.code) : [...prev, p.code]
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {p.code} — {p.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Pre-creates selected process rules using this brand&apos;s operating calendar so you can assign staff immediately.
              </p>
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteBrand(deleteTarget.id)}
        title="Delete Brand"
        message={`Delete "${deleteTarget?.name}" along with its processes and assignment links?`}
        confirmLabel="Delete Brand"
        danger
      />

      {/* Brand Employee Assignment Modal */}
      <Modal
        open={Boolean(manageBrand)}
        onClose={() => setManageBrand(null)}
        title={manageBrand ? `Manage Staff — ${manageBrand.name}` : ''}
        subtitle="Assign primary, secondary, or backup specialists to processes under this brand."
        size="lg"
      >
        {manageBrand && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Employee</th>
                    <th className="px-3 py-2">Process</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {db.employee_assignments.filter((a) => a.is_active && a.brand_id === manageBrand.id).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-slate-400">
                        No staff assigned yet — pick an employee &amp; process below.
                      </td>
                    </tr>
                  ) : (
                    db.employee_assignments
                      .filter((a) => a.is_active && a.brand_id === manageBrand.id)
                      .map((a) => {
                        const emp = db.employees.find((e) => e.id === a.employee_id);
                        const proc = db.processes.find((p) => p.id === a.process_id);
                        return (
                          <tr key={a.id}>
                            <td className="px-3 py-2 font-medium text-slate-800">{emp?.full_name || a.employee_id}</td>
                            <td className="px-3 py-2 text-slate-600">{proc ? `${proc.code} — ${proc.name}` : a.process_id}</td>
                            <td className="px-3 py-2 capitalize">{a.assignment_role}</td>
                            <td className="px-3 py-2 text-right">
                              <button onClick={() => removeAssignment(a.id)} className="text-rose-600 hover:underline font-medium">
                                Remove
                              </button>
                            </td>
                          </tr>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid sm:grid-cols-4 gap-2.5 items-end rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div>
                <label className="label-field">Employee</label>
                <select className="input-field py-1.5 text-xs" value={assignEmpId} onChange={(e) => setAssignEmpId(e.target.value)}>
                  {db.employees.filter((e) => e.employment_status !== 'inactive').map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-field">Process</label>
                <select className="input-field py-1.5 text-xs" value={assignProcId} onChange={(e) => setAssignProcId(e.target.value)}>
                  <option value="">Select process</option>
                  {db.processes.filter((p) => p.brand_id === manageBrand.id).length > 0 && (
                    <optgroup label="Configured Processes">
                      {db.processes
                        .filter((p) => p.brand_id === manageBrand.id)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {Object.values(PROCESS_CATALOG).some(
                    (cat) => !db.processes.some((p) => p.brand_id === manageBrand.id && p.code === cat.code)
                  ) && (
                    <optgroup label="Create &amp; Assign Process">
                      {Object.values(PROCESS_CATALOG)
                        .filter(
                          (cat) => !db.processes.some((p) => p.brand_id === manageBrand.id && p.code === cat.code)
                        )
                        .map((cat) => (
                          <option key={`CREATE:${cat.code}`} value={`CREATE:${cat.code}`}>
                            + {cat.code} — {cat.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
              </div>
              <div>
                <label className="label-field">Role</label>
                <select className="input-field py-1.5 text-xs" value={assignRole} onChange={(e) => setAssignRole(e.target.value)}>
                  <option value="primary">Primary</option>
                  <option value="secondary">Secondary</option>
                  <option value="backup">Backup</option>
                </select>
              </div>
              <button
                type="button"
                disabled={!assignEmpId || !assignProcId}
                onClick={async () => {
                  let targetProcessId = assignProcId;
                  if (assignProcId.startsWith('CREATE:')) {
                    const code = assignProcId.replace('CREATE:', '');
                    const meta = PROCESS_CATALOG[code];
                    const createdProc = await saveProcess(
                      {
                        code,
                        name: meta?.name || code,
                        description: `${meta?.name || code} for ${manageBrand.name}`,
                        brand_id: manageBrand.id,
                        min_staffing: 1,
                        priority: code === 'CS' ? 1 : code === 'RET' ? 3 : 2,
                      },
                      {
                        operating_days: manageBrand.operating_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
                        sunday_rule: (manageBrand.operating_days || []).includes('Sun') ? 'working' : 'off',
                        holiday_rule: manageBrand.operates_on_holidays ? 'working' : 'off',
                        notes: '',
                      }
                    );
                    targetProcessId = createdProc.id;
                    setAssignProcId(createdProc.id);
                  }
                  await upsertAssignment({
                    employee_id: assignEmpId,
                    brand_id: manageBrand.id,
                    process_id: targetProcessId,
                    assignment_role: assignRole,
                    capacity_weight: assignRole === 'primary' ? 1 : 0.5,
                  });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <UserPlus className="w-3.5 h-3.5" /> Assign
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
