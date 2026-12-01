-- Conturi de jucător: profil, insigne, XP, recorduri și serii.
-- Rulează o singură dată în Supabase: SQL Editor -> New query -> lipești tot -> Run.
-- Poți rula scriptul și a doua oară, nu strică nimic.

-- 1. Tabelul de profiluri (un rând pentru fiecare cont din Authentication).
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  public boolean not null default true,
  xp integer not null default 0 check (xp between 0 and 1000000),
  badges jsonb not null default '[]'::jsonb,
  bests jsonb not null default '{}'::jsonb,
  streak jsonb not null default '{}'::jsonb,
  extras jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_len check (char_length(username) between 2 and 20)
);
create unique index if not exists profiles_username_ci on public.profiles (lower(username));

-- 2. Cine vede și cine modifică ce.
alter table public.profiles enable row level security;
drop policy if exists "profil: citire" on public.profiles;
create policy "profil: citire" on public.profiles for select
  using (public or auth.uid() = id);
drop policy if exists "profil: modificare proprie" on public.profiles;
create policy "profil: modificare proprie" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

-- Rândul se creează doar automat (pasul 3). Numele nu se poate schimba din aplicație.
revoke insert, delete on public.profiles from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (public, xp, badges, bests, streak, extras, updated_at) on public.profiles to authenticated;

-- 3. La crearea unui cont se creează automat profilul, cu numele ales (verificat).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text;
  cand text;
  plain text;
  letters text;
  tries int := 0;
begin
  base := btrim(regexp_replace(coalesce(new.raw_user_meta_data->>'username', ''), '\s+', ' ', 'g'));
  plain := translate(lower(base), 'ăâîșşțţ', 'aaisstt');
  letters := regexp_replace(translate(plain, '0134@$5', 'oieaass'), '[^a-z]', '', 'g');
  if char_length(base) < 2 or char_length(base) > 20
     or plain ~ '(http|www|\.ro|\.com|@)'
     or letters ~ '(pizda|muie|cacat|curva|fututi|sugi|hitler|nazist)'
     or plain ~ '(^|[^a-z])(pula|fut|cur)([^a-z]|$)' then
    base := 'Explorator';
  end if;
  cand := base;
  while exists (select 1 from public.profiles where lower(username) = lower(cand)) and tries < 30 loop
    tries := tries + 1;
    cand := left(base, 15) || (1000 + floor(random() * 9000))::int;
  end loop;
  insert into public.profiles (id, username) values (new.id, cand);
  return new;
end
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Verificări simple la fiecare salvare de progres.
create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if jsonb_typeof(new.badges) <> 'array' or jsonb_array_length(new.badges) > 200
     or jsonb_typeof(new.bests) <> 'object' or jsonb_typeof(new.streak) <> 'object'
     or jsonb_typeof(new.extras) <> 'object'
     or pg_column_size(new.bests) > 20000 or pg_column_size(new.extras) > 20000 then
    raise exception 'date invalide';
  end if;
  new.updated_at := now();
  return new;
end
$$;
drop trigger if exists profiles_guard_trg on public.profiles;
create trigger profiles_guard_trg before update on public.profiles
  for each row execute function public.profiles_guard();

-- 5. Verificare dacă un nume e liber (folosită la crearea contului).
create or replace function public.username_free(u text) returns boolean
language sql security definer stable set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(btrim(u)));
$$;
grant execute on function public.username_free(text) to anon, authenticated;
