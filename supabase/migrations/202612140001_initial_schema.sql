create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists public.gmail_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_address text,
  connection_status text not null default 'disconnected',
  connected_at timestamptz
);

create table if not exists public.email_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_message_id text,
  subject text,
  sender text,
  received_at timestamptz,
  category text,
  priority text,
  priority_score integer check (priority_score between 0 and 100),
  summary text,
  threat_indicators jsonb not null default '[]'::jsonb,
  recommended_actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_analysis_id uuid references public.email_analyses(id) on delete cascade,
  title text not null,
  due_date timestamptz,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email_analysis_id uuid references public.email_analyses(id) on delete cascade,
  organisation text,
  opportunity_title text not null,
  opportunity_type text,
  deadline timestamptz,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued',
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null
);

alter table public.profiles enable row level security;
alter table public.gmail_connections enable row level security;
alter table public.email_analyses enable row level security;
alter table public.deadlines enable row level security;
alter table public.opportunities enable row level security;
alter table public.analysis_jobs enable row level security;

create policy "Users can view own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users can view own Gmail connection" on public.gmail_connections for select using (auth.uid() = user_id);
create policy "Users can manage own Gmail connection" on public.gmail_connections for all using (auth.uid() = user_id);
create policy "Users can view own analyses" on public.email_analyses for select using (auth.uid() = user_id);
create policy "Users can view own deadlines" on public.deadlines for select using (auth.uid() = user_id);
create policy "Users can view own opportunities" on public.opportunities for select using (auth.uid() = user_id);
create policy "Users can view own jobs" on public.analysis_jobs for select using (auth.uid() = user_id);

insert into public.app_settings(key, value) values
  ('usage_limits', '{"monthly_analyses":50,"daily_analyses":10,"max_gmail_accounts":1}'::jsonb)
on conflict (key) do nothing;
