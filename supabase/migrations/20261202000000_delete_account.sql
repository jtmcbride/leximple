-- Lets a signed-in user delete their own account (App Store Guideline 5.1.1(v)).
-- Deleting the auth.users row cascades to sync_items and to the user's sessions and identities.
-- security definer so it can reach auth.users; it only ever touches the caller's own row.

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
