-- Initial Suraksha schema for Supabase (Auth-backed with strict RLS)
-- Review and run manually in the Supabase Dashboard SQL Editor, or via `supabase db push` after linking.

create extension if not exists pgcrypto;

-- 1. Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  phone text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (id = (select auth.uid()));

-- 2. Trusted Contacts (owned by user_id)
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone text not null,
  confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, phone)
);

create index if not exists idx_contacts_user_id on public.contacts(user_id);

alter table public.contacts enable row level security;

create policy "contacts_select_own"
  on public.contacts for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "contacts_insert_own"
  on public.contacts for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "contacts_update_own"
  on public.contacts for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "contacts_delete_own"
  on public.contacts for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- 3. Saved Places (owned by user_id)
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  lat double precision not null check (lat >= -90 and lat <= 90),
  lon double precision not null check (lon >= -180 and lon <= 180),
  radius double precision not null default 150 check (radius >= 50 and radius <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists idx_places_user_id on public.places(user_id);

alter table public.places enable row level security;

create policy "places_select_own"
  on public.places for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "places_insert_own"
  on public.places for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "places_update_own"
  on public.places for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "places_delete_own"
  on public.places for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- 4. Community Safety Reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  place text not null default '',
  note text not null default '',
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lon double precision check (lon is null or (lon >= -180 and lon <= 180)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists idx_reports_user_id on public.reports(user_id);
create index if not exists idx_reports_status on public.reports(status);

alter table public.reports enable row level security;

-- Authenticated users can read approved reports or their own pending/rejected reports
create policy "reports_select_approved_or_own"
  on public.reports for select
  to authenticated
  using (status = 'approved' or user_id = (select auth.uid()));

create policy "reports_insert_own"
  on public.reports for insert
  to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

create policy "reports_update_own_pending"
  on public.reports for update
  to authenticated
  using (user_id = (select auth.uid()) and status = 'pending')
  with check (user_id = (select auth.uid()) and status = 'pending');

create policy "reports_delete_own"
  on public.reports for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- 5. SOS Alerts (owned by user_id)
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  silent boolean not null default false,
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lon double precision check (lon is null or (lon >= -180 and lon <= 180)),
  battery integer check (battery is null or (battery >= 0 and battery <= 100)),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists idx_alerts_user_id on public.alerts(user_id);

alter table public.alerts enable row level security;

create policy "alerts_select_own"
  on public.alerts for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "alerts_insert_own"
  on public.alerts for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "alerts_update_own"
  on public.alerts for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "alerts_delete_own"
  on public.alerts for delete
  to authenticated
  using (user_id = (select auth.uid()));
