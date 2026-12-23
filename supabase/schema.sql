-- =============================================================================
-- RosterFlow — Smart Workforce & Operations Management System
-- Datastraw Technologies | PostgreSQL / Supabase Schema
-- =============================================================================

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- Helper trigger function for updated_at timestamps
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================================
-- 1. PROFILES (extends auth.users)
-- =============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null default 'ops_manager' check (role in ('admin', 'ops_manager', 'pod_lead', 'viewer')),
  avatar_initials text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- Automatically create a profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, avatar_initials)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'role', 'ops_manager'),
    upper(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.email), 2))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- 2. PODS
-- =============================================================================
create table if not exists public.pods (
  id text primary key, -- e.g. 'pod-alpha'
  code text not null unique, -- e.g. 'POD-A'
  name text not null unique,
  description text default '',
  color text not null default '#4f46e5',
  lead_employee_id text, -- FK added after employees table creation
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_pods_updated_at on public.pods;
create trigger trg_pods_updated_at
  before update on public.pods
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 3. EMPLOYEES
-- =============================================================================
create table if not exists public.employees (
  id text primary key, -- e.g. 'DS-101'
  employee_code text not null unique,
  full_name text not null,
  email text not null unique,
  phone text default '',
  designation text not null,
  pod_id text references public.pods(id) on delete set null,
  is_pod_lead boolean not null default false,
  employment_status text not null default 'active' check (employment_status in ('active', 'on_notice', 'inactive')),
  preferred_weekly_off text not null default 'Sunday', -- primary day name
  skills text[] not null default '{}', -- e.g. '{CS,ACC,NDR,Retention}'
  max_brands_per_day integer not null default 2 check (max_brands_per_day >= 1 and max_brands_per_day <= 10),
  max_processes_per_day integer not null default 3 check (max_processes_per_day >= 1 and max_processes_per_day <= 10),
  joined_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_employees_pod_id on public.employees(pod_id);
create index if not exists idx_employees_status on public.employees(employment_status);

drop trigger if exists trg_employees_updated_at on public.employees;
create trigger trg_employees_updated_at
  before update on public.employees
  for each row execute function public.handle_updated_at();

-- Add circular FK from pods.lead_employee_id -> employees.id
alter table public.pods
  drop constraint if exists fk_pods_lead_employee;
alter table public.pods
  add constraint fk_pods_lead_employee
  foreign key (lead_employee_id) references public.employees(id) on delete set null;

-- =============================================================================
-- 4. BRANDS
-- =============================================================================
create table if not exists public.brands (
  id text primary key, -- e.g. 'BRD-01'
  brand_code text not null unique,
  name text not null unique,
  category text default 'D2C',
  description text default '',
  pod_id text references public.pods(id) on delete set null,
  staffing_model text not null default 'single_resource' check (staffing_model in ('single_resource', 'multi_resource')),
  operating_days text[] not null default '{Mon,Tue,Wed,Thu,Fri,Sat,Sun}',
  operates_on_holidays boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_brands_pod_id on public.brands(pod_id);

drop trigger if exists trg_brands_updated_at on public.brands;
create trigger trg_brands_updated_at
  before update on public.brands
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 5. PROCESSES (brand-specific operational processes)
-- =============================================================================
create table if not exists public.processes (
  id text primary key, -- e.g. 'PRC-01'
  code text not null check (code in ('CS', 'ACC', 'NDR', 'RET', 'OTH')),
  name text not null,
  description text default '',
  brand_id text not null references public.brands(id) on delete cascade,
  min_staffing integer not null default 1 check (min_staffing >= 0),
  priority integer not null default 1 check (priority >= 1 and priority <= 5), -- 1 = highest
  incompatible_process_codes text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, code, name)
);

create index if not exists idx_processes_brand_id on public.processes(brand_id);

drop trigger if exists trg_processes_updated_at on public.processes;
create trigger trg_processes_updated_at
  before update on public.processes
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 6. OPERATING RULES (process/brand level calendars & overrides)
-- =============================================================================
create table if not exists public.operating_rules (
  id text primary key,
  brand_id text not null references public.brands(id) on delete cascade,
  process_id text references public.processes(id) on delete cascade,
  operating_days text[] not null default '{Mon,Tue,Wed,Thu,Fri,Sat}',
  sunday_rule text not null default 'off' check (sunday_rule in ('working', 'off', 'reduced')),
  holiday_rule text not null default 'off' check (holiday_rule in ('working', 'off', 'skeleton')),
  effective_from date,
  effective_to date,
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, process_id)
);

create index if not exists idx_operating_rules_brand on public.operating_rules(brand_id);
-- Prevent duplicate brand-default rules where process_id IS NULL (PostgreSQL treats NULL != NULL in UNIQUE)
create unique index if not exists idx_operating_rules_brand_default
  on public.operating_rules(brand_id)
  where process_id is null;

drop trigger if exists trg_operating_rules_updated_at on public.operating_rules;
create trigger trg_operating_rules_updated_at
  before update on public.operating_rules
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 7. COVERAGE REQUIREMENTS (minimum & preferred staffing by day)
-- =============================================================================
create table if not exists public.coverage_requirements (
  id text primary key,
  brand_id text not null references public.brands(id) on delete cascade,
  process_id text not null references public.processes(id) on delete cascade,
  day_of_week text, -- null means default for all operating days
  min_staffing integer not null default 1 check (min_staffing >= 0),
  preferred_staffing integer not null default 1 check (preferred_staffing >= min_staffing),
  is_mandatory boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_coverage_req_process on public.coverage_requirements(brand_id, process_id);

drop trigger if exists trg_coverage_requirements_updated_at on public.coverage_requirements;
create trigger trg_coverage_requirements_updated_at
  before update on public.coverage_requirements
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 8. EMPLOYEE ASSIGNMENTS (M:N employee <-> brand <-> process)
-- =============================================================================
create table if not exists public.employee_assignments (
  id text primary key,
  employee_id text not null references public.employees(id) on delete cascade,
  brand_id text not null references public.brands(id) on delete cascade,
  process_id text not null references public.processes(id) on delete cascade,
  assignment_role text not null default 'primary' check (assignment_role in ('primary', 'secondary', 'backup')),
  capacity_weight numeric(4,2) not null default 1.00,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, brand_id, process_id)
);

create index if not exists idx_emp_assign_emp on public.employee_assignments(employee_id);
create index if not exists idx_emp_assign_brand on public.employee_assignments(brand_id);
create index if not exists idx_emp_assign_process on public.employee_assignments(process_id);

drop trigger if exists trg_employee_assignments_updated_at on public.employee_assignments;
create trigger trg_employee_assignments_updated_at
  before update on public.employee_assignments
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 9. EMPLOYEE AVAILABILITY (weekly off rules, rotations, constraints)
-- =============================================================================
create table if not exists public.employee_availability (
  id text primary key,
  employee_id text not null unique references public.employees(id) on delete cascade,
  weekly_off_days text[] not null default '{Sunday}',
  is_rotating boolean not null default false,
  rotation_pattern text[] not null default '{}', -- e.g. '{Sunday,Monday,Tuesday}'
  rotation_anchor_date date,
  weekly_off_is_hard_constraint boolean not null default false,
  unavailable_dates text[] not null default '{}',
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_employee_availability_updated_at on public.employee_availability;
create trigger trg_employee_availability_updated_at
  before update on public.employee_availability
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 10. LEAVE REQUESTS (Planned Leaves & Comp-Offs)
-- =============================================================================
create table if not exists public.leave_requests (
  id text primary key,
  employee_id text not null references public.employees(id) on delete cascade,
  leave_type text not null default 'leave' check (leave_type in ('leave', 'comp_off')),
  start_date date not null,
  end_date date not null,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create index if not exists idx_leave_requests_emp on public.leave_requests(employee_id);
create index if not exists idx_leave_requests_dates on public.leave_requests(start_date, end_date);
create index if not exists idx_leave_requests_status on public.leave_requests(status);

drop trigger if exists trg_leave_requests_updated_at on public.leave_requests;
create trigger trg_leave_requests_updated_at
  before update on public.leave_requests
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 11. PUBLIC HOLIDAYS & SCOPED APPLICABILITY
-- =============================================================================
create table if not exists public.public_holidays (
  id text primary key,
  name text not null,
  holiday_date date not null,
  description text default '',
  applies_to_all_brands boolean not null default true,
  brand_ids text[] not null default '{}',
  process_codes text[] not null default '{}', -- empty means all processes
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, holiday_date)
);

create index if not exists idx_public_holidays_date on public.public_holidays(holiday_date);

drop trigger if exists trg_public_holidays_updated_at on public.public_holidays;
create trigger trg_public_holidays_updated_at
  before update on public.public_holidays
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 12. ROSTERS
-- =============================================================================
create table if not exists public.rosters (
  id text primary key, -- e.g. 'ROS-2026-12-company'
  month integer not null check (month >= 1 and month <= 12),
  year integer not null check (year >= 2020 and year <= 2100),
  scope_type text not null default 'company' check (scope_type in ('company', 'pod')),
  pod_id text references public.pods(id) on delete set null,
  status text not null default 'generated' check (status in ('draft', 'generated', 'published', 'needs_review')),
  summary_stats jsonb not null default '{}'::jsonb,
  generated_by text,
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year, month, scope_type, pod_id)
);

-- Prevent duplicate company-wide rosters where pod_id IS NULL (PostgreSQL treats NULL != NULL in UNIQUE)
create unique index if not exists idx_rosters_company_unique
  on public.rosters(year, month, scope_type)
  where pod_id is null;

drop trigger if exists trg_rosters_updated_at on public.rosters;
create trigger trg_rosters_updated_at
  before update on public.rosters
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 13. ROSTER ENTRIES & NORMALIZED DAILY ASSIGNMENTS
-- =============================================================================
create table if not exists public.roster_entries (
  id text primary key,
  roster_id text not null references public.rosters(id) on delete cascade,
  employee_id text not null references public.employees(id) on delete cascade,
  entry_date date not null,
  status text not null check (status in (
    'WORKING',
    'WEEKLY OFF',
    'LEAVE',
    'COMP-OFF',
    'PUBLIC HOLIDAY',
    'NOT REQUIRED'
  )),
  is_manual_override boolean not null default false,
  override_reason text default '',
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (roster_id, employee_id, entry_date)
);

create index if not exists idx_roster_entries_roster on public.roster_entries(roster_id);
create index if not exists idx_roster_entries_emp_date on public.roster_entries(employee_id, entry_date);

drop trigger if exists trg_roster_entries_updated_at on public.roster_entries;
create trigger trg_roster_entries_updated_at
  before update on public.roster_entries
  for each row execute function public.handle_updated_at();

create table if not exists public.roster_entry_assignments (
  id text primary key,
  roster_entry_id text not null references public.roster_entries(id) on delete cascade,
  roster_id text not null references public.rosters(id) on delete cascade,
  employee_id text not null references public.employees(id) on delete cascade,
  entry_date date not null,
  brand_id text not null references public.brands(id) on delete cascade,
  process_id text not null references public.processes(id) on delete cascade,
  source text not null default 'auto' check (source in ('auto', 'manual', 'backup')),
  created_at timestamptz not null default now(),
  unique (roster_id, employee_id, entry_date, brand_id, process_id)
);

create index if not exists idx_rea_roster_date on public.roster_entry_assignments(roster_id, entry_date);
create index if not exists idx_rea_brand_process on public.roster_entry_assignments(brand_id, process_id, entry_date);
create index if not exists idx_rea_emp_date on public.roster_entry_assignments(roster_id, employee_id, entry_date);

-- =============================================================================
-- 14. SCHEDULING CONFLICTS
-- =============================================================================
create table if not exists public.scheduling_conflicts (
  id text primary key,
  roster_id text not null references public.rosters(id) on delete cascade,
  conflict_date date not null,
  brand_id text references public.brands(id) on delete set null,
  process_id text references public.processes(id) on delete set null,
  employee_id text references public.employees(id) on delete set null,
  conflict_type text not null check (conflict_type in (
    'no_employee_available',
    'insufficient_staffing',
    'assigned_on_leave',
    'assigned_on_weekly_off',
    'incompatible_overlap',
    'capacity_exceeded',
    'multi_brand_cascade_gap',
    'mandatory_constraint_violated'
  )),
  severity text not null check (severity in ('critical', 'warning', 'informational')),
  explanation text not null,
  suggested_resolution text default '',
  suggested_backup_ids text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conflicts_roster on public.scheduling_conflicts(roster_id);
create index if not exists idx_conflicts_severity on public.scheduling_conflicts(severity, status);

drop trigger if exists trg_scheduling_conflicts_updated_at on public.scheduling_conflicts;
create trigger trg_scheduling_conflicts_updated_at
  before update on public.scheduling_conflicts
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 15. ACTIVITY LOGS (Audit trail for dashboard & change management)
-- =============================================================================
create table if not exists public.activity_logs (
  id text primary key,
  action_type text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  actor text not null default 'Operations Manager',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created on public.activity_logs(created_at desc);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.pods enable row level security;
alter table public.employees enable row level security;
alter table public.brands enable row level security;
alter table public.processes enable row level security;
alter table public.operating_rules enable row level security;
alter table public.coverage_requirements enable row level security;
alter table public.employee_assignments enable row level security;
alter table public.employee_availability enable row level security;
alter table public.leave_requests enable row level security;
alter table public.public_holidays enable row level security;
alter table public.rosters enable row level security;
alter table public.roster_entries enable row level security;
alter table public.roster_entry_assignments enable row level security;
alter table public.scheduling_conflicts enable row level security;
alter table public.activity_logs enable row level security;

-- Profile policies: users can view/insert/edit their own profile
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Operational tables: authenticated workspace members can read and manage records
-- (In multi-tenant production, tighten write policies to admin/ops_manager roles using profiles.role)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'pods',
    'employees',
    'brands',
    'processes',
    'operating_rules',
    'coverage_requirements',
    'employee_assignments',
    'employee_availability',
    'leave_requests',
    'public_holidays',
    'rosters',
    'roster_entries',
    'roster_entry_assignments',
    'scheduling_conflicts',
    'activity_logs'
  ]
  loop
    execute format('drop policy if exists "%s_auth_select" on public.%I', tbl, tbl);
    execute format('drop policy if exists "%s_auth_insert" on public.%I', tbl, tbl);
    execute format('drop policy if exists "%s_auth_update" on public.%I', tbl, tbl);
    execute format('drop policy if exists "%s_auth_delete" on public.%I', tbl, tbl);
    execute format('create policy "%s_auth_select" on public.%I for select to authenticated using (true)', tbl, tbl);
    execute format('create policy "%s_auth_insert" on public.%I for insert to authenticated with check (true)', tbl, tbl);
    execute format('create policy "%s_auth_update" on public.%I for update to authenticated using (true) with check (true)', tbl, tbl);
    execute format('create policy "%s_auth_delete" on public.%I for delete to authenticated using (true)', tbl, tbl);
  end loop;
end $$;
