-- Borrador: limita el rol waiter a pedidos, platos y pagos de salón.
-- No se ejecutó durante el desarrollo local. Comparar primero con el esquema destino.

create or replace function public.waiter_can_view_order(p_order bigint)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.orders o
    where o.id = p_order
      and o.channel = 'dine_in'
      and public.is_staff(o.restaurant_id, array['waiter'])
  )
$$;

revoke execute on function public.waiter_can_view_order(bigint)
  from public, anon, authenticated;
grant execute on function public.waiter_can_view_order(bigint) to authenticated;

drop policy if exists "ver pedidos" on public.orders;
create policy "ver pedidos" on public.orders for select using (
  status <> 'awaiting_payment' and (
    public.is_staff(restaurant_id, array['owner', 'chef'])
    or (channel = 'dine_in' and public.is_staff(restaurant_id, array['waiter']))
    or (public.is_staff(restaurant_id, array['cook']) and exists (
          select 1 from public.order_items oi
          where oi.order_id = orders.id and oi.assigned_to = auth.uid() and not oi.delivered))
    or (channel = 'delivery' and public.is_staff(restaurant_id, array['driver']) and (
          status = 'ready' or exists (
            select 1 from public.delivery_info d
            where d.order_id = orders.id and d.driver_id = auth.uid())))
  )
);

drop policy if exists "ver platos pedidos" on public.order_items;
create policy "ver platos pedidos" on public.order_items for select using (
  public.is_staff(restaurant_id, array['owner', 'chef'])
  or (public.is_staff(restaurant_id, array['waiter']) and public.waiter_can_view_order(order_id))
  or (public.is_staff(restaurant_id, array['cook']) and assigned_to = auth.uid())
);

drop policy if exists "ver pagos" on public.payments;
create policy "ver pagos" on public.payments for select using (
  public.is_staff(restaurant_id, array['owner', 'chef'])
  or (table_id is not null and public.is_staff(restaurant_id, array['waiter']))
);
