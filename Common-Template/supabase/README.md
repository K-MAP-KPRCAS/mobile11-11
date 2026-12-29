# Supabase Database Setup & Verification

## Applying Migrations
Run these SQL files in order inside the **Supabase SQL Editor** (or via `supabase db push`):

1. `migrations/001_initial_schema.sql`
2. `migrations/002_rls_policies.sql`

## Verification Queries
```sql
-- 1. Confirm all 6 tables exist
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'workshops', 'profiles', 'machines',
    'service_records', 'breakdown_reports', 'notifications'
  )
order by table_name;

-- 2. Confirm RLS is enabled on all 6 tables
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'workshops', 'profiles', 'machines',
    'service_records', 'breakdown_reports', 'notifications'
  );

-- 3. Confirm policies exist
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```
