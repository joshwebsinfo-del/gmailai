create table if not exists public.gmail_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  gmail_address text,
  connection_status text not null default 'disconnected',
  connected_at timestamptz
);

alter table public.gmail_connections enable row level security;

drop policy if exists "Users can view own Gmail connection" on public.gmail_connections;
create policy "Users can view own Gmail connection"
  on public.gmail_connections for select
  using (auth.uid() = user_id);

create unique index if not exists gmail_connections_one_account_per_user
  on public.gmail_connections(user_id);

create table if not exists public.gmail_oauth_states (
  state_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.gmail_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_tokens text not null,
  updated_at timestamptz not null default now()
);

alter table public.gmail_oauth_states enable row level security;
alter table public.gmail_credentials enable row level security;

revoke all on table public.gmail_oauth_states from anon, authenticated;
revoke all on table public.gmail_credentials from anon, authenticated;
grant all on table public.gmail_oauth_states to service_role;
grant all on table public.gmail_credentials to service_role;

drop policy if exists "Users can manage own Gmail connection" on public.gmail_connections;

create or replace function public.store_gmail_oauth_connection(
  p_user_id uuid,
  p_gmail_address text,
  p_encrypted_tokens text
)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  insert into public.gmail_connections(user_id, gmail_address, connection_status, connected_at)
  values (p_user_id, p_gmail_address, 'connected', pg_catalog.now())
  on conflict (user_id) do update
    set gmail_address = excluded.gmail_address,
        connection_status = 'connected',
        connected_at = excluded.connected_at;

  insert into public.gmail_credentials(user_id, encrypted_tokens, updated_at)
  values (p_user_id, p_encrypted_tokens, pg_catalog.now())
  on conflict (user_id) do update
    set encrypted_tokens = excluded.encrypted_tokens,
        updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.store_gmail_oauth_connection(uuid, text, text) from public, anon, authenticated;
grant execute on function public.store_gmail_oauth_connection(uuid, text, text) to service_role;
