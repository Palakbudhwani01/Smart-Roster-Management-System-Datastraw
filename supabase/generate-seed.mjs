import fs from 'node:fs';
import { createSeedData } from '../src/data/seedData.js';

const d = createSeedData();

const q = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v)) {
    return `ARRAY[${v.map((x) => `'${String(x).replace(/'/g, "''")}'`).join(',')}]::text[]`;
  }
  return `'${String(v).replace(/'/g, "''")}'`;
};

const lines = [
  '-- =============================================================================',
  '-- RosterFlow Seed Data (Datastraw Technologies)',
  '-- Generated directly from src/data/seedData.js',
  '-- 4 Pods | 32 Employees | 15 Brands (12 single / 3 multi = 80%) | 33 Processes',
  '-- =============================================================================',
  'BEGIN;',
  '',
];

for (const p of d.pods) {
  lines.push(
    `INSERT INTO public.pods (id, code, name, description, color, lead_employee_id, is_active) VALUES (${q(p.id)}, ${q(p.code)}, ${q(p.name)}, ${q(p.description)}, ${q(p.color)}, NULL, ${q(p.is_active)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const e of d.employees) {
  lines.push(
    `INSERT INTO public.employees (id, employee_code, full_name, email, phone, designation, pod_id, is_pod_lead, employment_status, preferred_weekly_off, skills, max_brands_per_day, max_processes_per_day, joined_date) VALUES (${q(e.id)}, ${q(e.employee_code)}, ${q(e.full_name)}, ${q(e.email)}, ${q(e.phone)}, ${q(e.designation)}, ${q(e.pod_id)}, ${q(e.is_pod_lead)}, ${q(e.employment_status)}, ${q(e.preferred_weekly_off)}, ${q(e.skills)}, ${q(e.max_brands_per_day)}, ${q(e.max_processes_per_day)}, ${q(e.joined_date)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const p of d.pods) {
  lines.push(`UPDATE public.pods SET lead_employee_id = ${q(p.lead_employee_id)} WHERE id = ${q(p.id)};`);
}
lines.push('');

for (const b of d.brands) {
  lines.push(
    `INSERT INTO public.brands (id, brand_code, name, category, description, pod_id, staffing_model, operating_days, operates_on_holidays, is_active) VALUES (${q(b.id)}, ${q(b.brand_code)}, ${q(b.name)}, ${q(b.category)}, ${q(b.description)}, ${q(b.pod_id)}, ${q(b.staffing_model)}, ${q(b.operating_days)}, ${q(b.operates_on_holidays)}, ${q(b.is_active)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const p of d.processes) {
  lines.push(
    `INSERT INTO public.processes (id, code, name, description, brand_id, min_staffing, priority, incompatible_process_codes, is_active) VALUES (${q(p.id)}, ${q(p.code)}, ${q(p.name)}, ${q(p.description)}, ${q(p.brand_id)}, ${q(p.min_staffing)}, ${q(p.priority)}, ${q(p.incompatible_process_codes)}, ${q(p.is_active)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const r of d.operating_rules) {
  lines.push(
    `INSERT INTO public.operating_rules (id, brand_id, process_id, operating_days, sunday_rule, holiday_rule, notes) VALUES (${q(r.id)}, ${q(r.brand_id)}, ${q(r.process_id)}, ${q(r.operating_days)}, ${q(r.sunday_rule)}, ${q(r.holiday_rule)}, ${q(r.notes)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const c of d.coverage_requirements) {
  lines.push(
    `INSERT INTO public.coverage_requirements (id, brand_id, process_id, day_of_week, min_staffing, preferred_staffing, is_mandatory) VALUES (${q(c.id)}, ${q(c.brand_id)}, ${q(c.process_id)}, ${q(c.day_of_week)}, ${q(c.min_staffing)}, ${q(c.preferred_staffing)}, ${q(c.is_mandatory)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const a of d.employee_assignments) {
  lines.push(
    `INSERT INTO public.employee_assignments (id, employee_id, brand_id, process_id, assignment_role, capacity_weight, is_active) VALUES (${q(a.id)}, ${q(a.employee_id)}, ${q(a.brand_id)}, ${q(a.process_id)}, ${q(a.assignment_role)}, ${q(a.capacity_weight)}, ${q(a.is_active)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const av of d.employee_availability) {
  lines.push(
    `INSERT INTO public.employee_availability (id, employee_id, weekly_off_days, is_rotating, rotation_pattern, rotation_anchor_date, weekly_off_is_hard_constraint, unavailable_dates, notes) VALUES (${q(av.id)}, ${q(av.employee_id)}, ${q(av.weekly_off_days)}, ${q(av.is_rotating)}, ${q(av.rotation_pattern)}, ${q(av.rotation_anchor_date)}, ${q(av.weekly_off_is_hard_constraint)}, ${q(av.unavailable_dates)}, ${q(av.notes)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const h of d.public_holidays) {
  lines.push(
    `INSERT INTO public.public_holidays (id, name, holiday_date, description, applies_to_all_brands, brand_ids, process_codes) VALUES (${q(h.id)}, ${q(h.name)}, ${q(h.holiday_date)}, ${q(h.description)}, ${q(h.applies_to_all_brands)}, ${q(h.brand_ids)}, ${q(h.process_codes)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const l of d.leave_requests) {
  lines.push(
    `INSERT INTO public.leave_requests (id, employee_id, leave_type, start_date, end_date, reason, status, reviewed_by, reviewed_at) VALUES (${q(l.id)}, ${q(l.employee_id)}, ${q(l.leave_type)}, ${q(l.start_date)}, ${q(l.end_date)}, ${q(l.reason)}, ${q(l.status)}, ${q(l.reviewed_by)}, ${q(l.reviewed_at)}) ON CONFLICT (id) DO NOTHING;`
  );
}
lines.push('');

for (const ac of d.activity_logs) {
  lines.push(
    `INSERT INTO public.activity_logs (id, action_type, entity_type, entity_id, summary, actor, created_at) VALUES (${q(ac.id)}, ${q(ac.action_type)}, ${q(ac.entity_type)}, ${q(ac.entity_id)}, ${q(ac.summary)}, ${q(ac.actor)}, ${q(ac.created_at)}) ON CONFLICT (id) DO NOTHING;`
  );
}

lines.push('');
lines.push('COMMIT;');
fs.writeFileSync('supabase/seed.sql', lines.join('\n'));
console.log('Generated supabase/seed.sql successfully:', lines.length, 'lines');
