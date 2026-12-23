-- Borrador de ampliación: catálogo público, metadatos y reseñas por token de mesa.
-- No se ejecutó en el desarrollo local. Comparar primero con el esquema destino.

alter table public.restaurants
  add column if not exists description text,
  add column if not exists logo_url text,
  add column if not exists cover_url text,
  add column if not exists seo_title text,
  add column if not exists seo_description text;

alter table public.menu_items
  add column if not exists description text,
  add column if not exists image_url text;

create or replace function public._add_items(p_order bigint, p_rest uuid, p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  it     jsonb;
  mi     menu_items;
  q      int;
  e      int;
  maxeta int := 1;
  fl     text[];
  used   jsonb;
  r      record;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'Pedido no válido';
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    q := (it ->> 'qty')::int;
    if q is null or q < 1 or q > 50 then raise exception 'Cantidad no válida'; end if;

    select * into mi from menu_items
      where id = (it ->> 'item_id')::uuid and restaurant_id = p_rest and available;
    if not found then raise exception 'Plato no disponible'; end if;

    fl := array(select jsonb_array_elements_text(coalesce(it -> 'flavors', '[]'::jsonb)));
    if mi.bowls is null and cardinality(fl) > 0 then
      raise exception 'Este plato no acepta sabores';
    end if;
    if mi.bowls is not null and cardinality(fl) <> q then
      raise exception 'Faltan sabores para %', mi.name;
    end if;
    if mi.bowls is not null and exists (
      select 1
      from unnest(fl) as chosen(value)
      where cardinality(string_to_array(chosen.value, ' + ')) <> mi.bowls
         or exists (
              select 1
              from unnest(string_to_array(chosen.value, ' + ')) as picked(name)
              where not exists (
                select 1 from flavors f
                where f.restaurant_id = p_rest and f.name = trim(picked.name) and f.available
              )
            )
    ) then
      raise exception 'Los sabores elegidos no están disponibles para %', mi.name;
    end if;

    used := '[]'::jsonb;
    for r in
      select s.id, s.qty as have, rc.qty * q as need
      from recipes rc join stock_items s on s.id = rc.stock_item_id
      where rc.menu_item_id = mi.id
      for update of s
    loop
      if r.have < r.need then raise exception 'Sin stock suficiente para %', mi.name; end if;
      update stock_items set qty = qty - r.need where id = r.id;
      used := used || jsonb_build_array(jsonb_build_object('s', r.id, 'q', r.need));
    end loop;

    e := dish_eta(mi.id, q);
    maxeta := greatest(maxeta, e);
    insert into order_items (order_id, restaurant_id, menu_item_id, name, qty, unit_price, flavors, eta_minutes, stock_used)
      values (p_order, p_rest, mi.id, mi.name, q, mi.price, fl, e, used);
  end loop;

  return maxeta;
end $$;

-- Todos los platos terminados dejan el pedido listo; la entrega se cierra por rol.
create or replace function public.items_close_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.delivered and not exists (
       select 1 from order_items where order_id = new.order_id and not delivered) then
    update orders set status = 'ready'::order_status
     where id = new.order_id and status in ('new', 'preparing');
  end if;
  return new;
end $$;

create or replace function public._menu_json(p_rest uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'category', m.category, 'name', m.name, 'price', m.price,
               'description', m.description, 'image_url', m.image_url,
               'prep_minutes', m.prep_minutes, 'eta', dish_eta(m.id, 1),
               'ingredients', m.ingredients, 'allergens', m.allergens, 'bowls', m.bowls,
               'available', (m.available and dish_portions(m.id) > 0),
               'portions', case when dish_portions(m.id) <= 5 then dish_portions(m.id) end)
             order by m.sort, m.name)
      from menu_items m where m.restaurant_id = p_rest), '[]'::jsonb),
    'flavors', coalesce((
      select jsonb_agg(f.name order by f.name)
      from flavors f where f.restaurant_id = p_rest and f.available), '[]'::jsonb))
$$;

create or replace function public.get_menu(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t dining_tables; r restaurants;
begin
  select * into t from dining_tables where token = p_token;
  if not found then return null; end if;
  select * into r from restaurants where id = t.restaurant_id;
  return jsonb_build_object('restaurant', jsonb_build_object(
                              'name', r.name, 'slug', r.slug, 'currency', r.currency,
                              'description', r.description, 'logo_url', r.logo_url, 'cover_url', r.cover_url,
                              'seo_title', r.seo_title, 'seo_description', r.seo_description),
                            'table', t.number) || _menu_json(r.id);
end $$;

create or replace function public.get_public_menu(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r restaurants;
begin
  select * into r from restaurants where slug = p_slug;
  if not found then return null; end if;
  return jsonb_build_object('restaurant', jsonb_build_object(
                             'name', r.name, 'slug', r.slug, 'currency', r.currency,
                             'description', r.description, 'logo_url', r.logo_url, 'cover_url', r.cover_url,
                             'seo_title', r.seo_title, 'seo_description', r.seo_description))
         || _menu_json(r.id);
end $$;

create or replace function public.get_delivery_menu(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r restaurants;
begin
  select * into r from restaurants where slug = p_slug;
  if not found then return null; end if;
  return jsonb_build_object('restaurant', jsonb_build_object(
                            'name', r.name, 'slug', r.slug, 'currency', r.currency,
                            'description', r.description, 'logo_url', r.logo_url, 'cover_url', r.cover_url,
                            'seo_title', r.seo_title, 'seo_description', r.seo_description),
           'delivery', jsonb_build_object('enabled', r.delivery_enabled, 'fee', r.delivery_fee,
                                          'min', r.delivery_min, 'extra_minutes', r.delivery_extra_minutes))
         || _menu_json(r.id);
end $$;

create or replace function public.get_feedback_targets(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t dining_tables;
begin
  select * into t from dining_tables where token = p_token;
  if not found then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('dish', dishes.name) order by dishes.name)
    from (
      select distinct oi.name
      from order_items oi join orders o on o.id = oi.order_id
      where o.table_id = t.id and o.paid and o.created_at > now() - interval '12 hours'
    ) dishes
  ), '[]'::jsonb);
end $$;

create or replace function public.get_delivery_order(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d delivery_info; o orders; r restaurants; mins int;
begin
  select * into d from delivery_info where tracking_token = p_token;
  if not found then return null; end if;
  select * into o from orders where id = d.order_id;
  select * into r from restaurants where id = o.restaurant_id;

  mins := case
    when o.status in ('delivered', 'cancelled') then 0
    when o.status = 'on_the_way' then greatest(1, ceil(r.delivery_extra_minutes - extract(epoch from (now() - d.departed_at)) / 60.0)::int)
    else _kitchen_minutes_left(o.id) + r.delivery_extra_minutes end;

  return jsonb_build_object(
    'id', o.id, 'status', o.status, 'paid', o.paid, 'minutes_left', mins, 'currency', r.currency,
    'address', d.address, 'total', d.total, 'fee', d.fee, 'pay_method', d.pay_method,
    'change_due', d.change_due,
    'driver', (select s.display_name from staff s where s.user_id = d.driver_id and s.restaurant_id = o.restaurant_id),
    'items', (select jsonb_agg(jsonb_build_object('name', oi.name, 'qty', oi.qty, 'flavors', oi.flavors,
                                                   'delivered', oi.delivered) order by oi.id)
              from order_items oi where oi.order_id = o.id));
end $$;

create or replace function public.stats_sales(p_rest uuid, p_days int default 30)
returns table (orders_count bigint, paid_orders bigint, revenue numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff(p_rest, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  return query
    select count(*) filter (where o.status not in ('cancelled', 'awaiting_payment')),
           count(*) filter (where o.paid and o.status <> 'cancelled'),
           coalesce(sum(case when o.paid and o.status <> 'cancelled'
                             then coalesce(items.subtotal, 0) + coalesce(d.fee, 0)
                             else 0 end), 0)
    from orders o
    left join lateral (
      select sum(oi.qty * oi.unit_price) as subtotal
      from order_items oi where oi.order_id = o.id
    ) items on true
    left join delivery_info d on d.order_id = o.id
    where o.restaurant_id = p_rest
      and (coalesce(p_days, 0) <= 0 or o.created_at >= now() - make_interval(days => p_days));
end $$;

revoke execute on function public.get_public_menu(text), public.get_feedback_targets(text)
  from public, anon, authenticated;

grant execute on function public.get_public_menu(text), public.get_feedback_targets(text)
  to anon, authenticated;

revoke execute on function public.stats_sales(uuid, int) from public, anon, authenticated;
grant execute on function public.stats_sales(uuid, int) to authenticated;
