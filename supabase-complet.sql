-- Hartopia: TOATĂ baza de date într-un singur fișier (clasamente, conturi, ștergere cont, admin,
-- sistemul de conturi v8 și confidențialitatea v9).
-- Supabase → SQL Editor → New query → lipești tot → Run. Poate fi rulat de mai multe ori fără probleme.

-- ===== supabase.sql =====
-- Clasamente pentru Harta Mută
-- Rulează o singură dată în Supabase: SQL Editor -> New query -> lipești -> Run.

create table if not exists public.scoruri (
  id bigint generated always as identity primary key,
  joc text not null check (joc in ('capitale-europa', 'capitale-lume', 'judete', 'compara', 'continente')),
  nume text not null check (char_length(nume) between 2 and 20),
  scor int not null check (scor between 1 and 10),
  creat_la timestamptz not null default now()
);

create index if not exists scoruri_joc_scor_idx on public.scoruri (joc, scor desc, creat_la);

alter table public.scoruri enable row level security;

-- Oricine poate citi clasamentul.
drop policy if exists "citire publica" on public.scoruri;
create policy "citire publica" on public.scoruri
  for select using (true);

-- Oricine poate adăuga un scor valid. Nu există reguli pentru modificare sau ștergere,
-- deci nimeni din site nu poate schimba sau șterge scoruri.
drop policy if exists "adaugare publica" on public.scoruri;
create policy "adaugare publica" on public.scoruri
  for insert with check (true);


-- ===== supabase-v2.sql =====
-- Protecție pentru clasamente + provocarea zilei
-- Rulează o singură dată în Supabase: SQL Editor -> New query -> lipești tot -> Run.
-- Presupune că ai rulat deja supabase.sql (tabelul public.scoruri există).

-- 1. Acceptă și clasamentul provocării zilei (joc = 'zilnic-AAAA-LL-ZZ').
alter table public.scoruri drop constraint if exists scoruri_joc_check;
alter table public.scoruri add constraint scoruri_joc_check
  check (joc ~ '^(capitale-europa|capitale-lume|judete|compara|continente|zilnic-[0-9]{4}-[0-9]{2}-[0-9]{2})$');

-- 2. Coloană internă (hash, nu adresa reală) pentru limitarea trimiterilor.
alter table public.scoruri add column if not exists ip_hash text;

-- 3. Cititorii publici văd doar coloanele clasamentului, nu și ip_hash.
revoke select on public.scoruri from anon, authenticated;
grant select (id, joc, nume, scor, creat_la) on public.scoruri to anon, authenticated;

-- 4. Verificări la fiecare scor trimis: nume permis și limită de trimiteri.
create or replace function public.scoruri_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  headers json;
  ip text;
  plain text;
  letters text;
begin
  new.nume := btrim(regexp_replace(new.nume, '\s+', ' ', 'g'));
  if char_length(new.nume) < 2 or char_length(new.nume) > 20 then
    raise exception 'nume invalid';
  end if;

  plain := translate(lower(new.nume), 'ăâîșşțţ', 'aaisstt');
  letters := regexp_replace(translate(plain, '0134@$5', 'oieaass'), '[^a-z]', '', 'g');
  if plain ~ '(http|www|\.ro|\.com|@)'
     or letters ~ '(pizda|muie|cacat|curva|fututi|sugi|hitler|nazist)'
     or plain ~ '(^|[^a-z])(pula|fut|cur)([^a-z]|$)' then
    raise exception 'nume nepermis';
  end if;

  begin
    headers := current_setting('request.headers', true)::json;
  exception when others then
    headers := null;
  end;
  ip := coalesce(headers->>'cf-connecting-ip', split_part(coalesce(headers->>'x-forwarded-for', ''), ',', 1), '');
  new.ip_hash := md5('harta-muta:' || ip);

  if ip <> '' then
    if (select count(*) from public.scoruri
        where ip_hash = new.ip_hash and creat_la > now() - interval '10 minutes') >= 6 then
      raise exception 'limita de trimiteri';
    end if;
    if (select count(*) from public.scoruri
        where ip_hash = new.ip_hash and creat_la > now() - interval '1 day') >= 40 then
      raise exception 'limita de trimiteri';
    end if;
    if exists (select 1 from public.scoruri
        where ip_hash = new.ip_hash and joc = new.joc and nume = new.nume and scor = new.scor
          and creat_la > now() - interval '10 minutes') then
      raise exception 'limita de trimiteri';
    end if;
  end if;

  return new;
end
$$;

drop trigger if exists scoruri_guard_trg on public.scoruri;
create trigger scoruri_guard_trg
  before insert on public.scoruri
  for each row execute function public.scoruri_guard();


-- ===== supabase-v3.sql =====
-- Clasamente pentru jocurile noi: 3 vieți, Steaguri, Vecinii, Cunoaște România, hărțile.
-- Rulează o singură dată în Supabase: SQL Editor -> New query -> lipești tot -> Run.
-- Poți rula scriptul și a doua oară, nu strică nimic.
-- Presupune că ai rulat deja supabase.sql și supabase-v2.sql.

-- 1. Numele de jocuri permise.
alter table public.scoruri drop constraint if exists scoruri_joc_check;
alter table public.scoruri add constraint scoruri_joc_check
  check (joc ~ '^(capitale-europa|capitale-lume|judete|compara|continente|viata|steaguri|vecini|romania|harta-(europa|asia|africa|america-nord|america-sud|oceania|judete)|zilnic-[0-9]{4}-[0-9]{2}-[0-9]{2})$');

-- 2. Scorul: 1-10 la jocurile cu 10 întrebări, 1-300 la „3 vieți” (fără sfârșit).
alter table public.scoruri drop constraint if exists scoruri_scor_check;
alter table public.scoruri drop constraint if exists scoruri_scor_per_joc;
alter table public.scoruri add constraint scoruri_scor_per_joc
  check ((joc = 'viata' and scor between 1 and 300) or (joc <> 'viata' and scor between 1 and 10));


-- ===== supabase-v4.sql =====
-- Clasament pentru jocul nou „Munții României”.
-- Rulează o singură dată în Supabase: SQL Editor -> New query -> lipești tot -> Run.
-- Poți rula scriptul și a doua oară, nu strică nimic. Presupune că ai rulat deja supabase-v3.sql.
alter table public.scoruri drop constraint if exists scoruri_joc_check;
alter table public.scoruri add constraint scoruri_joc_check
  check (joc ~ '^(capitale-europa|capitale-lume|judete|compara|continente|viata|steaguri|vecini|romania|munti|harta-(europa|asia|africa|america-nord|america-sud|oceania|judete)|zilnic-[0-9]{4}-[0-9]{2}-[0-9]{2})$');


-- ===== supabase-v5.sql =====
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
drop policy if exists "profil: citire" on public.profiles;
create policy "profil: citire" on public.profiles for select
  using (public or auth.uid() = id);
drop policy if exists "profil: modificare proprie" on public.profiles;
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


-- ===== supabase-v6.sql =====
-- Hartopia v6: ștergerea contului de către utilizator.
-- Rulează o singură dată în Supabase → SQL Editor.
-- Șterge utilizatorul din auth.users; profilul se șterge automat (on delete cascade).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'neautentificat'; end if;
  delete from auth.users where id = auth.uid();
end
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;


-- ===== supabase-v7.sql =====
-- Hartopia v7: contul de admin (Fondator). Coloana is_admin se pune pe true doar din Supabase.
alter table public.profiles add column if not exists is_admin boolean not null default false;

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_admin() to authenticated;

-- Adminul poate șterge scoruri din clasamente (moderare). Ceilalți nu pot.
grant delete on public.scoruri to authenticated;
drop policy if exists "admin sterge scoruri" on public.scoruri;
create policy "admin sterge scoruri" on public.scoruri for delete to authenticated using (public.is_admin());


-- ===== supabase-v8-account-system.sql =====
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


-- ===== supabase-v9-confidentialitate.sql =====
-- Hartopia v9: confidențialitate (aditiv, nu șterge date).
-- Rulează după v1–v8 (adică după supabase-complet.sql vechi). Poate fi rulat de mai multe ori.
--  1. Tipul contului (elev/profesor) nu mai poate fi citit de alți vizitatori.
--  2. Profilurile noi de elev sunt private implicit; tipul contului se scrie corect la creare.
--  3. Codul derivat din IP (clasamente) folosește o sare secretă și se șterge după 24 de ore.
-- Profilurile, progresul și scorurile existente rămân neschimbate.

begin;

-- 1. Citirea profilurilor: doar coloanele publice (fără account_type și updated_at).
revoke select on public.profiles from anon, authenticated;
grant select (id, username, public, xp, badges, bests, streak, extras, created_at, is_admin)
  on public.profiles to anon, authenticated;

-- 2. Crearea profilului: elevii pornesc cu profil privat; account_type urmează alegerea de la înregistrare.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text;
  cand text;
  plain text;
  letters text;
  tries int := 0;
  rol text := case when new.raw_user_meta_data->>'role' = 'profesor' then 'profesor' else 'elev' end;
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
  insert into public.profiles (id, username, public, account_type) values (new.id, cand, rol = 'profesor', rol);
  return new;
end
$$;

-- 3. Sarea secretă stă într-o schemă pe care API-ul public nu o expune.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.setari (cheie text primary key, valoare text not null);
revoke all on private.setari from public, anon, authenticated;
insert into private.setari (cheie, valoare)
  values ('ip_salt', gen_random_uuid()::text || gen_random_uuid()::text)
  on conflict (cheie) do nothing;

create or replace function public.scoruri_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  headers json;
  ip text;
  plain text;
  letters text;
begin
  new.nume := btrim(regexp_replace(new.nume, '\s+', ' ', 'g'));
  if char_length(new.nume) < 2 or char_length(new.nume) > 20 then
    raise exception 'nume invalid';
  end if;

  plain := translate(lower(new.nume), 'ăâîșşțţ', 'aaisstt');
  letters := regexp_replace(translate(plain, '0134@$5', 'oieaass'), '[^a-z]', '', 'g');
  if plain ~ '(http|www|\.ro|\.com|@)'
     or letters ~ '(pizda|muie|cacat|curva|fututi|sugi|hitler|nazist)'
     or plain ~ '(^|[^a-z])(pula|fut|cur)([^a-z]|$)' then
    raise exception 'nume nepermis';
  end if;

  begin
    headers := current_setting('request.headers', true)::json;
  exception when others then
    headers := null;
  end;
  ip := coalesce(headers->>'cf-connecting-ip', split_part(coalesce(headers->>'x-forwarded-for', ''), ',', 1), '');
  new.ip_hash := md5((select valoare from private.setari where cheie = 'ip_salt') || ip);

  -- codul e necesar doar pentru limitarea pe ultimele 24 de ore; după aceea îl ștergem
  -- shortcut: scanează tabelul la fiecare scor trimis; la zeci de mii de rânduri, mută ștergerea într-un job pg_cron
  update public.scoruri set ip_hash = null where ip_hash is not null and creat_la < now() - interval '1 day';

  if ip <> '' then
    if (select count(*) from public.scoruri
        where ip_hash = new.ip_hash and creat_la > now() - interval '10 minutes') >= 6 then
      raise exception 'limita de trimiteri';
    end if;
    if (select count(*) from public.scoruri
        where ip_hash = new.ip_hash and creat_la > now() - interval '1 day') >= 40 then
      raise exception 'limita de trimiteri';
    end if;
    if exists (select 1 from public.scoruri
        where ip_hash = new.ip_hash and joc = new.joc and nume = new.nume and scor = new.scor
          and creat_la > now() - interval '10 minutes') then
      raise exception 'limita de trimiteri';
    end if;
  end if;

  return new;
end
$$;

-- codurile vechi (calculate fără sare secretă) se șterg imediat
update public.scoruri set ip_hash = null where ip_hash is not null;

commit;
