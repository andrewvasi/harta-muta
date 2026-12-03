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
