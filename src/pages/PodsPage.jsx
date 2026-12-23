import React, { useState } from 'react';
import { Plus, Edit2, ArrowRightLeft, Crown, Store, Users, Trash2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { getInitials } from '../lib/dateUtils';

const EMPTY_POD = {
  id: '',
  code: '',
  name: '',
  description: '',
  color: '#1f40cb',
  lead_employee_id: null,
  is_active: true,
};

const COLOR_OPTIONS = ['#1f40cb', '#0284c7', '#059669', '#d97706', '#7c3aed', '#e11d48'];

export function PodsPage() {
  const { db, savePod, deletePod, saveEmployee } = useData();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(EMPTY_POD);
  const [moveTarget, setMoveTarget] = useState(null);
  const [moveToPodId, setMoveToPodId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const handleSavePod = async (e) => {
    e.preventDefault();
    await savePod({
      ...editing,
      lead_employee_id: editing.lead_employee_id || null,
    });
    setFormOpen(false);
  };

  const handleMoveEmployee = async () => {
    if (!moveTarget || !moveToPodId) return;
    await saveEmployee({ ...moveTarget, pod_id: moveToPodId, is_pod_lead: false });
    setMoveTarget(null);
  };

  if (!db) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            Organize specialists, leads, and brand portfolios across <strong>{db.pods.length}</strong> operational pods.
          </p>
        </div>
        <button
          onClick={() => {
            setEditing({ ...EMPTY_POD });
            setFormOpen(true);
          }}
          className="btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Create Pod
        </button>
      </div>

      {/* Pod Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {db.pods.map((pod) => {
          const lead = db.employees.find((e) => e.id === pod.lead_employee_id);
          const members = db.employees.filter((e) => e.pod_id === pod.id);
          const brands = db.brands.filter((b) => b.pod_id === pod.id);
          const processCount = db.processes.filter((p) =>
            brands.some((b) => b.id === p.brand_id)
          ).length;

          return (
            <div key={pod.id} className="card overflow-hidden flex flex-col">
              {/* Header */}
              <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className="w-11 h-11 rounded-xl text-white font-bold text-xs flex items-center justify-center shrink-0"
                    style={{ backgroundColor: pod.color || '#4f46e5' }}
                  >
                    {pod.code}
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-900">{pod.name}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">{pod.description}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        Lead: <strong className="text-slate-900">{lead?.full_name || 'Unassigned'}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" /> {members.length} members
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Store className="w-3.5 h-3.5 text-slate-400" /> {brands.length} brands ({processCount} processes)
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => {
                      setEditing({ ...pod });
                      setFormOpen(true);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Edit pod & lead"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(pod)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete pod"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Associated Brands */}
              <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-wrap gap-1.5 items-center">
                <span className="text-[11px] font-semibold uppercase text-slate-400 mr-1">Brands:</span>
                {brands.map((b) => (
                  <span
                    key={b.id}
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-700"
                  >
                    {b.name}
                    <span className="ml-1 text-[10px] text-slate-400">
                      {b.staffing_model === 'single_resource' ? '1P' : 'MP'}
                    </span>
                  </span>
                ))}
                {brands.length === 0 && <span className="text-xs text-slate-400">No brands assigned</span>}
              </div>

              {/* Members */}
              <div className="divide-y divide-slate-100 flex-1 max-h-80 overflow-y-auto">
                {members.map((emp) => (
                  <div key={emp.id} className="px-5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: pod.color || '#4f46e5' }}
                      >
                        {getInitials(emp.full_name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate flex items-center gap-1.5">
                          {emp.full_name}
                          {emp.id === pod.lead_employee_id && (
                            <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          )}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {emp.designation} · WO: {emp.preferred_weekly_off}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setMoveTarget(emp);
                        setMoveToPodId(db.pods.find((p) => p.id !== pod.id)?.id || '');
                      }}
                      className="btn-ghost text-xs py-1 px-2 text-indigo-600 hover:bg-indigo-50"
                      title="Move to another pod"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> Move
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit Pod Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing.id ? `Edit ${editing.name}` : 'Create Operational Pod'}
        size="md"
        footer={
          <>
            <button onClick={() => setFormOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" form="pod-form" className="btn-primary">Save Pod</button>
          </>
        }
      >
        <form id="pod-form" onSubmit={handleSavePod} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label-field">Pod Code</label>
              <input
                required
                className="input-field uppercase"
                value={editing.code}
                onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                placeholder="POD-E"
              />
            </div>
            <div>
              <label className="label-field">Pod Lead</label>
              <select
                className="input-field"
                value={editing.lead_employee_id || ''}
                onChange={(e) => setEditing({ ...editing, lead_employee_id: e.target.value || null })}
              >
                <option value="">Select lead</option>
                {db.employees
                  .filter((e) => e.employment_status !== 'inactive')
                  .map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>
                  ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label-field">Pod Name</label>
            <input
              required
              className="input-field"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              placeholder="Pod Epsilon — Specialty Retail"
            />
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
            <label className="label-field">Theme Color</label>
            <div className="flex items-center gap-2">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setEditing({ ...editing, color: c })}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    editing.color === c ? 'border-slate-900 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </form>
      </Modal>

      {/* Move Employee Modal */}
      <Modal
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        title={`Move ${moveTarget?.full_name}`}
        subtitle="Reassign this employee to a different operational pod."
        size="sm"
        footer={
          <>
            <button onClick={() => setMoveTarget(null)} className="btn-secondary">Cancel</button>
            <button onClick={handleMoveEmployee} className="btn-primary">Confirm Move</button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="label-field">Destination Pod</label>
          <select
            className="input-field"
            value={moveToPodId}
            onChange={(e) => setMoveToPodId(e.target.value)}
          >
            {db.pods
              .filter((p) => p.id !== moveTarget?.pod_id)
              .map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
          </select>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deletePod(deleteTarget.id)}
        title="Delete Pod"
        message={`Remove "${deleteTarget?.name}"? Members and brands will become unassigned.`}
        confirmLabel="Delete Pod"
        danger
      />
    </div>
  );
}
