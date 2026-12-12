-- Test pentru supabase-complet.sql, pe un PostgreSQL local (nu pe producție).
-- Rulare: bash teste/baza-de-date.sh   → afișează „TOATE TESTELE BAZEI DE DATE AU TRECUT” sau oprește la prima eroare.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = warning;

-- ---------- imitație minimă a mediului Supabase ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb not null default '{}'::jsonb);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- drepturile implicite pe care Supabase le dă pe schema public (RLS și migrările le restrâng apoi)
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- ---------- schema reală, rulată de două ori (trebuie să fie repetabilă) ----------
\ir ../supabase-complet.sql
\ir ../supabase-complet.sql

-- ---------- 1. profiluri noi ----------
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"username":"Elevul Ana","role":"elev"}'),
  ('00000000-0000-0000-0000-000000000002', '{"username":"Prof Mihai","role":"profesor"}'),
  ('00000000-0000-0000-0000-000000000003', '{"username":"Fara Rol"}');
do $$ begin
  assert (select public = false and account_type = 'elev' from public.profiles where username = 'Elevul Ana'), 'elevul nou trebuie să aibă profil privat';
  assert (select public = true and account_type = 'profesor' from public.profiles where username = 'Prof Mihai'), 'profesorul nou: profil public, account_type profesor';
  assert (select public = false and account_type = 'elev' from public.profiles where username = 'Fara Rol'), 'fără rol = elev, privat';
end $$;
update public.profiles set public = true where username = 'Elevul Ana';   -- elevul își face singur profilul public

-- ---------- 2. vizitatorii nu pot citi tipul contului ----------
set role anon;
do $$ begin
  assert (select count(*) from public.profiles where username in ('Elevul Ana', 'Prof Mihai')) = 2, 'anon vede numele profilurilor publice';
  begin
    perform account_type from public.profiles limit 1;
    assert false, 'anon NU trebuie să poată citi account_type';
  exception when insufficient_privilege then null;
  end;
  begin
    perform updated_at from public.profiles limit 1;
    assert false, 'anon NU trebuie să poată citi updated_at';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from private.setari;
    assert false, 'anon NU trebuie să poată citi sarea secretă';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------- 3. utilizatorul autentificat își citește profilul (coloanele din cont.js) ----------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$ begin
  assert (select count(*) from (select id,username,public,xp,badges,bests,streak,extras,created_at,is_admin from public.profiles where id = auth.uid()) t) = 1,
    'contul își poate citi coloanele folosite de cont.js';
  update public.profiles set xp = 50 where id = auth.uid();
  assert (select xp from public.profiles where id = auth.uid()) = 50, 'contul își poate salva progresul';
  begin
    update public.profiles set is_admin = true where id = auth.uid();
    assert false, 'contul NU își poate da singur drept de admin';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------- 4. trigger-ul tipului de cont ----------
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"role":"profesor"}' where id = '00000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select account_type from public.profiles where id = '00000000-0000-0000-0000-000000000001') = 'profesor', 'trigger-ul copiază rolul în profil';
end $$;

-- ---------- 5. clasament: codul IP cu sare secretă și limitarea trimiterilor ----------
insert into public.scoruri (joc, nume, scor, creat_la, ip_hash) values ('steaguri', 'Vechi', 5, now() - interval '2 days', 'hash-vechi');
set role anon;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.7"}', false);
insert into public.scoruri (joc, nume, scor) values ('steaguri', 'Ana', 7);
reset role;
do $$
declare h text;
begin
  select ip_hash into h from public.scoruri where nume = 'Ana';
  assert h is not null, 'scorul nou are cod IP';
  assert h <> md5('harta-muta:203.0.113.7'), 'codul IP NU mai folosește sarea publică';
  assert h = md5((select valoare from private.setari where cheie = 'ip_salt') || '203.0.113.7'), 'codul IP folosește sarea secretă';
  assert (select ip_hash from public.scoruri where nume = 'Vechi') is null, 'codurile mai vechi de 24 de ore se șterg';
end $$;
set role anon;
insert into public.scoruri (joc, nume, scor) values ('steaguri', 'Ana', 6), ('steaguri', 'Ana', 5), ('steaguri', 'Ana', 4), ('steaguri', 'Ana', 3), ('steaguri', 'Ana', 2);
do $$ begin
  begin
    insert into public.scoruri (joc, nume, scor) values ('steaguri', 'Ana', 1);
    assert false, 'al 7-lea scor în 10 minute trebuie refuzat';
  exception when raise_exception then null;
  end;
  begin
    perform ip_hash from public.scoruri limit 1;
    assert false, 'anon NU trebuie să poată citi ip_hash';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

\echo TOATE TESTELE BAZEI DE DATE AU TRECUT
