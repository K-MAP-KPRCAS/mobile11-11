-- WorkshopCare — 002_rls_policies.sql
-- Row Level Security for workshop-level isolation and role-based access

-- Helper functions scoped to the authenticated user
create or replace function public.current_workshop_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select workshop_id from public.profiles where id = auth.uid() limit 1;
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$;

-- Enable RLS on all tenant tables
alter table public.workshops enable row level security;
alter table public.profiles enable row level security;
alter table public.machines enable row level security;
alter table public.service_records enable row level security;
alter table public.breakdown_reports enable row level security;
alter table public.notifications enable row level security;

-- Workshops
create policy "workshops_select_own" on public.workshops
  for select using (id = public.current_workshop_id());

create policy "workshops_update_owner" on public.workshops
  for update using (id = public.current_workshop_id() and public.current_user_role() = 'owner')
  with check (id = public.current_workshop_id() and public.current_user_role() = 'owner');

-- Profiles
create policy "profiles_select_same_workshop" on public.profiles
  for select using (workshop_id = public.current_workshop_id());

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid() and workshop_id = public.current_workshop_id());

-- Machines
create policy "machines_select_workshop" on public.machines
  for select using (workshop_id = public.current_workshop_id());

create policy "machines_insert_workshop" on public.machines
  for insert with check (workshop_id = public.current_workshop_id());

create policy "machines_update_workshop" on public.machines
  for update using (workshop_id = public.current_workshop_id())
  with check (workshop_id = public.current_workshop_id());

create policy "machines_delete_owner" on public.machines
  for delete using (workshop_id = public.current_workshop_id() and public.current_user_role() = 'owner');

-- Service Records
create policy "services_select_workshop" on public.service_records
  for select using (workshop_id = public.current_workshop_id());

create policy "services_insert_workshop" on public.service_records
  for insert with check (workshop_id = public.current_workshop_id());

create policy "services_update_workshop" on public.service_records
  for update using (workshop_id = public.current_workshop_id())
  with check (workshop_id = public.current_workshop_id());

create policy "services_delete_owner" on public.service_records
  for delete using (workshop_id = public.current_workshop_id() and public.current_user_role() = 'owner');

-- Breakdown Reports
create policy "breakdowns_select_workshop" on public.breakdown_reports
  for select using (workshop_id = public.current_workshop_id());

create policy "breakdowns_insert_workshop" on public.breakdown_reports
  for insert with check (workshop_id = public.current_workshop_id());

create policy "breakdowns_update_workshop" on public.breakdown_reports
  for update using (workshop_id = public.current_workshop_id())
  with check (workshop_id = public.current_workshop_id());

create policy "breakdowns_delete_owner" on public.breakdown_reports
  for delete using (workshop_id = public.current_workshop_id() and public.current_user_role() = 'owner');

-- Notifications
create policy "notifications_select_workshop" on public.notifications
  for select using (workshop_id = public.current_workshop_id());

create policy "notifications_insert_workshop" on public.notifications
  for insert with check (workshop_id = public.current_workshop_id());

create policy "notifications_update_workshop" on public.notifications
  for update using (workshop_id = public.current_workshop_id())
  with check (workshop_id = public.current_workshop_id());
