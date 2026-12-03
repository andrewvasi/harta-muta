-- Hartopia account system v8 (additive, non-destructive)
-- Run only after reviewing in Supabase SQL Editor. Does not touch auth.users IDs,
-- passwords, existing profiles, XP, badges, records, streaks or extras.

begin;

alter table public.profiles
  add column if not exists account_type text not null default 'elev';

-- "profesor" is a user-selected product role, NOT an administrative privilege.
update public.profiles p
set account_type = case
  when u.raw_user_meta_data->>'role' = 'profesor' then 'profesor'
  else 'elev'
end
from auth.users u
where u.id = p.id
  and p.account_type = 'elev';

alter table public.profiles
  drop constraint if exists profiles_account_type_check;
alter table public.profiles
  add constraint profiles_account_type_check
  check (account_type in ('elev', 'profesor'));


-- Activity log is informational only. It must never be used to authorize access.
create table if not exists public.account_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (event_type in
    ('signed_in','signed_out','password_changed','email_change_requested','profile_updated')),
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists account_activity_user_created_idx
  on public.account_activity(user_id, created_at desc);

-- Private settings are deliberately kept outside public profiles, because public
-- profile rows are readable by other visitors under the existing RLS policy.
create table if not exists public.account_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) <= 10000),
  updated_at timestamptz not null default now()
);
alter table public.account_settings enable row level security;
drop policy if exists account_settings_owner_all on public.account_settings;
create policy account_settings_owner_all on public.account_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.account_settings from anon, authenticated;
grant select, insert, update on public.account_settings to authenticated;

alter table public.account_activity enable row level security;
drop policy if exists "account_activity_read_own" on public.account_activity;
create policy "account_activity_read_own" on public.account_activity
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "account_activity_insert_own" on public.account_activity;
create policy "account_activity_insert_own" on public.account_activity
  for insert to authenticated with check (auth.uid() = user_id);
revoke all on public.account_activity from anon, authenticated;
grant select, insert on public.account_activity to authenticated;
grant usage, select on sequence public.account_activity_id_seq to authenticated;

-- Account type is a non-privileged product preference. Never grant is_admin updates.
grant update (account_type) on public.profiles to authenticated;

-- A safe RPC for account activity; callers cannot select another user ID.
create or replace function public.log_account_activity(p_event text, p_details jsonb default '{}'::jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'neautentificat'; end if;
  if p_event not in ('signed_in','signed_out','password_changed','email_change_requested','profile_updated') then
    raise exception 'eveniment invalid';
  end if;
  insert into public.account_activity(user_id, event_type, details)
  values (auth.uid(), p_event, coalesce(p_details, '{}'::jsonb));
end;
$$;
revoke all on function public.log_account_activity(text,jsonb) from public, anon;
grant execute on function public.log_account_activity(text,jsonb) to authenticated;

-- Keep the role mirror synchronized for legacy accounts. This role is not admin.
create or replace function public.sync_profile_account_type()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set account_type = case
    when new.raw_user_meta_data->>'role' = 'profesor' then 'profesor'
    else 'elev'
  end
  where id = new.id;
  return new;
end;
$$;
drop trigger if exists sync_profile_account_type_trg on auth.users;
create trigger sync_profile_account_type_trg
after update of raw_user_meta_data on auth.users
for each row execute function public.sync_profile_account_type();

commit;
