-- Clasament pentru jocul nou „Munții României”.
-- Rulează o singură dată în Supabase: SQL Editor -> New query -> lipești tot -> Run.
-- Poți rula scriptul și a doua oară, nu strică nimic. Presupune că ai rulat deja supabase-v3.sql.
alter table public.scoruri drop constraint if exists scoruri_joc_check;
alter table public.scoruri add constraint scoruri_joc_check
  check (joc ~ '^(capitale-europa|capitale-lume|judete|compara|continente|viata|steaguri|vecini|romania|munti|harta-(europa|asia|africa|america-nord|america-sud|oceania|judete)|zilnic-[0-9]{4}-[0-9]{2}-[0-9]{2})$');
