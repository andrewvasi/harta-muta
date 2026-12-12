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
