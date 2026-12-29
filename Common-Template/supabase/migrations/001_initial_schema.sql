-- WorkshopCare — 001_initial_schema.sql
-- PostgreSQL schema for Supabase

create extension if not exists "pgcrypto";

-- Helper function to keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Workshops
create table if not exists public.workshops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  timezone text not null default 'Asia/Kolkata',
  reminder_days_before integer not null default 7 check (reminder_days_before between 1 and 90),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_workshops_updated_at on public.workshops;
create trigger trg_workshops_updated_at
  before update on public.workshops
  for each row execute function public.set_updated_at();

-- 2. Profiles (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null unique,
  role text not null default 'technician' check (role in ('owner', 'technician')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_workshop_id on public.profiles (workshop_id);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3. Machines
create table if not exists public.machines (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  machine_code text not null check (char_length(trim(machine_code)) >= 1),
  model_number text,
  purchase_date date not null,
  service_interval_days integer not null check (service_interval_days between 1 and 3650),
  last_service_date date,
  next_service_date date not null,
  status text not null default 'operational' check (
    status in ('operational', 'due_soon', 'overdue', 'under_repair', 'retired')
  ),
  notes text,
  version integer not null default 1 check (version >= 1),
  client_id text unique,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (workshop_id, machine_code)
);

create index if not exists idx_machines_workshop_id on public.machines (workshop_id);
create index if not exists idx_machines_next_service_date on public.machines (workshop_id, next_service_date);
create index if not exists idx_machines_status on public.machines (workshop_id, status);

drop trigger if exists trg_machines_updated_at on public.machines;
create trigger trg_machines_updated_at
  before update on public.machines
  for each row execute function public.set_updated_at();

-- 4. Service Records
create table if not exists public.service_records (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  machine_id uuid not null references public.machines (id) on delete cascade,
  technician_id uuid references public.profiles (id) on delete set null,
  technician_name text not null,
  service_date date not null,
  description text not null check (char_length(trim(description)) >= 2),
  parts_replaced text,
  cost numeric(12, 2) not null default 0 check (cost >= 0),
  notes text,
  client_id text unique,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_service_records_workshop on public.service_records (workshop_id);
create index if not exists idx_service_records_machine_date on public.service_records (machine_id, service_date desc);

drop trigger if exists trg_service_records_updated_at on public.service_records;
create trigger trg_service_records_updated_at
  before update on public.service_records
  for each row execute function public.set_updated_at();

-- 5. Breakdown Reports
create table if not exists public.breakdown_reports (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  machine_id uuid not null references public.machines (id) on delete cascade,
  reported_by uuid references public.profiles (id) on delete set null,
  breakdown_date date not null,
  issue_description text not null check (char_length(trim(issue_description)) >= 3),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  repair_status text not null default 'open' check (repair_status in ('open', 'in_progress', 'resolved')),
  repair_notes text,
  resolution_date date,
  client_id text unique,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_breakdowns_workshop on public.breakdown_reports (workshop_id);
create index if not exists idx_breakdowns_machine on public.breakdown_reports (machine_id, breakdown_date desc);
create index if not exists idx_breakdowns_status on public.breakdown_reports (workshop_id, repair_status);

drop trigger if exists trg_breakdowns_updated_at on public.breakdown_reports;
create trigger trg_breakdowns_updated_at
  before update on public.breakdown_reports
  for each row execute function public.set_updated_at();

-- 6. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  machine_id uuid references public.machines (id) on delete cascade,
  type text not null check (type in ('upcoming', 'due_today', 'overdue', 'breakdown')),
  title text not null,
  message text not null,
  due_date date,
  dedup_key text not null unique,
  is_read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_workshop_read on public.notifications (workshop_id, is_read, created_at desc);
