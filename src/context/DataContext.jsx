import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  loadLocalDB,
  saveLocalDB,
  resetLocalDB,
  loadSupabaseDB,
  upsertSupabaseRow,
  upsertSupabaseBatch,
  deleteSupabaseRow,
  deleteSupabaseByColumn,
  deleteSupabaseByRoster,
  deleteSupabaseEntryAssignments,
  seedSupabaseDatabase,
  buildInitialSeedState,
} from '../services/dataService';
import {
  generateMonthlyRoster,
  validateRoster,
  revalidateIncrementalChange,
  getEmployeeLeaveOnDate,
} from '../engine/scheduler';
import { expandDateRange, formatDisplayDate } from '../lib/dateUtils';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';

const DataContext = createContext(null);

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export function DataProvider({ children }) {
  const toast = useToast();
  const { user, profile } = useAuth();
  const [db, setDb] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const [activeRosterId, setActiveRosterId] = useState(null);

  const actorName = profile?.full_name || 'Operations Manager';

  const commitLocal = useCallback((updater) => {
    setDb((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (!isSupabaseConfigured) {
        saveLocalDB(next);
      }
      return next;
    });
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setSyncError(null);
    try {
      if (isSupabaseConfigured) {
        if (!user) {
          setLoading(false);
          return;
        }
        const remote = await loadSupabaseDB();
        if (remote && remote.employees.length > 0) {
          setDb(remote);
          setActiveRosterId((prev) => prev || remote.rosters?.[0]?.id || null);
        } else {
          // Remote DB connected but empty — offer one-click seed from Settings or load empty shell
          setDb(remote || buildInitialSeedState());
        }
      } else {
        const local = loadLocalDB();
        setDb(local);
        setActiveRosterId((prev) => prev || local.rosters?.[0]?.id || null);
      }
    } catch (err) {
      console.error('Data load error:', err);
      setSyncError(err.message || String(err));
      // Fallback safely to local read-only display only if not configured; otherwise surface error clearly
      if (!isSupabaseConfigured) {
        const local = loadLocalDB();
        setDb(local);
        setActiveRosterId(local.rosters?.[0]?.id || null);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const appendActivity = useCallback(
    async (action_type, entity_type, entity_id, summary) => {
      const entry = {
        id: makeId('ACT'),
        action_type,
        entity_type,
        entity_id,
        summary,
        actor: actorName,
        created_at: new Date().toISOString(),
      };
      commitLocal((prev) => ({
        ...prev,
        activity_logs: [entry, ...(prev?.activity_logs || [])].slice(0, 60),
      }));
      if (isSupabaseConfigured) {
        try {
          await upsertSupabaseRow('activity_logs', entry);
        } catch (err) {
          console.warn('Activity log sync warning:', err);
        }
      }
    },
    [actorName, commitLocal]
  );

  // ==================== PODS ====================
  const savePod = useCallback(
    async (pod) => {
      const existingPod = db.pods.find((p) => p.id === pod.id);
      const isNew = !existingPod;
      const newLeadId = pod.lead_employee_id || null;
      const record = {
        ...pod,
        id: pod.id || makeId('pod').toLowerCase(),
        lead_employee_id: newLeadId,
        is_active: pod.is_active ?? true,
      };

      // If the new lead previously led another pod, clear that pod's lead reference
      const clearedOtherPods = [];
      let nextPods = isNew
        ? [...db.pods, record]
        : db.pods.map((p) => (p.id === record.id ? record : p));
      if (newLeadId) {
        nextPods = nextPods.map((p) => {
          if (p.id !== record.id && p.lead_employee_id === newLeadId) {
            const updated = { ...p, lead_employee_id: null };
            clearedOtherPods.push(updated);
            return updated;
          }
          return p;
        });
      }

      // Sync employees.is_pod_lead & pod_id so old lead is cleanly demoted and new lead is promoted
      const oldLeadId = existingPod?.lead_employee_id || null;
      const changedEmployees = [];
      const nextEmployees = db.employees.map((e) => {
        if (newLeadId && e.id === newLeadId) {
          if (!e.is_pod_lead || e.pod_id !== record.id) {
            const updated = { ...e, is_pod_lead: true, pod_id: record.id };
            changedEmployees.push(updated);
            return updated;
          }
        } else if (
          e.is_pod_lead &&
          (e.id === oldLeadId || (e.pod_id === record.id && e.id !== newLeadId))
        ) {
          const updated = { ...e, is_pod_lead: false };
          changedEmployees.push(updated);
          return updated;
        }
        return e;
      });

      commitLocal((prev) => ({
        ...prev,
        pods: nextPods,
        employees: nextEmployees,
      }));
      if (isSupabaseConfigured) {
        await upsertSupabaseRow('pods', record);
        if (clearedOtherPods.length) await upsertSupabaseBatch('pods', clearedOtherPods);
        if (changedEmployees.length) await upsertSupabaseBatch('employees', changedEmployees);
      }
      await appendActivity(
        isNew ? 'pod_created' : 'pod_updated',
        'pod',
        record.id,
        `${isNew ? 'Created' : 'Updated'} pod ${record.name}${
          newLeadId && newLeadId !== oldLeadId
            ? ` (new lead: ${db.employees.find((e) => e.id === newLeadId)?.full_name || newLeadId})`
            : ''
        }`
      );
      toast.success(`Pod "${record.name}" ${isNew ? 'created' : 'updated'}.`);
      return record;
    },
    [db, commitLocal, appendActivity, toast]
  );

  const deletePod = useCallback(
    async (podId) => {
      const target = db.pods.find((p) => p.id === podId);
      commitLocal((prev) => ({
        ...prev,
        pods: prev.pods.filter((p) => p.id !== podId),
        employees: prev.employees.map((e) => (e.pod_id === podId ? { ...e, pod_id: null } : e)),
        brands: prev.brands.map((b) => (b.pod_id === podId ? { ...b, pod_id: null } : b)),
      }));
      if (isSupabaseConfigured) await deleteSupabaseRow('pods', podId);
      await appendActivity('pod_deleted', 'pod', podId, `Deleted pod ${target?.name || podId}`);
      toast.success(`Pod removed.`);
    },
    [db, commitLocal, appendActivity, toast]
  );

  // Helper: revalidates all existing rosters against an updated DB snapshot (keeps stats & conflicts honest)
  const revalidateRostersWithSnapshot = useCallback((snapshot) => {
    if (!snapshot?.rosters?.length) {
      return { rosters: snapshot.rosters || [], conflicts: snapshot.scheduling_conflicts || [] };
    }
    const nextRosters = [];
    let nextConflicts = [];
    for (const r of snapshot.rosters) {
      const rEntries = (snapshot.roster_entries || []).filter((e) => e.roster_id === r.id);
      const rAsgs = (snapshot.roster_entry_assignments || []).filter((a) => a.roster_id === r.id);
      const { conflicts, stats } = validateRoster({
        roster: r,
        entries: rEntries,
        entryAssignments: rAsgs,
        data: snapshot,
      });
      nextRosters.push({
        ...r,
        status: conflicts.some((c) => c.severity === 'critical') ? 'needs_review' : 'generated',
        summary_stats: stats,
      });
      nextConflicts = nextConflicts.concat(conflicts);
    }
    return { rosters: nextRosters, conflicts: nextConflicts };
  }, []);

  const syncRevalidatedRostersToSupabase = useCallback(async (nextRosters, nextConflicts) => {
    if (!isSupabaseConfigured || !nextRosters?.length) return;
    for (const r of nextRosters) {
      await upsertSupabaseRow('rosters', r);
      await deleteSupabaseByRoster('scheduling_conflicts', r.id);
      await upsertSupabaseBatch(
        'scheduling_conflicts',
        nextConflicts.filter((c) => c.roster_id === r.id),
        100
      );
    }
  }, []);

  // ==================== EMPLOYEES ====================
  const saveEmployee = useCallback(
    async (employee, availabilityOverride = null, assignmentsOverride = null) => {
      const isNew = !db.employees.some((e) => e.id === employee.id);
      const nextNum =
        db.employees.reduce((max, e) => {
          const m = e.employee_code?.match(/(\d+)$/);
          return Math.max(max, m ? parseInt(m[1], 10) : 100);
        }, 100) + 1;
      const empId = employee.id || `DS-${nextNum}`;
      const record = {
        ...employee,
        id: empId,
        employee_code: employee.employee_code || empId,
        skills: employee.skills?.length ? employee.skills : ['CS'],
        max_brands_per_day: Math.max(1, Number(employee.max_brands_per_day) || 2),
        max_processes_per_day: Math.max(1, Number(employee.max_processes_per_day) || 3),
      };

      const availRecord = availabilityOverride
        ? { ...availabilityOverride, id: `AVL-${empId}`, employee_id: empId }
        : {
            ...(db.employee_availability.find((a) => a.employee_id === empId) || {
              id: `AVL-${empId}`,
              employee_id: empId,
              is_rotating: false,
              rotation_pattern: [],
              rotation_anchor_date: null,
              weekly_off_is_hard_constraint: false,
              unavailable_dates: [],
              notes: '',
            }),
            weekly_off_days: [record.preferred_weekly_off || 'Sunday'],
          };

      const normalizedOverrideAsgs = assignmentsOverride
        ? assignmentsOverride.map((a) => ({
            ...a,
            id: a.id || makeId('ASG'),
            employee_id: empId,
            is_active: true,
          }))
        : null;

      // Keep pod lead linkage strictly 1-to-1:
      // promoting this employee demotes any previous lead of the target pod cleanly!
      const changedPods = [];
      const demotedLeadIds = new Set();
      const targetPod = db.pods.find((p) => p.id === record.pod_id);
      if (record.is_pod_lead && targetPod) {
        if (targetPod.lead_employee_id && targetPod.lead_employee_id !== empId) {
          demotedLeadIds.add(targetPod.lead_employee_id);
        }
        for (const e of db.employees) {
          if (e.id !== empId && e.pod_id === record.pod_id && e.is_pod_lead) {
            demotedLeadIds.add(e.id);
          }
        }
      }

      const nextPods = db.pods.map((p) => {
        if (record.is_pod_lead && p.id === record.pod_id && p.lead_employee_id !== empId) {
          const updated = { ...p, lead_employee_id: empId };
          changedPods.push(updated);
          return updated;
        }
        if (p.lead_employee_id === empId && (!record.is_pod_lead || p.id !== record.pod_id)) {
          const updated = { ...p, lead_employee_id: null };
          changedPods.push(updated);
          return updated;
        }
        return p;
      });

      const demotedEmployees = [];
      const nextEmployeesBase = isNew
        ? [...db.employees, record]
        : db.employees.map((e) => (e.id === empId ? record : e));
      const nextEmployees = nextEmployeesBase.map((e) => {
        if (demotedLeadIds.has(e.id) && e.is_pod_lead) {
          const demoted = { ...e, is_pod_lead: false };
          demotedEmployees.push(demoted);
          return demoted;
        }
        return e;
      });

      const hasAvail = db.employee_availability.some((a) => a.employee_id === empId);
      const nextAvailability = hasAvail
        ? db.employee_availability.map((a) => (a.employee_id === empId ? availRecord : a))
        : [...db.employee_availability, availRecord];

      const nextAssignments = normalizedOverrideAsgs
        ? [
            ...db.employee_assignments.filter((a) => a.employee_id !== empId),
            ...normalizedOverrideAsgs,
          ]
        : db.employee_assignments;

      const snapshot = {
        ...db,
        employees: nextEmployees,
        employee_availability: nextAvailability,
        employee_assignments: nextAssignments,
        pods: nextPods,
      };
      const { rosters: nextRosters, conflicts: nextConflicts } =
        revalidateRostersWithSnapshot(snapshot);

      commitLocal((prev) => ({
        ...prev,
        employees: nextEmployees,
        employee_availability: nextAvailability,
        employee_assignments: nextAssignments,
        pods: nextPods,
        rosters: nextRosters,
        scheduling_conflicts: nextConflicts,
      }));

      if (isSupabaseConfigured) {
        // Strict FK order: employees -> demoted previous leads -> availability -> pod lead link -> assignments -> revalidated rosters
        await upsertSupabaseRow('employees', record);
        if (demotedEmployees.length > 0) {
          await upsertSupabaseBatch('employees', demotedEmployees);
        }
        await upsertSupabaseRow('employee_availability', availRecord);
        if (changedPods.length > 0) {
          await upsertSupabaseBatch('pods', changedPods);
        }
        if (normalizedOverrideAsgs) {
          await deleteSupabaseByColumn('employee_assignments', 'employee_id', empId);
          await upsertSupabaseBatch('employee_assignments', normalizedOverrideAsgs);
        }
        await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
      }

      const demotedNames = demotedEmployees.map((e) => e.full_name).join(', ');
      await appendActivity(
        isNew ? 'employee_created' : 'employee_updated',
        'employee',
        empId,
        `${isNew ? 'Added' : 'Updated'} employee ${record.full_name} (${record.employee_code})${
          demotedNames ? ` — replaced previous pod lead ${demotedNames}` : ''
        }`
      );
      toast.success(
        demotedNames
          ? `"${record.full_name}" is now Pod Lead (replaced ${demotedNames}).`
          : `Employee "${record.full_name}" ${isNew ? 'added' : 'updated'}.`
      );
      return record;
    },
    [db, commitLocal, appendActivity, toast, revalidateRostersWithSnapshot, syncRevalidatedRostersToSupabase]
  );

  const deactivateEmployee = useCallback(
    async (empId, hardDelete = false) => {
      const target = db.employees.find((e) => e.id === empId);
      if (!target) return;

      if (hardDelete) {
        // Mirror PostgreSQL ON DELETE CASCADE / SET NULL accurately in local state AND revalidate rosters
        const snapshot = {
          ...db,
          pods: db.pods.map((p) => (p.lead_employee_id === empId ? { ...p, lead_employee_id: null } : p)),
          employees: db.employees.filter((e) => e.id !== empId),
          employee_assignments: db.employee_assignments.filter((a) => a.employee_id !== empId),
          employee_availability: db.employee_availability.filter((a) => a.employee_id !== empId),
          leave_requests: db.leave_requests.filter((l) => l.employee_id !== empId),
          roster_entries: db.roster_entries.filter((e) => e.employee_id !== empId),
          roster_entry_assignments: db.roster_entry_assignments.filter((a) => a.employee_id !== empId),
          scheduling_conflicts: db.scheduling_conflicts.map((c) =>
            c.employee_id === empId ? { ...c, employee_id: null } : c
          ),
        };
        const { rosters: nextRosters, conflicts: nextConflicts } =
          revalidateRostersWithSnapshot(snapshot);

        commitLocal({
          ...snapshot,
          rosters: nextRosters,
          scheduling_conflicts: nextConflicts,
        });

        if (isSupabaseConfigured) {
          await deleteSupabaseRow('employees', empId);
          await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
        }
        await appendActivity(
          'employee_deleted',
          'employee',
          empId,
          `Deleted employee ${target.full_name} and revalidated existing rosters.`
        );
        toast.success(`${target.full_name} removed and rosters revalidated.`);
      } else {
        const nextStatus = target.employment_status === 'inactive' ? 'active' : 'inactive';
        const updated = { ...target, employment_status: nextStatus };
        const snapshot = {
          ...db,
          employees: db.employees.map((e) => (e.id === empId ? updated : e)),
        };
        const { rosters: nextRosters, conflicts: nextConflicts } =
          revalidateRostersWithSnapshot(snapshot);

        commitLocal((prev) => ({
          ...prev,
          employees: snapshot.employees,
          rosters: nextRosters,
          scheduling_conflicts: nextConflicts,
        }));
        if (isSupabaseConfigured) {
          await upsertSupabaseRow('employees', updated);
          await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
        }
        await appendActivity(
          'employee_status_changed',
          'employee',
          empId,
          `Marked ${target.full_name} as ${nextStatus} and revalidated active rosters.`
        );
        toast.info(`${target.full_name} is now ${nextStatus}. Rosters revalidated for coverage impact.`);
      }
    },
    [db, commitLocal, appendActivity, toast, revalidateRostersWithSnapshot, syncRevalidatedRostersToSupabase]
  );

  // ==================== BRANDS ====================
  const saveBrand = useCallback(
    async (brand) => {
      const isNew = !db.brands.some((b) => b.id === brand.id);
      const nextNum =
        db.brands.reduce((max, b) => {
          const m = b.id?.match(/(\d+)$/);
          return Math.max(max, m ? parseInt(m[1], 10) : 0);
        }, 0) + 1;
      const record = {
        ...brand,
        id: brand.id || `BRD-${String(nextNum).padStart(2, '0')}`,
        is_active: brand.is_active ?? true,
      };
      const snapshot = {
        ...db,
        brands: isNew
          ? [...db.brands, record]
          : db.brands.map((b) => (b.id === record.id ? record : b)),
      };
      const { rosters: nextRosters, conflicts: nextConflicts } =
        revalidateRostersWithSnapshot(snapshot);

      commitLocal((prev) => ({
        ...prev,
        brands: snapshot.brands,
        rosters: nextRosters,
        scheduling_conflicts: nextConflicts,
      }));
      if (isSupabaseConfigured) {
        await upsertSupabaseRow('brands', record);
        await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
      }
      await appendActivity(
        isNew ? 'brand_created' : 'brand_updated',
        'brand',
        record.id,
        `${isNew ? 'Created' : 'Updated'} brand ${record.name}`
      );
      toast.success(`Brand "${record.name}" ${isNew ? 'added' : 'updated'}.`);
      return record;
    },
    [db, commitLocal, appendActivity, toast, revalidateRostersWithSnapshot, syncRevalidatedRostersToSupabase]
  );

  const deleteBrand = useCallback(
    async (brandId) => {
      const target = db.brands.find((b) => b.id === brandId);
      const removedProcIds = new Set(
        db.processes.filter((p) => p.brand_id === brandId).map((p) => p.id)
      );
      const updatedHolidays = db.public_holidays.map((h) => ({
        ...h,
        brand_ids: (h.brand_ids || []).filter((id) => id !== brandId),
      }));
      // Mirror PostgreSQL ON DELETE CASCADE / SET NULL accurately without corrupting roster_entries
      const snapshot = {
        ...db,
        brands: db.brands.filter((b) => b.id !== brandId),
        processes: db.processes.filter((p) => p.brand_id !== brandId),
        operating_rules: db.operating_rules.filter((r) => r.brand_id !== brandId),
        coverage_requirements: db.coverage_requirements.filter((c) => c.brand_id !== brandId),
        employee_assignments: db.employee_assignments.filter((a) => a.brand_id !== brandId),
        roster_entry_assignments: db.roster_entry_assignments.filter(
          (a) => a.brand_id !== brandId && !removedProcIds.has(a.process_id)
        ),
        public_holidays: updatedHolidays,
      };
      const { rosters: nextRosters, conflicts: nextConflicts } =
        revalidateRostersWithSnapshot(snapshot);

      commitLocal({
        ...snapshot,
        rosters: nextRosters,
        scheduling_conflicts: nextConflicts,
      });
      if (isSupabaseConfigured) {
        await deleteSupabaseRow('brands', brandId);
        const touchedHolidays = updatedHolidays.filter((h, i) =>
          (db.public_holidays[i]?.brand_ids || []).includes(brandId)
        );
        if (touchedHolidays.length) await upsertSupabaseBatch('public_holidays', touchedHolidays);
        await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
      }
      await appendActivity(
        'brand_deleted',
        'brand',
        brandId,
        `Deleted brand ${target?.name || brandId} and revalidated existing rosters.`
      );
      toast.success(`Brand "${target?.name || brandId}" removed and rosters revalidated.`);
    },
    [db, commitLocal, appendActivity, toast, revalidateRostersWithSnapshot, syncRevalidatedRostersToSupabase]
  );

  // ==================== PROCESSES & OPERATING RULES ====================
  const saveProcess = useCallback(
    async (proc, ruleData) => {
      const isNew = !db.processes.some((p) => p.id === proc.id);
      const parsedMin = Number(proc.min_staffing);
      const record = {
        ...proc,
        id: proc.id || makeId('PRC'),
        min_staffing: Number.isFinite(parsedMin) && parsedMin >= 0 ? parsedMin : 1,
        priority: Math.min(5, Math.max(1, Number(proc.priority) || 2)),
        is_active: proc.is_active ?? true,
        incompatible_process_codes: proc.incompatible_process_codes || [],
      };
      const existingRule = db.operating_rules.find(
        (r) => r.brand_id === record.brand_id && r.process_id === record.id
      );
      const ruleRecord = {
        id: existingRule?.id || makeId('OPR'),
        brand_id: record.brand_id,
        process_id: record.id,
        operating_days: ruleData?.operating_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        sunday_rule: ruleData?.sunday_rule || 'off',
        holiday_rule: ruleData?.holiday_rule || 'off',
        notes: ruleData?.notes || '',
      };

      const existingCov = db.coverage_requirements.find(
        (c) => c.brand_id === record.brand_id && c.process_id === record.id && !c.day_of_week
      );
      const covRecord = {
        id: existingCov?.id || makeId('COV'),
        brand_id: record.brand_id,
        process_id: record.id,
        day_of_week: null,
        min_staffing: record.min_staffing,
        preferred_staffing: Math.max(record.min_staffing, existingCov?.preferred_staffing || record.min_staffing),
        is_mandatory: true,
      };

      const snapshot = {
        ...db,
        processes: isNew
          ? [...db.processes, record]
          : db.processes.map((p) => (p.id === record.id ? record : p)),
        operating_rules: existingRule
          ? db.operating_rules.map((r) => (r.id === existingRule.id ? ruleRecord : r))
          : [...db.operating_rules, ruleRecord],
        coverage_requirements: existingCov
          ? db.coverage_requirements.map((c) => (c.id === existingCov.id ? covRecord : c))
          : [...db.coverage_requirements, covRecord],
      };
      const { rosters: nextRosters, conflicts: nextConflicts } =
        revalidateRostersWithSnapshot(snapshot);

      commitLocal((prev) => ({
        ...prev,
        processes: snapshot.processes,
        operating_rules: snapshot.operating_rules,
        coverage_requirements: snapshot.coverage_requirements,
        rosters: nextRosters,
        scheduling_conflicts: nextConflicts,
      }));

      if (isSupabaseConfigured) {
        await upsertSupabaseRow('processes', record);
        await upsertSupabaseRow('operating_rules', ruleRecord);
        await upsertSupabaseRow('coverage_requirements', covRecord);
        await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
      }

      const brand = db.brands.find((b) => b.id === record.brand_id);
      await appendActivity(
        isNew ? 'process_created' : 'process_updated',
        'process',
        record.id,
        `${isNew ? 'Created' : 'Updated'} ${record.code} process for ${brand?.name || record.brand_id}`
      );
      toast.success(`Process "${record.name}" saved.`);
      return record;
    },
    [db, commitLocal, appendActivity, toast, revalidateRostersWithSnapshot, syncRevalidatedRostersToSupabase]
  );

  const deleteProcess = useCallback(
    async (processId) => {
      const snapshot = {
        ...db,
        processes: db.processes.filter((p) => p.id !== processId),
        operating_rules: db.operating_rules.filter((r) => r.process_id !== processId),
        coverage_requirements: db.coverage_requirements.filter((c) => c.process_id !== processId),
        employee_assignments: db.employee_assignments.filter((a) => a.process_id !== processId),
        roster_entry_assignments: db.roster_entry_assignments.filter((a) => a.process_id !== processId),
      };
      const { rosters: nextRosters, conflicts: nextConflicts } =
        revalidateRostersWithSnapshot(snapshot);

      commitLocal({
        ...snapshot,
        rosters: nextRosters,
        scheduling_conflicts: nextConflicts,
      });
      if (isSupabaseConfigured) {
        await deleteSupabaseRow('processes', processId);
        await syncRevalidatedRostersToSupabase(nextRosters, nextConflicts);
      }
      await appendActivity('process_deleted', 'process', processId, `Deleted process ${processId} and revalidated rosters.`);
      toast.success('Process deleted and rosters revalidated.');
    },
    [db, commitLocal, appendActivity, toast, revalidateRostersWithSnapshot, syncRevalidatedRostersToSupabase]
  );

  // ==================== ASSIGNMENTS ====================
  const upsertAssignment = useCallback(
    async (asg) => {
      const existing = db.employee_assignments.find(
        (a) =>
          a.employee_id === asg.employee_id &&
          a.brand_id === asg.brand_id &&
          a.process_id === asg.process_id
      );
      const record = {
        ...existing,
        ...asg,
        id: existing?.id || makeId('ASG'),
        is_active: true,
        capacity_weight: Number(asg.capacity_weight) || 1,
      };
      commitLocal((prev) => ({
        ...prev,
        employee_assignments: existing
          ? prev.employee_assignments.map((a) => (a.id === existing.id ? record : a))
          : [...prev.employee_assignments, record],
      }));
      if (isSupabaseConfigured) await upsertSupabaseRow('employee_assignments', record);
      toast.success('Assignment updated.');
      return record;
    },
    [db, commitLocal, toast]
  );

  const removeAssignment = useCallback(
    async (assignmentId) => {
      commitLocal((prev) => ({
        ...prev,
        employee_assignments: prev.employee_assignments.filter((a) => a.id !== assignmentId),
      }));
      if (isSupabaseConfigured) await deleteSupabaseRow('employee_assignments', assignmentId);
      toast.success('Assignment removed.');
    },
    [commitLocal, toast]
  );

  // ==================== AVAILABILITY & HOLIDAYS ====================
  const saveAvailability = useCallback(
    async (avail) => {
      const record = {
        ...avail,
        id: avail.id || `AVL-${avail.employee_id}`,
      };
      const targetEmp = db.employees.find((e) => e.id === record.employee_id);
      const updatedEmp = targetEmp
        ? { ...targetEmp, preferred_weekly_off: record.weekly_off_days?.[0] || targetEmp.preferred_weekly_off }
        : null;
      const exists = db.employee_availability.some((a) => a.employee_id === record.employee_id);
      commitLocal((prev) => ({
        ...prev,
        employee_availability: exists
          ? prev.employee_availability.map((a) => (a.employee_id === record.employee_id ? record : a))
          : [...prev.employee_availability, record],
        employees: updatedEmp
          ? prev.employees.map((e) => (e.id === record.employee_id ? updatedEmp : e))
          : prev.employees,
      }));
      if (isSupabaseConfigured) {
        await upsertSupabaseRow('employee_availability', record);
        if (updatedEmp) await upsertSupabaseRow('employees', updatedEmp);
      }
      toast.success('Employee availability saved.');
    },
    [db, commitLocal, toast]
  );

  const saveHoliday = useCallback(
    async (holiday) => {
      const isNew = !db.public_holidays.some((h) => h.id === holiday.id);
      const record = { ...holiday, id: holiday.id || makeId('HOL') };
      commitLocal((prev) => ({
        ...prev,
        public_holidays: isNew
          ? [...prev.public_holidays, record]
          : prev.public_holidays.map((h) => (h.id === record.id ? record : h)),
      }));
      if (isSupabaseConfigured) await upsertSupabaseRow('public_holidays', record);
      await appendActivity(
        'holiday_saved',
        'public_holiday',
        record.id,
        `${isNew ? 'Added' : 'Updated'} holiday ${record.name} (${formatDisplayDate(record.holiday_date)})`
      );
      toast.success(`Holiday "${record.name}" saved.`);
    },
    [db, commitLocal, appendActivity, toast]
  );

  const deleteHoliday = useCallback(
    async (holidayId) => {
      commitLocal((prev) => ({
        ...prev,
        public_holidays: prev.public_holidays.filter((h) => h.id !== holidayId),
      }));
      if (isSupabaseConfigured) await deleteSupabaseRow('public_holidays', holidayId);
      toast.success('Holiday deleted.');
    },
    [commitLocal, toast]
  );

  // ==================== LEAVES & COMP-OFFS (+ INCREMENTAL CHANGE REVALIDATION!) ====================
  const createLeaveRequest = useCallback(
    async (payload) => {
      const record = {
        ...payload,
        id: makeId('LVR'),
        status: payload.status || 'pending',
        reviewed_by: payload.status === 'approved' ? actorName : null,
        reviewed_at: payload.status === 'approved' ? new Date().toISOString() : null,
        created_at: new Date().toISOString(),
      };
      const emp = db.employees.find((e) => e.id === record.employee_id);
      commitLocal((prev) => ({
        ...prev,
        leave_requests: [record, ...prev.leave_requests],
      }));
      if (isSupabaseConfigured) await upsertSupabaseRow('leave_requests', record);
      await appendActivity(
        'leave_requested',
        'leave_request',
        record.id,
        `${emp?.full_name || record.employee_id} requested ${record.leave_type === 'comp_off' ? 'comp-off' : 'leave'} (${formatDisplayDate(record.start_date)} – ${formatDisplayDate(record.end_date)})`
      );
      toast.success(`${record.leave_type === 'comp_off' ? 'Comp-off' : 'Leave'} request submitted.`);
      return record;
    },
    [db, actorName, commitLocal, appendActivity, toast]
  );

  /**
   * Reviews a leave/comp-off request.
   * When APPROVED, automatically performs INCREMENTAL revalidation on ONLY the affected dates
   * across existing rosters — does NOT rebuild the entire roster!
   * Returns a detailed impact report for the Change Management modal.
   */
  const reviewLeaveRequest = useCallback(
    async (leaveId, newStatus) => {
      const req = db.leave_requests.find((l) => l.id === leaveId);
      if (!req) return null;
      const emp = db.employees.find((e) => e.id === req.employee_id);

      const updatedReq = {
        ...req,
        status: newStatus,
        reviewed_by: actorName,
        reviewed_at: new Date().toISOString(),
      };

      const nextLeaveRequests = db.leave_requests.map((l) => (l.id === leaveId ? updatedReq : l));
      const nextData = { ...db, leave_requests: nextLeaveRequests };

      const affectedDates = expandDateRange(req.start_date, req.end_date);
      const impactSummary = {
        leaveRequest: updatedReq,
        employee: emp,
        affectedDates,
        newCriticalConflicts: [],
        updatedRosterIds: [],
      };

      let nextRosters = [...db.rosters];
      let nextEntries = [...db.roster_entries];
      let nextAssignments = [...db.roster_entry_assignments];
      let nextConflicts = [...db.scheduling_conflicts];

      // Incrementally revalidate any existing roster overlapping those dates
      for (let i = 0; i < nextRosters.length; i++) {
        const r = nextRosters[i];
        const ym = `${r.year}-${String(r.month).padStart(2, '0')}`;
        const overlappingDates = affectedDates.filter((d) => d.startsWith(ym));
        if (overlappingDates.length === 0) continue;

        const rEntries = nextEntries.filter((e) => e.roster_id === r.id);
        const rAsgs = nextAssignments.filter((a) => a.roster_id === r.id);
        const rConflicts = nextConflicts.filter((c) => c.roster_id === r.id);

        const reval = revalidateIncrementalChange({
          roster: r,
          entries: rEntries,
          entryAssignments: rAsgs,
          existingConflicts: rConflicts,
          data: nextData,
          affectedDates: overlappingDates,
          syncLeaveForEmployeeId: req.employee_id,
        });

        nextRosters[i] = reval.roster;
        nextEntries = [
          ...nextEntries.filter((e) => e.roster_id !== r.id),
          ...reval.entries,
        ];
        nextAssignments = [
          ...nextAssignments.filter((a) => a.roster_id !== r.id),
          ...reval.entryAssignments,
        ];
        nextConflicts = [
          ...nextConflicts.filter((c) => c.roster_id !== r.id),
          ...reval.conflicts,
        ];

        impactSummary.updatedRosterIds.push(r.id);
        if (newStatus === 'approved') {
          impactSummary.newCriticalConflicts.push(
            ...reval.affectedConflicts.filter((c) => c.severity === 'critical')
          );
        }
      }

      commitLocal((prev) => ({
        ...prev,
        leave_requests: nextLeaveRequests,
        rosters: nextRosters,
        roster_entries: nextEntries,
        roster_entry_assignments: nextAssignments,
        scheduling_conflicts: nextConflicts,
      }));

      if (isSupabaseConfigured) {
        await upsertSupabaseRow('leave_requests', updatedReq);
        for (const rId of impactSummary.updatedRosterIds) {
          const rObj = nextRosters.find((r) => r.id === rId);
          if (rObj) await upsertSupabaseRow('rosters', rObj);
          const ym = rObj ? `${rObj.year}-${String(rObj.month).padStart(2, '0')}` : '';
          const touchedDates = affectedDates.filter((d) => d.startsWith(ym));

          // Surgical update: only touch THIS employee's affected date rows (never nuke the whole roster!)
          const touchedEntries = nextEntries.filter(
            (e) =>
              e.roster_id === rId &&
              e.employee_id === req.employee_id &&
              touchedDates.includes(e.entry_date)
          );
          if (touchedEntries.length) {
            await upsertSupabaseBatch('roster_entries', touchedEntries);
          }
          for (const d of touchedDates) {
            await deleteSupabaseEntryAssignments(rId, req.employee_id, d);
            const remaining = nextAssignments.filter(
              (a) => a.roster_id === rId && a.employee_id === req.employee_id && a.entry_date === d
            );
            if (remaining.length) await upsertSupabaseBatch('roster_entry_assignments', remaining);
          }
          await deleteSupabaseByRoster('scheduling_conflicts', rId);
          await upsertSupabaseBatch(
            'scheduling_conflicts',
            nextConflicts.filter((c) => c.roster_id === rId),
            100
          );
        }
      }

      const criticalCount = impactSummary.newCriticalConflicts.length;
      await appendActivity(
        `leave_${newStatus}`,
        'leave_request',
        leaveId,
        `${newStatus === 'approved' ? 'Approved' : 'Rejected'} ${emp?.full_name || req.employee_id}'s ${req.leave_type === 'comp_off' ? 'comp-off' : 'leave'} (${formatDisplayDate(req.start_date)}).${
          criticalCount > 0 ? ` Detected ${criticalCount} critical coverage gap(s) via incremental validation.` : ''
        }`
      );

      if (newStatus === 'approved' && criticalCount > 0) {
        toast.warning(
          `Approved — ${criticalCount} critical coverage gap(s) detected on affected date(s). Assign a backup to resolve.`,
          'Coverage Gap Detected'
        );
      } else {
        toast.success(`Request ${newStatus}. Roster revalidated incrementally.`);
      }

      return impactSummary;
    },
    [db, actorName, commitLocal, appendActivity, toast]
  );

  // ==================== ROSTER GENERATION, EDITING & REVALIDATION ====================
  const generateRoster = useCallback(
    async ({ year, month, scopeType = 'company', podId = null }) => {
      const result = generateMonthlyRoster({
        year,
        month,
        scopeType,
        podId,
        data: db,
        actor: actorName,
      });

      const rId = result.roster.id;
      commitLocal((prev) => ({
        ...prev,
        rosters: [
          ...prev.rosters.filter((r) => r.id !== rId),
          result.roster,
        ],
        roster_entries: [
          ...prev.roster_entries.filter((e) => e.roster_id !== rId),
          ...result.roster_entries,
        ],
        roster_entry_assignments: [
          ...prev.roster_entry_assignments.filter((a) => a.roster_id !== rId),
          ...result.roster_entry_assignments,
        ],
        scheduling_conflicts: [
          ...prev.scheduling_conflicts.filter((c) => c.roster_id !== rId),
          ...result.scheduling_conflicts,
        ],
      }));

      setActiveRosterId(rId);

      if (isSupabaseConfigured) {
        await upsertSupabaseRow('rosters', result.roster);
        await deleteSupabaseByRoster('roster_entries', rId);
        await deleteSupabaseByRoster('roster_entry_assignments', rId);
        await deleteSupabaseByRoster('scheduling_conflicts', rId);
        await upsertSupabaseBatch('roster_entries', result.roster_entries, 200);
        await upsertSupabaseBatch('roster_entry_assignments', result.roster_entry_assignments, 200);
        await upsertSupabaseBatch('scheduling_conflicts', result.scheduling_conflicts, 100);
      }

      const crit = result.scheduling_conflicts.filter((c) => c.severity === 'critical').length;
      const warn = result.scheduling_conflicts.filter((c) => c.severity === 'warning').length;

      await appendActivity(
        'roster_generated',
        'roster',
        rId,
        `Generated ${scopeType === 'pod' ? 'pod' : 'company'} roster for ${month}/${year}: ${result.roster.summary_stats.coveragePercent}% coverage, ${crit} critical & ${warn} warning conflicts.`
      );

      if (crit > 0) {
        toast.warning(
          `Roster generated with ${result.roster.summary_stats.coveragePercent}% coverage (${crit} critical conflict(s) flagged).`,
          'Roster Needs Review'
        );
      } else {
        toast.success(
          `Roster generated with ${result.roster.summary_stats.coveragePercent}% coverage and zero critical conflicts!`
        );
      }

      return result;
    },
    [db, actorName, commitLocal, appendActivity, toast]
  );

  /**
   * Manual edit of a single roster cell (status + process assignments), then incremental revalidation.
   */
  const updateRosterEntry = useCallback(
    async ({ rosterId, employeeId, entryDate, status, assignments, overrideReason = '' }) => {
      const roster = db.rosters.find((r) => r.id === rosterId);
      if (!roster) return;

      const entryId = `ENT-${rosterId}-${employeeId}-${entryDate}`;
      const existingEntry = db.roster_entries.find(
        (e) => e.roster_id === rosterId && e.employee_id === employeeId && e.entry_date === entryDate
      );
      const updatedEntry = {
        ...(existingEntry || { id: entryId, roster_id: rosterId, employee_id: employeeId, entry_date: entryDate }),
        status,
        is_manual_override: true,
        override_reason: overrideReason || 'Manual schedule edit by manager',
        notes: overrideReason || existingEntry?.notes || '',
      };

      const nextEntries = db.roster_entries
        .filter((e) => e.roster_id === rosterId)
        .filter((e) => !(e.employee_id === employeeId && e.entry_date === entryDate));
      nextEntries.push(updatedEntry);

      const newAsgRecords =
        status === 'WORKING'
          ? (assignments || []).map((a) => ({
              id: `REA-${rosterId}-${employeeId}-${entryDate}-${a.process_id}`,
              roster_entry_id: updatedEntry.id,
              roster_id: rosterId,
              employee_id: employeeId,
              entry_date: entryDate,
              brand_id: a.brand_id,
              process_id: a.process_id,
              source: a.source || 'manual',
            }))
          : [];

      const nextAsgs = db.roster_entry_assignments
        .filter((a) => a.roster_id === rosterId)
        .filter((a) => !(a.employee_id === employeeId && a.entry_date === entryDate))
        .concat(newAsgRecords);

      const existingConflicts = db.scheduling_conflicts.filter((c) => c.roster_id === rosterId);

      const reval = revalidateIncrementalChange({
        roster,
        entries: nextEntries,
        entryAssignments: nextAsgs,
        existingConflicts,
        data: db,
        affectedDates: [entryDate],
      });

      commitLocal((prev) => ({
        ...prev,
        rosters: prev.rosters.map((r) => (r.id === rosterId ? reval.roster : r)),
        roster_entries: [
          ...prev.roster_entries.filter((e) => e.roster_id !== rosterId),
          ...reval.entries,
        ],
        roster_entry_assignments: [
          ...prev.roster_entry_assignments.filter((a) => a.roster_id !== rosterId),
          ...reval.entryAssignments,
        ],
        scheduling_conflicts: [
          ...prev.scheduling_conflicts.filter((c) => c.roster_id !== rosterId),
          ...reval.conflicts,
        ],
      }));

      if (isSupabaseConfigured) {
        // Surgical update: upsert entry, replace ONLY this employee/date's shift assignments
        await upsertSupabaseRow('roster_entries', updatedEntry);
        await deleteSupabaseEntryAssignments(rosterId, employeeId, entryDate);
        if (newAsgRecords.length) {
          await upsertSupabaseBatch('roster_entry_assignments', newAsgRecords);
        }
        await upsertSupabaseRow('rosters', reval.roster);
        await deleteSupabaseByRoster('scheduling_conflicts', rosterId);
        await upsertSupabaseBatch('scheduling_conflicts', reval.conflicts, 100);
      }

      const emp = db.employees.find((e) => e.id === employeeId);
      await appendActivity(
        'roster_edited',
        'roster_entry',
        updatedEntry.id,
        `Updated ${emp?.full_name || employeeId} on ${formatDisplayDate(entryDate)} → ${status} (${newAsgRecords.length} process assignment(s)).`
      );
      toast.success('Schedule updated and revalidated.');
      return reval;
    },
    [db, commitLocal, appendActivity, toast]
  );

  /**
   * Assign a backup employee to cover a specific conflict (brand/process/date) and revalidate!
   */
  const assignBackupForConflict = useCallback(
    async ({ conflict, backupEmployeeId }) => {
      const rosterId = conflict.roster_id;
      const dateStr = conflict.conflict_date;
      const backupEmp = db.employees.find((e) => e.id === backupEmployeeId);
      if (!backupEmp) return null;

      // Guard: refuse if on approved leave/comp-off
      const lv = getEmployeeLeaveOnDate(backupEmployeeId, dateStr, db.leave_requests);
      if (lv) {
        toast.error(`${backupEmp.full_name} is on approved ${lv.status} on ${formatDisplayDate(dateStr)}.`);
        return null;
      }

      const existingAsgs = db.roster_entry_assignments.filter(
        (a) =>
          a.roster_id === rosterId &&
          a.employee_id === backupEmployeeId &&
          a.entry_date === dateStr
      );
      const mergedAsgs = [
        ...existingAsgs.filter(
          (a) => !(a.brand_id === conflict.brand_id && a.process_id === conflict.process_id)
        ),
        {
          brand_id: conflict.brand_id,
          process_id: conflict.process_id,
          source: 'backup',
        },
      ];

      const brand = db.brands.find((b) => b.id === conflict.brand_id);
      const proc = db.processes.find((p) => p.id === conflict.process_id);

      const reval = await updateRosterEntry({
        rosterId,
        employeeId: backupEmployeeId,
        entryDate: dateStr,
        status: 'WORKING',
        assignments: mergedAsgs,
        overrideReason: `Assigned as backup for ${brand?.name || conflict.brand_id} (${proc?.code || ''})`,
      });

      await appendActivity(
        'backup_assigned',
        'conflict',
        conflict.id,
        `Assigned ${backupEmp.full_name} as backup for ${brand?.name} (${proc?.code}) on ${formatDisplayDate(dateStr)}.`
      );
      return reval;
    },
    [db, updateRosterEntry, appendActivity, toast]
  );

  /**
   * Reruns full constraint validation against an existing roster.
   * Never marks conflicts resolved arbitrarily — checks actual data!
   */
  const revalidateRoster = useCallback(
    async (rosterId) => {
      const roster = db.rosters.find((r) => r.id === rosterId);
      if (!roster) return null;
      const entries = db.roster_entries.filter((e) => e.roster_id === rosterId);
      const entryAssignments = db.roster_entry_assignments.filter((a) => a.roster_id === rosterId);

      const { conflicts, stats } = validateRoster({ roster, entries, entryAssignments, data: db });
      const updatedRoster = {
        ...roster,
        status: conflicts.some((c) => c.severity === 'critical') ? 'needs_review' : 'generated',
        summary_stats: stats,
      };

      commitLocal((prev) => ({
        ...prev,
        rosters: prev.rosters.map((r) => (r.id === rosterId ? updatedRoster : r)),
        scheduling_conflicts: [
          ...prev.scheduling_conflicts.filter((c) => c.roster_id !== rosterId),
          ...conflicts,
        ],
      }));

      if (isSupabaseConfigured) {
        await upsertSupabaseRow('rosters', updatedRoster);
        await deleteSupabaseByRoster('scheduling_conflicts', rosterId);
        await upsertSupabaseBatch('scheduling_conflicts', conflicts);
      }

      const crit = conflicts.filter((c) => c.severity === 'critical').length;
      toast.info(
        `Validation complete: ${stats.coveragePercent}% coverage, ${crit} critical & ${conflicts.length - crit} warning/info conflicts.`
      );
      return { roster: updatedRoster, conflicts, stats };
    },
    [db, commitLocal, toast]
  );

  /**
   * Batch-applies manager-approved AI Auto-Resolve actions cleanly, then runs real
   * constraint validation to confirm actual resolved conflicts & updated coverage %.
   */
  const applyAutoResolutionPlan = useCallback(
    async (rosterId, selectedActions = []) => {
      const roster = db.rosters.find((r) => r.id === rosterId);
      if (!roster || !selectedActions.length) return null;

      let nextEntries = db.roster_entries
        .filter((e) => e.roster_id === rosterId)
        .map((e) => ({ ...e }));
      let nextAsgs = db.roster_entry_assignments
        .filter((a) => a.roster_id === rosterId)
        .map((a) => ({ ...a }));

      const beforeCrit = db.scheduling_conflicts.filter(
        (c) => c.roster_id === rosterId && c.severity === 'critical'
      ).length;

      const touchedEntryIds = new Set();
      const touchedEmpDates = new Set();

      for (const act of selectedActions) {
        const key = `${act.employeeId}:${act.dateStr}`;
        touchedEmpDates.add(key);

        if (act.actionType === 'clear_leave_assignment') {
          const idx = nextEntries.findIndex(
            (e) => e.employee_id === act.employeeId && e.entry_date === act.dateStr
          );
          if (idx !== -1) {
            nextEntries[idx] = {
              ...nextEntries[idx],
              status: act.newStatus,
              notes: `AI Auto-Resolve: cleared shift to respect approved ${act.newStatus}`,
              is_manual_override: false,
            };
            touchedEntryIds.add(nextEntries[idx].id);
          }
          nextAsgs = nextAsgs.filter(
            (a) => !(a.employee_id === act.employeeId && a.entry_date === act.dateStr)
          );
        } else if (act.actionType === 'assign_backup') {
          let entry = nextEntries.find(
            (e) => e.employee_id === act.employeeId && e.entry_date === act.dateStr
          );
          if (entry) {
            entry.status = 'WORKING';
            entry.is_manual_override = true;
            entry.override_reason = `AI Auto-Resolve backup for ${act.brandName} (${act.processCode})`;
            entry.notes = entry.override_reason;
            touchedEntryIds.add(entry.id);
          } else {
            entry = {
              id: `ENT-${rosterId}-${act.employeeId}-${act.dateStr}`,
              roster_id: rosterId,
              employee_id: act.employeeId,
              entry_date: act.dateStr,
              status: 'WORKING',
              is_manual_override: true,
              override_reason: `AI Auto-Resolve backup for ${act.brandName} (${act.processCode})`,
              notes: `AI Auto-Resolve backup for ${act.brandName} (${act.processCode})`,
            };
            nextEntries.push(entry);
            touchedEntryIds.add(entry.id);
          }

          const alreadyExists = nextAsgs.some(
            (a) =>
              a.employee_id === act.employeeId &&
              a.entry_date === act.dateStr &&
              a.brand_id === act.brandId &&
              a.process_id === act.processId
          );
          if (!alreadyExists) {
            nextAsgs.push({
              id: `REA-${rosterId}-${act.employeeId}-${act.dateStr}-${act.processId}`,
              roster_entry_id: entry.id,
              roster_id: rosterId,
              employee_id: act.employeeId,
              entry_date: act.dateStr,
              brand_id: act.brandId,
              process_id: act.processId,
              source: 'backup',
            });
          }
        }
      }

      // Re-run REAL constraint validation across the entire roster
      const { conflicts, stats } = validateRoster({
        roster,
        entries: nextEntries,
        entryAssignments: nextAsgs,
        data: db,
      });

      const updatedRoster = {
        ...roster,
        status: conflicts.some((c) => c.severity === 'critical') ? 'needs_review' : 'generated',
        summary_stats: stats,
      };

      commitLocal((prev) => ({
        ...prev,
        rosters: prev.rosters.map((r) => (r.id === rosterId ? updatedRoster : r)),
        roster_entries: [
          ...prev.roster_entries.filter((e) => e.roster_id !== rosterId),
          ...nextEntries,
        ],
        roster_entry_assignments: [
          ...prev.roster_entry_assignments.filter((a) => a.roster_id !== rosterId),
          ...nextAsgs,
        ],
        scheduling_conflicts: [
          ...prev.scheduling_conflicts.filter((c) => c.roster_id !== rosterId),
          ...conflicts,
        ],
      }));

      if (isSupabaseConfigured) {
        const touchedEntries = nextEntries.filter((e) => touchedEntryIds.has(e.id));
        if (touchedEntries.length) {
          await upsertSupabaseBatch('roster_entries', touchedEntries, 200);
        }
        for (const empDate of touchedEmpDates) {
          const [empId, d] = empDate.split(':');
          await deleteSupabaseEntryAssignments(rosterId, empId, d);
          const rows = nextAsgs.filter((a) => a.employee_id === empId && a.entry_date === d);
          if (rows.length) {
            await upsertSupabaseBatch('roster_entry_assignments', rows, 200);
          }
        }
        await upsertSupabaseRow('rosters', updatedRoster);
        await deleteSupabaseByRoster('scheduling_conflicts', rosterId);
        await upsertSupabaseBatch('scheduling_conflicts', conflicts, 100);
      }

      const resolvedCount = Math.max(0, beforeCrit - stats.criticalConflicts);
      await appendActivity(
        'ai_auto_resolved',
        'roster',
        rosterId,
        `AI Auto-Resolve applied ${selectedActions.length} verified action(s): resolved ${resolvedCount} critical conflict(s). Coverage now ${stats.coveragePercent}%.`
      );
      toast.success(
        `Applied ${selectedActions.length} fix(es) — ${resolvedCount} critical conflict(s) resolved! Coverage is now ${stats.coveragePercent}%.`,
        'AI Auto-Resolve Complete'
      );

      return { roster: updatedRoster, conflicts, stats, resolvedCount };
    },
    [db, commitLocal, appendActivity, toast]
  );

  // ==================== DEMO & CLOUD UTILITIES ====================
  const resetDemoData = useCallback(() => {
    const fresh = resetLocalDB();
    setDb(fresh);
    setActiveRosterId(fresh.rosters?.[0]?.id || null);
    toast.success('Local demo database reset to fresh seed state (32 employees, 15 brands).');
  }, [toast]);

  const seedRemoteSupabase = useCallback(async () => {
    const fresh = buildInitialSeedState();
    await seedSupabaseDatabase(fresh);
    await refreshData();
    toast.success('Supabase PostgreSQL seeded with 32 employees, 15 brands, 33 processes & December 2026 roster!');
  }, [refreshData, toast]);

  const activeRoster =
    db?.rosters?.find((r) => r.id === activeRosterId) || db?.rosters?.[0] || null;

  return (
    <DataContext.Provider
      value={{
        db,
        loading,
        syncError,
        isSupabaseConfigured,
        activeRoster,
        activeRosterId: activeRoster?.id || null,
        setActiveRosterId,
        refreshData,
        // Pods
        savePod,
        deletePod,
        // Employees
        saveEmployee,
        deactivateEmployee,
        // Brands
        saveBrand,
        deleteBrand,
        // Processes & Operating Rules
        saveProcess,
        deleteProcess,
        // Assignments
        upsertAssignment,
        removeAssignment,
        // Availability & Holidays
        saveAvailability,
        saveHoliday,
        deleteHoliday,
        // Leaves
        createLeaveRequest,
        reviewLeaveRequest,
        // Roster & Conflicts
        generateRoster,
        updateRosterEntry,
        assignBackupForConflict,
        applyAutoResolutionPlan,
        revalidateRoster,
        // Utilities
        resetDemoData,
        seedRemoteSupabase,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
