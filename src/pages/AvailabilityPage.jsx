import React, { useMemo, useState } from 'react';
import {
  Plus,
  Check,
  X,
  CalendarOff,
  CalendarDays,
  RotateCw,
  Trash2,
  ShieldAlert,
  UserPlus,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { Modal } from '../components/ui/Modal';
import { StatusBadge } from '../components/ui/Common';
import { FULL_DAYS_ORDERED, PROCESS_CATALOG, SEVERITY_STYLES } from '../lib/constants';
import { formatDisplayDate } from '../lib/dateUtils';
import { suggestBackupEmployees } from '../engine/scheduler';

export function AvailabilityPage() {
  const {
    db,
    createLeaveRequest,
    reviewLeaveRequest,
    saveAvailability,
    saveHoliday,
    deleteHoliday,
    assignBackupForConflict,
  } = useData();

  const [tab, setTab] = useState('leaves'); // 'leaves' | 'weekly_offs' | 'holidays'
  const [leaveFilter, setLeaveFilter] = useState('all');

  // Leave request modal
  const [leaveModal, setLeaveModal] = useState(false);
  const [newLeave, setNewLeave] = useState({
    employee_id: '',
    leave_type: 'leave',
    start_date: '2026-12-28',
    end_date: '2026-12-28',
    reason: '',
    status: 'pending',
  });

  // Holiday modal
  const [holidayModal, setHolidayModal] = useState(false);
  const [newHoliday, setNewHoliday] = useState({
    id: '',
    name: '',
    holiday_date: '2026-12-25',
    description: '',
    applies_to_all_brands: true,
    brand_ids: [],
    process_codes: [],
  });

  // Section 13 Change Management Impact Modal
  const [impactModal, setImpactModal] = useState(null);
  const [busyConflictId, setBusyConflictId] = useState(null);

  const filteredLeaves = useMemo(() => {
    if (!db) return [];
    return [...db.leave_requests]
      .filter((l) => {
        if (leaveFilter === 'pending') return l.status === 'pending';
        if (leaveFilter === 'approved') return l.status === 'approved';
        if (leaveFilter === 'rejected') return l.status === 'rejected';
        if (leaveFilter === 'comp_off') return l.leave_type === 'comp_off';
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return a.start_date.localeCompare(b.start_date);
      });
  }, [db, leaveFilter]);

  const handleReviewLeave = async (leaveId, status) => {
    const impact = await reviewLeaveRequest(leaveId, status);
    if (status === 'approved' && impact) {
      setImpactModal(impact);
    }
  };

  const handleAssignBackupInModal = async (conflict, backupEmpId) => {
    setBusyConflictId(conflict.id);
    try {
      const reval = await assignBackupForConflict({ conflict, backupEmployeeId: backupEmpId });
      if (reval && impactModal) {
        // Refresh remaining open critical conflicts on the affected dates from real revalidation output!
        const remaining = reval.conflicts.filter(
          (c) =>
            c.severity === 'critical' &&
            impactModal.affectedDates.includes(c.conflict_date)
        );
        setImpactModal({ ...impactModal, newCriticalConflicts: remaining });
      }
    } finally {
      setBusyConflictId(null);
    }
  };

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    await createLeaveRequest(newLeave);
    setLeaveModal(false);
  };

  const handleSaveHoliday = async (e) => {
    e.preventDefault();
    await saveHoliday(newHoliday);
    setHolidayModal(false);
  };

  const toggleWeeklyOffHard = async (avail) => {
    await saveAvailability({
      ...avail,
      weekly_off_is_hard_constraint: !avail.weekly_off_is_hard_constraint,
    });
  };

  const toggleRotating = async (avail) => {
    const nextRot = !avail.is_rotating;
    await saveAvailability({
      ...avail,
      is_rotating: nextRot,
      rotation_pattern: nextRot
        ? avail.rotation_pattern?.length
          ? avail.rotation_pattern
          : ['Sunday', 'Monday', 'Tuesday']
        : [],
      rotation_anchor_date: nextRot ? '2026-12-01' : null,
    });
  };

  const updateWeeklyOffDay = async (avail, day) => {
    await saveAvailability({ ...avail, weekly_off_days: [day] });
  };

  if (!db) return null;

  const pendingCount = db.leave_requests.filter((l) => l.status === 'pending').length;

  return (
    <div className="space-y-5">
      {/* Brand calendar vs Employee schedule distinction */}
      <div className="rounded-xl bg-sky-50/70 border border-sky-200/70 px-4 py-3 flex items-start gap-2.5 text-xs text-sky-900">
        <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <p>
          <strong>Brand Calendar ≠ Employee Availability:</strong> An employee being available does not mean a brand requires their process to operate that day (those days appear as <code className="bg-sky-100 px-1 rounded font-semibold">NOT REQUIRED</code>). Conversely, approving a leave triggers <strong>incremental revalidation</strong> without rebuilding the full roster.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-sm">
          {[
            { id: 'leaves', label: `Leaves & Comp-Offs${pendingCount ? ` (${pendingCount})` : ''}`, icon: CalendarOff },
            { id: 'weekly_offs', label: 'Weekly Offs & Rotations', icon: RotateCw },
            { id: 'holidays', label: `Public Holidays (${db.public_holidays.length})`, icon: CalendarDays },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                  tab === t.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'leaves' && (
          <button
            onClick={() => {
              setNewLeave({
                employee_id: db.employees[0]?.id || '',
                leave_type: 'leave',
                start_date: '2026-12-28',
                end_date: '2026-12-28',
                reason: '',
                status: 'pending',
              });
              setLeaveModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" /> Log Leave / Comp-Off
          </button>
        )}

        {tab === 'holidays' && (
          <button
            onClick={() => {
              setNewHoliday({
                id: '',
                name: '',
                holiday_date: '2027-01-14',
                description: '',
                applies_to_all_brands: true,
                brand_ids: [],
                process_codes: [],
              });
              setHolidayModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" /> Add Public Holiday
          </button>
        )}
      </div>

      {/* TAB 1: LEAVES & COMP-OFFS */}
      {tab === 'leaves' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All Requests' },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'approved', label: 'Approved' },
              { id: 'comp_off', label: 'Comp-Offs' },
              { id: 'rejected', label: 'Rejected' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setLeaveFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  leaveFilter === f.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Assigned Brands</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLeaves.map((lv) => {
                    const emp = db.employees.find((e) => e.id === lv.employee_id);
                    const empBrands = [
                      ...new Set(
                        db.employee_assignments
                          .filter((a) => a.is_active && a.employee_id === lv.employee_id && a.assignment_role !== 'backup')
                          .map((a) => db.brands.find((b) => b.id === a.brand_id))
                          .filter(Boolean)
                      ),
                    ];
                    const isAaravDemo = lv.id === 'LVR-001' && lv.status === 'pending';

                    return (
                      <tr
                        key={lv.id}
                        className={isAaravDemo ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/80'}
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 text-xs">{emp?.full_name || lv.employee_id}</p>
                          <p className="text-[11px] text-slate-500">{emp?.designation}</p>
                          {isAaravDemo && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                              Demo Scenario: Sole Brand Resource
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            className={
                              lv.leave_type === 'comp_off'
                                ? 'bg-amber-50 text-amber-800 ring-amber-200'
                                : 'bg-rose-50 text-rose-700 ring-rose-200'
                            }
                          >
                            {lv.leave_type === 'comp_off' ? 'Comp-Off' : 'Leave'}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                          {formatDisplayDate(lv.start_date)}
                          {lv.end_date !== lv.start_date && ` → ${formatDisplayDate(lv.end_date)}`}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-[260px]">{lv.reason}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {empBrands.map((b) => (
                              <span
                                key={b.id}
                                className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium"
                              >
                                {b.brand_code} {b.staffing_model === 'single_resource' ? '(1P)' : '(MP)'}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            className={
                              lv.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                : lv.status === 'rejected'
                                ? 'bg-slate-100 text-slate-500 ring-slate-200'
                                : 'bg-amber-50 text-amber-800 ring-amber-200'
                            }
                          >
                            {lv.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {lv.status === 'pending' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => handleReviewLeave(lv.id, 'approved')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors"
                              >
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button
                                onClick={() => handleReviewLeave(lv.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              by {lv.reviewed_by || 'Manager'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY OFFS & ROTATIONS */}
      {tab === 'weekly_offs' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Pod</th>
                  <th className="px-4 py-3">Primary Weekly Off</th>
                  <th className="px-4 py-3">Rotation Pattern</th>
                  <th className="px-4 py-3">Constraint Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.employees.map((emp) => {
                  const avail =
                    db.employee_availability.find((a) => a.employee_id === emp.id) || {
                      id: `AVL-${emp.id}`,
                      employee_id: emp.id,
                      weekly_off_days: [emp.preferred_weekly_off],
                      is_rotating: false,
                      rotation_pattern: [],
                      weekly_off_is_hard_constraint: false,
                    };
                  const pod = db.pods.find((p) => p.id === emp.pod_id);
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 text-xs">{emp.full_name}</p>
                        <p className="text-[11px] text-slate-500">{emp.employee_code}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{pod?.code || '—'}</td>
                      <td className="px-4 py-3">
                        <select
                          value={avail.weekly_off_days?.[0] || emp.preferred_weekly_off}
                          onChange={(e) => updateWeeklyOffDay(avail, e.target.value)}
                          className="input-field py-1 text-xs w-36"
                        >
                          {FULL_DAYS_ORDERED.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleRotating(avail)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                              avail.is_rotating
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {avail.is_rotating ? 'Rotating ON' : 'Fixed'}
                          </button>
                          {avail.is_rotating && (
                            <span className="text-[11px] text-slate-500">
                              {avail.rotation_pattern.map((d) => d.slice(0, 3)).join(' → ')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => toggleWeeklyOffHard(avail)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                            avail.weekly_off_is_hard_constraint
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {avail.weekly_off_is_hard_constraint
                            ? 'Hard Constraint'
                            : 'Soft Preference'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PUBLIC HOLIDAYS */}
      {tab === 'holidays' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {db.public_holidays
            .slice()
            .sort((a, b) => a.holiday_date.localeCompare(b.holiday_date))
            .map((h) => (
              <div key={h.id} className="card p-5 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                      {formatDisplayDate(h.holiday_date)}
                    </span>
                    <StatusBadge
                      className={
                        h.applies_to_all_brands
                          ? 'bg-slate-100 text-slate-700 ring-slate-200'
                          : 'bg-amber-50 text-amber-800 ring-amber-200'
                      }
                    >
                      {h.applies_to_all_brands ? 'All Brands' : `${h.brand_ids.length} Scoped Brands`}
                    </StatusBadge>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 mt-2.5">{h.name}</h4>
                  <p className="text-xs text-slate-600 mt-1">{h.description}</p>
                  {!h.applies_to_all_brands && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {h.brand_ids.map((bid) => (
                        <span key={bid} className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-700">
                          {db.brands.find((b) => b.id === bid)?.name || bid}
                        </span>
                      ))}
                      {h.process_codes?.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-[10px] font-semibold text-indigo-700">
                          Processes: {h.process_codes.join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => deleteHoliday(h.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete holiday"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
        </div>
      )}

      {/* New Leave Request Modal */}
      <Modal
        open={leaveModal}
        onClose={() => setLeaveModal(false)}
        title="Log Leave or Comp-Off Request"
        size="md"
        footer={
          <>
            <button onClick={() => setLeaveModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" form="leave-form" className="btn-primary">Submit Request</button>
          </>
        }
      >
        <form id="leave-form" onSubmit={handleCreateLeave} className="space-y-4">
          <div>
            <label className="label-field">Employee</label>
            <select
              required
              className="input-field"
              value={newLeave.employee_id}
              onChange={(e) => setNewLeave({ ...newLeave, employee_id: e.target.value })}
            >
              {db.employees.map((e) => (
                <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-field">Request Type</label>
              <select
                className="input-field"
                value={newLeave.leave_type}
                onChange={(e) => setNewLeave({ ...newLeave, leave_type: e.target.value })}
              >
                <option value="leave">Planned Leave</option>
                <option value="comp_off">Comp-Off</option>
              </select>
            </div>
            <div>
              <label className="label-field">Initial Status</label>
              <select
                className="input-field"
                value={newLeave.status}
                onChange={(e) => setNewLeave({ ...newLeave, status: e.target.value })}
              >
                <option value="pending">Pending Review</option>
                <option value="approved">Auto-Approved</option>
              </select>
            </div>
            <div>
              <label className="label-field">Start Date</label>
              <input
                type="date"
                required
                className="input-field"
                value={newLeave.start_date}
                onChange={(e) =>
                  setNewLeave({
                    ...newLeave,
                    start_date: e.target.value,
                    end_date: e.target.value > newLeave.end_date ? e.target.value : newLeave.end_date,
                  })
                }
              />
            </div>
            <div>
              <label className="label-field">End Date</label>
              <input
                type="date"
                required
                min={newLeave.start_date}
                className="input-field"
                value={newLeave.end_date}
                onChange={(e) => setNewLeave({ ...newLeave, end_date: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label-field">Reason</label>
            <textarea
              required
              rows={2}
              className="input-field"
              value={newLeave.reason}
              onChange={(e) => setNewLeave({ ...newLeave, reason: e.target.value })}
              placeholder="Reason for leave or comp-off date..."
            />
          </div>
        </form>
      </Modal>

      {/* New Public Holiday Modal */}
      <Modal
        open={holidayModal}
        onClose={() => setHolidayModal(false)}
        title="Add Public Holiday"
        size="md"
        footer={
          <>
            <button onClick={() => setHolidayModal(false)} className="btn-secondary">Cancel</button>
            <button type="submit" form="holiday-form" className="btn-primary">Save Holiday</button>
          </>
        }
      >
        <form id="holiday-form" onSubmit={handleSaveHoliday} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label-field">Holiday Name</label>
              <input
                required
                className="input-field"
                value={newHoliday.name}
                onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
                placeholder="e.g. Makar Sankranti"
              />
            </div>
            <div>
              <label className="label-field">Date</label>
              <input
                type="date"
                required
                className="input-field"
                value={newHoliday.holiday_date}
                onChange={(e) => setNewHoliday({ ...newHoliday, holiday_date: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label-field">Description</label>
            <input
              className="input-field"
              value={newHoliday.description}
              onChange={(e) => setNewHoliday({ ...newHoliday, description: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={newHoliday.applies_to_all_brands}
              onChange={(e) => setNewHoliday({ ...newHoliday, applies_to_all_brands: e.target.checked })}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Applies to all brands (365-day processes still check their own holiday rule)
          </label>
          {!newHoliday.applies_to_all_brands && (
            <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div>
                <label className="label-field">Applicable Brands</label>
                <div className="flex flex-wrap gap-1.5">
                  {db.brands.map((b) => {
                    const sel = newHoliday.brand_ids.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          setNewHoliday({
                            ...newHoliday,
                            brand_ids: sel
                              ? newHoliday.brand_ids.filter((id) => id !== b.id)
                              : [...newHoliday.brand_ids, b.id],
                          })
                        }
                        className={`px-2 py-1 rounded text-xs font-medium border ${
                          sel ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {b.brand_code}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="label-field">Applicable Process Codes (empty = all)</label>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(PROCESS_CATALOG).map((code) => {
                    const sel = newHoliday.process_codes.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() =>
                          setNewHoliday({
                            ...newHoliday,
                            process_codes: sel
                              ? newHoliday.process_codes.filter((c) => c !== code)
                              : [...newHoliday.process_codes, code],
                          })
                        }
                        className={`px-2 py-1 rounded text-xs font-medium border ${
                          sel ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </form>
      </Modal>

      {/* Section 13: Incremental Change Management Impact & Backup Resolution Modal */}
      <Modal
        open={Boolean(impactModal)}
        onClose={() => setImpactModal(null)}
        title="Change Impact & Incremental Revalidation"
        subtitle={
          impactModal
            ? `${impactModal.employee?.full_name}'s ${impactModal.leaveRequest.leave_type === 'comp_off' ? 'comp-off' : 'leave'} approved (${impactModal.affectedDates.map(formatDisplayDate).join(', ')}). Only affected dates were revalidated.`
            : ''
        }
        size="xl"
        footer={
          <button onClick={() => setImpactModal(null)} className="btn-primary">
            Done
          </button>
        }
      >
        {impactModal && (
          <div className="space-y-4">
            {impactModal.newCriticalConflicts.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-emerald-900">
                    Coverage Verified — No Critical Gaps
                  </h4>
                  <p className="text-xs text-emerald-800 mt-1">
                    Remaining team members or operating calendar rules satisfy mandatory staffing requirements on the affected date(s).
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-900">
                  <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {impactModal.newCriticalConflicts.length} Critical Coverage Gap(s) Flagged
                    </p>
                    <p className="mt-0.5">
                      Select an eligible backup employee below to cover the required process. The roster will update and revalidate immediately upon confirmation.
                    </p>
                  </div>
                </div>

                {impactModal.newCriticalConflicts.map((c) => {
                  const rEntries = db.roster_entries.filter((e) => e.roster_id === c.roster_id);
                  const rAsgs = db.roster_entry_assignments.filter((a) => a.roster_id === c.roster_id);
                  const backups = suggestBackupEmployees({
                    dateStr: c.conflict_date,
                    brandId: c.brand_id,
                    processId: c.process_id,
                    excludeEmployeeIds: [impactModal.employee?.id].filter(Boolean),
                    data: db,
                    entries: rEntries,
                    entryAssignments: rAsgs,
                  });

                  return (
                    <div key={c.id} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <StatusBadge className={SEVERITY_STYLES[c.severity].badgeClass}>
                            {SEVERITY_STYLES[c.severity].label}
                          </StatusBadge>
                          <p className="text-sm font-medium text-slate-900 mt-1.5">{c.explanation}</p>
                        </div>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {formatDisplayDate(c.conflict_date)}
                        </span>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold uppercase text-slate-500 mb-2">
                          Suggested Eligible Backups
                        </p>
                        {backups.length === 0 ? (
                          <p className="text-xs text-rose-600">No eligible backup available on this date.</p>
                        ) : (
                          <div className="grid sm:grid-cols-2 gap-2">
                            {backups.slice(0, 4).map((b) => (
                              <div
                                key={b.employee.id}
                                className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {b.employee.full_name}
                                  </p>
                                  <p className="text-[10px] text-slate-500 truncate">
                                    {b.reasons.slice(0, 2).join(' · ')}
                                  </p>
                                </div>
                                <button
                                  disabled={busyConflictId === c.id}
                                  onClick={() => handleAssignBackupInModal(c, b.employee.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 shrink-0 disabled:opacity-50"
                                >
                                  <UserPlus className="w-3 h-3" /> Assign
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
