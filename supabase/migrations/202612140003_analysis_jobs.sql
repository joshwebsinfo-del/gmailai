create table if not exists public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued',
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists analysis_jobs_user_created_at_idx
  on public.analysis_jobs(user_id, created_at desc);

alter table public.analysis_jobs enable row level security;

drop policy if exists "Users can view own jobs" on public.analysis_jobs;
create policy "Users can view own jobs"
  on public.analysis_jobs for select
  using (auth.uid() = user_id);

revoke all on table public.analysis_jobs from anon;
grant select on table public.analysis_jobs to authenticated;
grant all on table public.analysis_jobs to service_role;
