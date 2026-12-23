-- Borrador de endurecimiento de roles. No ejecutar como parte del desarrollo local.
-- Antes de aplicarlo, comparar la política y los triggers con el esquema destino.

create or replace function public.prevent_last_owner_removal()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  rid uuid;
  departing_user uuid;
begin
  if tg_op = 'DELETE' then
    if old.role <> 'owner' then return old; end if;
    rid := old.restaurant_id;
    departing_user := old.user_id;
  elsif tg_op = 'UPDATE' then
    if old.role <> 'owner'
       or (new.role = 'owner' and new.restaurant_id = old.restaurant_id and new.user_id = old.user_id) then
      return new;
    end if;
    rid := old.restaurant_id;
    departing_user := old.user_id;
  else
    return new;
  end if;

  perform 1 from public.restaurants where id = rid for update;
  if not exists (
    select 1 from public.staff
    where restaurant_id = rid and role = 'owner' and user_id <> departing_user
  ) then
    raise exception 'El restaurante debe conservar al menos una cuenta de dueño activa';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke execute on function public.prevent_last_owner_removal() from public, anon, authenticated;

drop trigger if exists staff_keep_one_owner on public.staff;
create trigger staff_keep_one_owner
before update or delete on public.staff
for each row execute function public.prevent_last_owner_removal();
