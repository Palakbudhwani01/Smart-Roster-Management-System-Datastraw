import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Eye,
  UserX,
  UserCheck,
  Trash2,
  Layers,
  Filter,
  RotateCw,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusBadge } from '../components/ui/Common';
import { FULL_DAYS_ORDERED, PROCESS_CATALOG } from '../lib/constants';
import { getInitials } from '../lib/dateUtils';

const EMPTY_EMP = {
  id: '',
  employee_code: '',
  full_name: '',
  email: '',
  phone: '',
  designation: 'Brand Operations Specialist',
  pod_id: 'pod-alpha',
  is_pod_lead: false,
  employment_status: 'active',
  preferred_weekly_off: 'Sunday',
  skills: ['CS'],
  max_brands_per_day: 2,
  max_processes_per_day: 3,
  joined_date: '2026-12-01',
};

export function EmployeesPage() {
  const { db, saveEmployee, deactivateEmployee, saveProcess, upsertAssignment, removeAssignment } = useData();
  const [search, setSearch] = useState('');
  const [podFilter, setPodFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [processFilter, setProcessFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(EMPTY_EMP);
  const [isRotating, setIsRotating] = useState(false);
  const [rotationPattern, setRotationPattern] = useState(['Sunday', 'Monday']);
  const [weeklyOffHard, setWeeklyOffHard] = useState(false);

  const [detailEmp, setDetailEmp] = useState(null);
  const [newAsgBrand, setNewAsgBrand] = useState('');
  const [newAsgProc, setNewAsgProc] = useState('');
  const [newAsgRole, setNewAsgRole] = useState('primary');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const filteredEmployees = useMemo(() => {
    if (!db) return [];
    const q = search.trim().toLowerCase();
    return db.employees.filter((emp) => {
      if (podFilter !== 'all' && emp.pod_id !== podFilter) return false;

      const empAsgs = db.employee_assignments.filter((a) => a.is_active && a.employee_id === emp.id);
      if (brandFilter !== 'all' && !empAsgs.some((a) => a.brand_id === brandFilter)) return false;
      if (
        processFilter !== 'all' &&
        !empAsgs.some((a) => {
          const p = db.processes.find((x) => x.id === a.process_id);
          return p?.code === processFilter;
        })
      ) {
        return false;
      }

      if (q) {
        const hay = `${emp.employee_code} ${emp.full_name} ${emp.email} ${emp.designation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [db, search, podFilter, brandFilter, processFilter]);

  const openAdd = () => {
    setEditingEmp({ ...EMPTY_EMP, pod_id: db.pods[0]?.id || '' });
    setIsRotating(false);
    setRotationPattern(['Sunday', 'Monday']);
    setWeeklyOffHard(false);
    setFormOpen(true);
  };

  const openEdit = (emp) => {
    const avail = db.employee_availability.find((a) => a.employee_id === emp.id);
    setEditingEmp({ ...emp });
    setIsRotating(Boolean(avail?.is_rotating));
    setRotationPattern(avail?.rotation_pattern?.length ? avail.rotation_pattern : [emp.preferred_weekly_off]);
    setWeeklyOffHard(Boolean(avail?.weekly_off_is_hard_constraint));
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const availOverride = {
      weekly_off_days: [editingEmp.preferred_weekly_off],
      is_rotating: isRotating,
      rotation_pattern: isRotating ? rotationPattern : [],
      rotation_anchor_date: isRotating ? '2026-12-01' : null,
      weekly_off_is_hard_constraint: weeklyOffHard,
      unavailable_dates:
        db.employee_availability.find((a) => a.employee_id === editingEmp.id)?.unavailable_dates || [],
      notes: isRotating
        ? `Rotates weekly across ${rotationPattern.join(' → ')}`
        : `Prefers ${editingEmp.preferred_weekly_off} off`,
    };
    await saveEmployee(editingEmp, availOverride);
    setFormOpen(false);
  };

  const toggleSkill = (code) => {
    setEditingEmp((prev) => {
      const has = prev.skills.includes(code);
      return {
        ...prev,
        skills: has ? prev.skills.filter((s) => s !== code) : [...prev.skills, code],
      };
    });
  };

  const toggleRotDay = (day) => {
    setRotationPattern((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleAddAssignment = async () => {
    if (!detailEmp || !newAsgBrand || !newAsgProc) return;
    let targetProcId = newAsgProc;
    if (newAsgProc.startsWith('CREATE:')) {
      const code = newAsgProc.replace('CREATE:', '');
      const meta = PROCESS_CATALOG[code];
      const brandObj = db.brands.find((b) => b.id === newAsgBrand);
      const createdProc = await saveProcess(
        {
          code,
          name: meta?.name || code,
          description: `${meta?.name || code} for ${brandObj?.name || newAsgBrand}`,
          brand_id: newAsgBrand,
          min_staffing: 1,
          priority: code === 'CS' ? 1 : code === 'RET' ? 3 : 2,
        },
        {
          operating_days: brandObj?.operating_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
          sunday_rule: (brandObj?.operating_days || []).includes('Sun') ? 'working' : 'off',
          holiday_rule: brandObj?.operates_on_holidays ? 'working' : 'off',
          notes: '',
        }
      );
      targetProcId = createdProc.id;
    }
    await upsertAssignment({
      employee_id: detailEmp.id,
      brand_id: newAsgBrand,
      process_id: targetProcId,
      assignment_role: newAsgRole,
      capacity_weight: newAsgRole === 'primary' ? 1 : 0.5,
    });
    setNewAsgProc('');
  };

  if (!db) return null;

  const brandProcs = db.processes.filter((p) => p.brand_id === newAsgBrand);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, email..."
              className="input-field pl-9"
            />
          </div>

          <select
            value={podFilter}
            onChange={(e) => setPodFilter(e.target.value)}
            className="input-field w-auto min-w-[160px]"
          >
            <option value="all">All Pods</option>
            {db.pods.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="input-field w-auto min-w-[170px]"
          >
            <option value="all">All Brands</option>
            {db.brands.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>

          <select
            value={processFilter}
            onChange={(e) => setProcessFilter(e.target.value)}
            className="input-field w-auto min-w-[140px]"
          >
            <option value="all">All Processes</option>
            {Object.values(PROCESS_CATALOG).map((p) => (
              <option key={p.code} value={p.code}>{p.code} — {p.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-medium text-slate-500">
            Showing <strong className="text-slate-800">{filteredEmployees.length}</strong> of {db.employees.length}
          </span>
          <button onClick={openAdd} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Pod & Lead</th>
                <th className="px-4 py-3">Assigned Brands</th>
                <th className="px-4 py-3">Processes</th>
                <th className="px-4 py-3">Weekly Off</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.map((emp) => {
                const pod = db.pods.find((p) => p.id === emp.pod_id);
                const lead = db.employees.find((e) => e.id === pod?.lead_employee_id);
                const avail = db.employee_availability.find((a) => a.employee_id === emp.id);
                const empAsgs = db.employee_assignments.filter((a) => a.is_active && a.employee_id === emp.id);
                const brandIds = [...new Set(empAsgs.map((a) => a.brand_id))];
                const procCodes = [
                  ...new Set(
                    empAsgs
                      .map((a) => db.processes.find((p) => p.id === a.process_id)?.code)
                      .filter(Boolean)
                  ),
                ];

                const statusBadge = {
                  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
                  on_notice: 'bg-amber-50 text-amber-800 ring-amber-200',
                  inactive: 'bg-slate-100 text-slate-500 ring-slate-200',
                }[emp.employment_status];

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                          style={{ backgroundColor: pod?.color || '#4f46e5' }}
                        >
                          {getInitials(emp.full_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-slate-900 truncate">{emp.full_name}</p>
                            {emp.is_pod_lead && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200">
                                LEAD
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {emp.employee_code} · {emp.designation}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-slate-800">{pod?.code || 'Unassigned'}</p>
                      <p className="text-[11px] text-slate-500">Lead: {lead?.full_name || '—'}</p>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-[230px]">
                        {brandIds.length === 0 ? (
                          <span className="text-xs text-slate-400">No brands mapped</span>
                        ) : (
                          brandIds.slice(0, 3).map((bid) => {
                            const b = db.brands.find((x) => x.id === bid);
                            return (
                              <span
                                key={bid}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                                title={b?.name}
                              >
                                {b?.brand_code || bid}
                              </span>
                            );
                          })
                        )}
                        {brandIds.length > 3 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                            +{brandIds.length - 3}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {procCodes.map((code) => (
                          <span
                            key={code}
                            className={`badge text-[10px] ${PROCESS_CATALOG[code]?.bgClass || 'bg-slate-100 text-slate-600'}`}
                          >
                            {code}
                          </span>
                        ))}
                        {procCodes.length === 0 && <span className="text-xs text-slate-400">—</span>}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-slate-800 flex items-center gap-1">
                        {avail?.is_rotating && <RotateCw className="w-3 h-3 text-indigo-500" />}
                        {emp.preferred_weekly_off}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {avail?.is_rotating ? 'Rotating' : 'Fixed'} · Cap {emp.max_brands_per_day}B/{emp.max_processes_per_day}P
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <StatusBadge className={statusBadge}>
                        {emp.employment_status.replace('_', ' ')}
                      </StatusBadge>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => {
                            setDetailEmp(emp);
                            setNewAsgBrand(db.brands[0]?.id || '');
                            setNewAsgProc('');
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                          title="View details & manage brand/process assignments"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(emp)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit employee"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deactivateEmployee(emp.id, false)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                          title={emp.employment_status === 'inactive' ? 'Reactivate' : 'Deactivate'}
                        >
                          {emp.employment_status === 'inactive' ? (
                            <UserCheck className="w-4 h-4" />
                          ) : (
                            <UserX className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => setDeleteTarget(emp)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                          title="Delete permanently"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredEmployees.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                    <Filter className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    No employees match your active filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Employee Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingEmp.id ? `Edit ${editingEmp.full_name}` : 'Add New Employee'}
        subtitle="Configure profile, pod assignment, capacity limits & weekly-off preferences."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setFormOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" form="emp-form" className="btn-primary">
              {editingEmp.id ? 'Save Changes' : 'Create Employee'}
            </button>
          </>
        }
      >
        <form id="emp-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label-field">Full Name</label>
              <input
                required
                className="input-field"
                value={editingEmp.full_name}
                onChange={(e) => setEditingEmp({ ...editingEmp, full_name: e.target.value })}
                placeholder="e.g. Aarav Mehta"
              />
            </div>
            <div>
              <label className="label-field">Email</label>
              <input
                required
                type="email"
                className="input-field"
                value={editingEmp.email}
                onChange={(e) => setEditingEmp({ ...editingEmp, email: e.target.value })}
                placeholder="name@datastraw.example"
              />
            </div>
            <div>
              <label className="label-field">Designation</label>
              <input
                required
                className="input-field"
                value={editingEmp.designation}
                onChange={(e) => setEditingEmp({ ...editingEmp, designation: e.target.value })}
              />
            </div>
            <div>
              <label className="label-field">Assigned Pod</label>
              <select
                className="input-field"
                value={editingEmp.pod_id || ''}
                onChange={(e) => setEditingEmp({ ...editingEmp, pod_id: e.target.value || null })}
              >
                <option value="">Unassigned</option>
                {db.pods.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Employment Status</label>
              <select
                className="input-field"
                value={editingEmp.employment_status}
                onChange={(e) => setEditingEmp({ ...editingEmp, employment_status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="on_notice">On Notice</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="label-field">Preferred Weekly Off</label>
              <select
                className="input-field"
                value={editingEmp.preferred_weekly_off}
                onChange={(e) => setEditingEmp({ ...editingEmp, preferred_weekly_off: e.target.value })}
              >
                {FULL_DAYS_ORDERED.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Max Brands / Day</label>
              <input
                type="number"
                min={1}
                max={8}
                className="input-field"
                value={editingEmp.max_brands_per_day}
                onChange={(e) => setEditingEmp({ ...editingEmp, max_brands_per_day: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label-field">Max Processes / Day</label>
              <input
                type="number"
                min={1}
                max={8}
                className="input-field"
                value={editingEmp.max_processes_per_day}
                onChange={(e) => setEditingEmp({ ...editingEmp, max_processes_per_day: Number(e.target.value) })}
              />
            </div>
          </div>

          <div>
            <label className="label-field">Trained Process Skills</label>
            <div className="flex flex-wrap gap-2">
              {Object.values(PROCESS_CATALOG).map((p) => {
                const active = editingEmp.skills.includes(p.code);
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => toggleSkill(p.code)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {p.code} — {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={editingEmp.is_pod_lead}
                onChange={(e) => setEditingEmp({ ...editingEmp, is_pod_lead: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Assign as Pod Lead for selected pod
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isRotating}
                onChange={(e) => setIsRotating(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Enable rotating weekly-off pattern
            </label>
            {isRotating && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {FULL_DAYS_ORDERED.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleRotDay(day)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                      rotationPattern.includes(day)
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                        : 'bg-white text-slate-500 border-slate-200'
                    }`}
                  >
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-start gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={weeklyOffHard}
                onChange={(e) => setWeeklyOffHard(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
              />
              <span>
                Treat weekly off as a <strong>mandatory hard constraint</strong> (never override even if understaffed)
              </span>
            </label>
          </div>
        </form>
      </Modal>

      {/* Employee Details & Multi-Brand Assignments Modal */}
      <Modal
        open={Boolean(detailEmp)}
        onClose={() => setDetailEmp(null)}
        title={detailEmp ? `${detailEmp.full_name} (${detailEmp.employee_code})` : ''}
        subtitle={detailEmp ? `${detailEmp.designation} • ${detailEmp.email}` : ''}
        size="xl"
      >
        {detailEmp && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/70">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Pod</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {db.pods.find((p) => p.id === detailEmp.pod_id)?.code || '—'}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/70">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Weekly Off</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">{detailEmp.preferred_weekly_off}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/70">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Capacity</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {detailEmp.max_brands_per_day}B / {detailEmp.max_processes_per_day}P
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/70">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Skills</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">{detailEmp.skills.join(', ')}</p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-2.5">
                <Layers className="w-4 h-4 text-indigo-500" /> Assigned Brands & Processes
              </h4>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Brand</th>
                      <th className="px-3 py-2">Process</th>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {db.employee_assignments
                      .filter((a) => a.is_active && a.employee_id === detailEmp.id)
                      .map((asg) => {
                        const brand = db.brands.find((b) => b.id === asg.brand_id);
                        const proc = db.processes.find((p) => p.id === asg.process_id);
                        return (
                          <tr key={asg.id}>
                            <td className="px-3 py-2.5 font-medium text-slate-800">{brand?.name || asg.brand_id}</td>
                            <td className="px-3 py-2.5 text-slate-600">{proc ? `${proc.code} — ${proc.name}` : asg.process_id}</td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`badge text-[10px] ${
                                  asg.assignment_role === 'primary'
                                    ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                                    : asg.assignment_role === 'secondary'
                                    ? 'bg-sky-50 text-sky-700 ring-sky-200'
                                    : 'bg-slate-100 text-slate-600 ring-slate-200'
                                }`}
                              >
                                {asg.assignment_role}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                onClick={() => removeAssignment(asg.id)}
                                className="text-rose-600 hover:underline font-medium"
                              >
                                Unassign
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Add new brand/process mapping */}
              <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 grid sm:grid-cols-4 gap-2.5 items-end">
                <div>
                  <label className="label-field">Brand</label>
                  <select
                    className="input-field py-1.5"
                    value={newAsgBrand}
                    onChange={(e) => {
                      setNewAsgBrand(e.target.value);
                      setNewAsgProc('');
                    }}
                  >
                    <option value="">Select brand</option>
                    {db.brands.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label-field">Process</label>
                  <select
                    className="input-field py-1.5"
                    value={newAsgProc}
                    onChange={(e) => setNewAsgProc(e.target.value)}
                    disabled={!newAsgBrand}
                  >
                    <option value="">Select process</option>
                    {brandProcs.length > 0 && (
                      <optgroup label="Configured Processes">
                        {brandProcs.map((p) => (
                          <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                        ))}
                      </optgroup>
                    )}
                    {newAsgBrand &&
                      Object.values(PROCESS_CATALOG).some(
                        (cat) => !brandProcs.some((p) => p.code === cat.code)
                      ) && (
                        <optgroup label="Create &amp; Assign Process">
                          {Object.values(PROCESS_CATALOG)
                            .filter((cat) => !brandProcs.some((p) => p.code === cat.code))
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
                  <select
                    className="input-field py-1.5"
                    value={newAsgRole}
                    onChange={(e) => setNewAsgRole(e.target.value)}
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="backup">Backup</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleAddAssignment}
                  disabled={!newAsgBrand || !newAsgProc}
                  className="btn-primary py-1.5"
                >
                  <Plus className="w-4 h-4" /> Assign
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deactivateEmployee(deleteTarget.id, true)}
        title="Delete Employee Record"
        message={`Permanently delete ${deleteTarget?.full_name}? Consider deactivating instead to preserve roster history.`}
        confirmLabel="Delete Permanently"
        danger
      />
    </div>
  );
}
