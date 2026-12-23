import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { createSeedData } from '../data/seedData';
import { generateMonthlyRoster } from '../engine/scheduler';
import { DEFAULT_MONTH, DEFAULT_YEAR } from '../lib/constants';

const STORAGE_KEY = 'rosterflow_local_db_v1';

const TABLE_NAMES = [
  'pods',
  'employees',
  'brands',
  'processes',
  'operating_rules',
  'coverage_requirements',
  'employee_assignments',
  'employee_availability',
  'public_holidays',
  'leave_requests',
  'rosters',
  'roster_entries',
  'roster_entry_assignments',
  'scheduling_conflicts',
  'activity_logs',
];

export function buildInitialSeedState() {
  const seed = createSeedData();
  const generated = generateMonthlyRoster({
    year: DEFAULT_YEAR,
    month: DEFAULT_MONTH,
    scopeType: 'company',
    podId: null,
    data: seed,
    actor: 'RosterFlow Engine',
  });
  return {
    ...seed,
    rosters: [generated.roster],
    roster_entries: generated.roster_entries,
    roster_entry_assignments: generated.roster_entry_assignments,
    scheduling_conflicts: generated.scheduling_conflicts,
  };
}

export function loadLocalDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.employees) && parsed.employees.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('RosterFlow: Failed reading localStorage, re-seeding.', err);
  }
  const fresh = buildInitialSeedState();
  saveLocalDB(fresh);
  return fresh;
}

export function saveLocalDB(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('RosterFlow: Failed saving to localStorage', err);
  }
}

export function resetLocalDB() {
  const fresh = buildInitialSeedState();
  saveLocalDB(fresh);
  return fresh;
}

/**
 * Fetches ALL rows from a Supabase table safely using range pagination.
 * Prevents PostgREST's default 1,000-row cap from silently truncating roster_entries
 * or roster_entry_assignments when managing 33+ employees or multiple months!
 */
async function fetchAllSupabaseRows(table, pageSize = 1000) {
  const allRows = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Supabase table "${table}" error: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

export async function loadSupabaseDB() {
  if (!isSupabaseConfigured || !supabase) return null;

  const results = await Promise.all(
    TABLE_NAMES.map(async (table) => {
      const rows = await fetchAllSupabaseRows(table);
      return [table, rows];
    })
  );

  const db = Object.fromEntries(results);
  db.activity_logs.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  return db;
}

export async function upsertSupabaseRow(table, row) {
  if (!isSupabaseConfigured || !supabase) return;
  const cleanRow = { ...row };
  delete cleanRow.undefined;
  const { error } = await supabase.from(table).upsert(cleanRow);
  if (error) throw new Error(`Failed saving to ${table}: ${error.message}`);
}

export async function upsertSupabaseBatch(table, rows, chunkSize = 250) {
  if (!isSupabaseConfigured || !supabase || !rows?.length) return;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from(table).upsert(chunk);
    if (error) throw new Error(`Failed batch saving to ${table}: ${error.message}`);
  }
}

export async function deleteSupabaseRow(table, id) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw new Error(`Failed deleting from ${table}: ${error.message}`);
}

export async function deleteSupabaseByColumn(table, column, value) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from(table).delete().eq(column, value);
  if (error) throw new Error(`Failed deleting from ${table} (${column}=${value}): ${error.message}`);
}

export async function deleteSupabaseByRoster(table, rosterId) {
  return deleteSupabaseByColumn(table, 'roster_id', rosterId);
}

/**
 * Surgically clears ONLY one employee's daily shift assignments for a given roster & date,
 * avoiding destructive full-roster deletes during incremental edits or leave approvals.
 */
export async function deleteSupabaseEntryAssignments(rosterId, employeeId, entryDate) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase
    .from('roster_entry_assignments')
    .delete()
    .eq('roster_id', rosterId)
    .eq('employee_id', employeeId)
    .eq('entry_date', entryDate);
  if (error) {
    throw new Error(
      `Failed clearing assignments for ${employeeId} on ${entryDate}: ${error.message}`
    );
  }
}

export async function seedSupabaseDatabase(state) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase credentials are not configured.');
  }
  // Insert in strict FK-safe order (pods without lead_employee_id first to break circular FK)
  const podsWithoutLead = state.pods.map((p) => ({ ...p, lead_employee_id: null }));
  await upsertSupabaseBatch('pods', podsWithoutLead);
  await upsertSupabaseBatch('employees', state.employees);
  await upsertSupabaseBatch('pods', state.pods); // restore lead_employee_id now that employees exist
  await upsertSupabaseBatch('brands', state.brands);
  await upsertSupabaseBatch('processes', state.processes);
  await upsertSupabaseBatch('operating_rules', state.operating_rules);
  await upsertSupabaseBatch('coverage_requirements', state.coverage_requirements);
  await upsertSupabaseBatch('employee_assignments', state.employee_assignments);
  await upsertSupabaseBatch('employee_availability', state.employee_availability);
  await upsertSupabaseBatch('public_holidays', state.public_holidays);
  await upsertSupabaseBatch('leave_requests', state.leave_requests);
  await upsertSupabaseBatch('rosters', state.rosters);
  await upsertSupabaseBatch('roster_entries', state.roster_entries, 200);
  await upsertSupabaseBatch('roster_entry_assignments', state.roster_entry_assignments, 200);
  await upsertSupabaseBatch('scheduling_conflicts', state.scheduling_conflicts, 100);
  await upsertSupabaseBatch('activity_logs', state.activity_logs);
}

export async function checkSupabaseConnection() {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, message: 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is not set.' };
  }
  try {
    const { error } = await supabase.from('pods').select('id').limit(1);
    if (error) {
      return { ok: false, message: error.message };
    }
    return { ok: true, message: 'Connected to Supabase PostgreSQL successfully.' };
  } catch (err) {
    return { ok: false, message: String(err.message || err) };
  }
}
