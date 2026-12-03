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
