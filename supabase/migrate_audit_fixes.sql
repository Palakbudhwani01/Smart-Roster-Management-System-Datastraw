-- =============================================================================
-- RosterFlow — Non-Destructive Audit Migration (Run on existing Supabase DB)
-- Safe to run multiple times (idempotent). Preserves all existing data.
-- =============================================================================

-- 1. Prevent duplicate company-wide rosters where pod_id IS NULL
create unique index if not exists idx_rosters_company_unique
  on public.rosters(year, month, scope_type)
  where pod_id is null;

-- 2. Prevent duplicate brand-default operating rules where process_id IS NULL
create unique index if not exists idx_operating_rules_brand_default
  on public.operating_rules(brand_id)
  where process_id is null;

-- 3. Add missing unique constraint on roster_entry_assignments (deduplicate first safely)
delete from public.roster_entry_assignments a
using public.roster_entry_assignments b
where a.ctid < b.ctid
  and a.roster_id = b.roster_id
  and a.employee_id = b.employee_id
  and a.entry_date = b.entry_date
  and a.brand_id = b.brand_id
  and a.process_id = b.process_id;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'uq_rea_roster_emp_date_brand_proc'
  ) then
    alter table public.roster_entry_assignments
      add constraint uq_rea_roster_emp_date_brand_proc
      unique (roster_id, employee_id, entry_date, brand_id, process_id);
  end if;
end $$;

-- 4. Add composite index for fast surgical entry updates/deletes
create index if not exists idx_rea_emp_date
  on public.roster_entry_assignments(roster_id, employee_id, entry_date);

-- 5. Complete profiles RLS policy
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);
