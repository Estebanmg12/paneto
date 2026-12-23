-- =====================================================================
--  Pedidos por QR + delivery para restaurantes · esquema para Supabase
--  Propuesta para un proyecto nuevo; revisar antes de desplegar en Supabase.
--  Este archivo no se ejecutó durante el desarrollo local.
-- =====================================================================

-- ---------- 1. Tipos y tablas ----------------------------------------

create type order_status  as enum ('awaiting_payment', 'new', 'preparing', 'ready', 'on_the_way', 'delivered', 'cancelled');
create type order_channel as enum ('dine_in', 'delivery');

create table restaurants (
  id                     uuid primary key default gen_random_uuid(),
  name                   text not null,
  slug                   text not null unique,
  description            text,
  logo_url               text,
  cover_url              text,
  seo_title              text,
  seo_description        text,
  currency               text not null default 'USD',
  timezone               text not null default 'America/Argentina/Buenos_Aires',
  delivery_enabled       boolean not null default false,
  delivery_fee           numeric(10,2) not null default 0 check (delivery_fee >= 0),
  delivery_min           numeric(10,2) not null default 0 check (delivery_min >= 0),
  delivery_extra_minutes int not null default 20 check (delivery_extra_minutes >= 0),
  created_at             timestamptz not null default now()
);

-- Personal. Roles: owner (dueño), chef (jefe de cocina), cook (ayudante de cocina),
-- waiter (camarero), driver (repartidor). Un usuario de Supabase Auth puede tener un rol por local.
create table staff (
  user_id       uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  role          text not null check (role in ('owner', 'chef', 'cook', 'waiter', 'driver')),
  display_name  text not null default '',
  primary key (user_id, restaurant_id)
);

-- Cada mesa tiene un token secreto que va dentro de su QR.
create table dining_tables (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  number        int  not null,
  token         text not null unique default replace(gen_random_uuid()::text, '-', ''),
  unique (restaurant_id, number)
);

create table menu_items (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  category      text not null,
  name          text not null,
  description   text,
  image_url     text,
  price         numeric(10,2) not null check (price >= 0),
  prep_minutes  int  not null check (prep_minutes > 0),            -- minutos por tanda
  batch_size    int  not null default 4 check (batch_size > 0),    -- unidades que se preparan a la vez
  available     boolean not null default true,                     -- false = agotado a mano
  ingredients   text,
  allergens     text,
  bowls         int check (bowls > 0),                             -- solo helados: bolas a elegir
  sort          int  not null default 0
);

create table flavors (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  name          text not null,
  available     boolean not null default true,
  unique (restaurant_id, name)
);

-- Stock de ingredientes y recetas (qué ingredientes usa cada porción).
create table stock_items (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  name          text not null,
  unit          text not null default 'kg' check (unit in ('kg', 'unidades', 'litros')),
  qty           numeric(12,3) not null default 0 check (qty >= 0),
  min_qty       numeric(12,3) not null default 0 check (min_qty >= 0),
  unique (restaurant_id, name)
);

create table recipes (
  menu_item_id  uuid not null references menu_items (id) on delete cascade,
  stock_item_id uuid not null references stock_items (id) on delete cascade,
  qty           numeric(12,3) not null check (qty > 0),            -- cantidad por porción
  primary key (menu_item_id, stock_item_id)
);

create table orders (
  id            bigint generated always as identity primary key,
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  channel       order_channel not null default 'dine_in',
  table_id      uuid references dining_tables (id) on delete cascade,
  status        order_status not null default 'new',
  eta_minutes   int  not null default 1,
  created_at    timestamptz not null default now(),
  started_at    timestamptz,                                       -- cuando pasó a "preparing"
  paid          boolean not null default false,
  check ((channel = 'dine_in' and table_id is not null) or channel = 'delivery')
);
create index on orders (restaurant_id, status);
create index on orders (restaurant_id, created_at);
create index on orders (table_id) where not paid;

create table order_items (
  id            bigint generated always as identity primary key,
  order_id      bigint not null references orders (id) on delete cascade,
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  menu_item_id  uuid references menu_items (id) on delete set null,
  name          text not null,                                     -- copia del nombre al pedir
  qty           int  not null check (qty between 1 and 50),
  unit_price    numeric(10,2) not null,                            -- precio fijado por el servidor
  flavors       text[] not null default '{}',                      -- una entrada por unidad
  eta_minutes   int  not null,
  delay_minutes int  not null default 0 check (delay_minutes >= 0),
  delivered     boolean not null default false,                    -- plato terminado / entregado
  assigned_to   uuid references auth.users (id) on delete set null,  -- cocinero asignado
  prepared_by   uuid references auth.users (id) on delete set null,  -- quién lo preparó
  stock_used    jsonb not null default '[]'                        -- [{"s": id_stock, "q": cantidad}] para devolver al cancelar
);
create index on order_items (order_id);
create index on order_items (menu_item_id) where not delivered;
create index on order_items (assigned_to) where not delivered;

-- Datos del delivery (la dirección solo la ven dueño, jefe de cocina y el repartidor asignado).
create table delivery_info (
  order_id       bigint primary key references orders (id) on delete cascade,
  restaurant_id  uuid not null references restaurants (id) on delete cascade,
  customer_name  text not null,
  phone          text not null,
  address        text not null,
  reference      text,
  pay_method     text not null check (pay_method in ('online', 'cash')),
  cash_given     numeric(10,2),
  change_due     numeric(10,2),
  fee            numeric(10,2) not null,
  total          numeric(10,2) not null,
  tracking_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  driver_id      uuid references auth.users (id) on delete set null,
  departed_at    timestamptz,
  delivered_at   timestamptz
);

create table cash_requests (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  table_id      uuid not null references dining_tables (id) on delete cascade,
  total_due     numeric(10,2) not null,
  cash_given    numeric(10,2) not null,
  change_due    numeric(10,2) not null,
  status        text not null default 'open' check (status in ('open', 'done')),
  created_at    timestamptz not null default now()
);

-- Pagos por QR o tarjeta (los crea y confirma el servidor, nunca el navegador).
-- Mesa: varios pagos con el mismo batch_id = cuenta dividida. Delivery en línea: un pago con order_id.
create table payments (
  id             uuid primary key default gen_random_uuid(),
  restaurant_id  uuid not null references restaurants (id) on delete cascade,
  table_id       uuid references dining_tables (id) on delete cascade,
  order_id       bigint references orders (id) on delete cascade,
  batch_id       uuid not null default gen_random_uuid(),
  expected_total numeric(10,2) not null,
  tip_percent    int  not null default 0,
  amount         numeric(10,2) not null,
  method         text not null check (method in ('qr', 'card', 'cash')),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  provider_ref   text,
  created_at     timestamptz not null default now(),
  check (table_id is not null or order_id is not null)
);

-- Opiniones de clientes del salón (el delivery no pide opinión).
create table dish_feedback (
  id            uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants (id) on delete cascade,
  table_id      uuid references dining_tables (id) on delete set null,
  dish          text not null,
  stars         int check (stars between 1 and 5),
  reasons       text[] not null default '{}',
  comment       text check (char_length(comment) <= 500),
  created_at    timestamptz not null default now()
);
create index on dish_feedback (restaurant_id, created_at);

-- ---------- 2. Permisos auxiliares -----------------------------------

create or replace function public.is_staff(rid uuid, roles text[] default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from staff s
    where s.user_id = auth.uid() and s.restaurant_id = rid
      and (roles is null or s.role = any (roles)))
$$;

-- Verifica el alcance de un camarero sin abrir una lectura recursiva de orders desde RLS de order_items.
create or replace function public.waiter_can_view_order(p_order bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order and o.channel = 'dine_in'
      and public.is_staff(o.restaurant_id, array['waiter']))
$$;

-- ---------- 3. Cálculos de negocio -----------------------------------

-- Cuántas porciones se pueden preparar con el stock actual (sin receta = sin límite).
create or replace function public.dish_portions(p_item uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(min(floor(s.qty / r.qty))::int, 2147483647)
  from recipes r join stock_items s on s.id = r.stock_item_id
  where r.menu_item_id = p_item
$$;

-- Cuenta pendiente de una mesa (sin propina).
create or replace function public.table_bill(p_table uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(oi.qty * oi.unit_price), 0)
  from order_items oi join orders o on o.id = oi.order_id
  where o.table_id = p_table and not o.paid and o.status <> 'cancelled'
$$;

-- Tiempo estimado (min) para pedir p_qty unidades de un plato, según la cola de cocina.
create or replace function public.dish_eta(p_item uuid, p_qty int default 1)
returns int language plpgsql stable security definer set search_path = public as $$
declare
  mi     menu_items;
  units  numeric;
  delays int;
begin
  select * into mi from menu_items where id = p_item;
  if not found then return null; end if;

  select coalesce(sum(oi.qty * case
                 when o.status = 'preparing' and o.started_at is not null
                 then greatest(0, 1 - extract(epoch from (now() - o.started_at)) / 60.0 / mi.prep_minutes)
                 else 1 end), 0),
         coalesce(sum(oi.delay_minutes), 0)
    into units, delays
  from order_items oi join orders o on o.id = oi.order_id
  where oi.menu_item_id = p_item and not oi.delivered and o.status in ('new', 'preparing');

  return greatest(1, ceil((units + p_qty) / mi.batch_size)::int * mi.prep_minutes + delays);
end $$;

-- Minutos que faltan para que la cocina termine un pedido.
create or replace function public._kitchen_minutes_left(p_order bigint)
returns int language sql stable security definer set search_path = public as $$
  select greatest(1, ceil(
    coalesce((select max(oi.eta_minutes + oi.delay_minutes)
              from order_items oi where oi.order_id = o.id and not oi.delivered), 0)
    - extract(epoch from (now() - o.created_at)) / 60.0)::int)
  from orders o where o.id = p_order
$$;

-- ---------- 4. Disparadores ------------------------------------------

create or replace function public.orders_set_started()
returns trigger language plpgsql as $$
begin
  if new.status = 'preparing' and old.status is distinct from 'preparing' then
    new.started_at := now();
  end if;
  return new;
end $$;
create trigger orders_set_started before update on orders
  for each row execute function public.orders_set_started();

-- Todos los platos terminados: el pedido queda listo; el camarero o repartidor cierra la entrega.
create or replace function public.items_close_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.delivered and not exists (
       select 1 from order_items where order_id = new.order_id and not delivered) then
    update orders set status = 'ready'::order_status
     where id = new.order_id
       and status in ('new', 'preparing');
  end if;
  return new;
end $$;
create trigger items_close_order after update of delivered on order_items
  for each row execute function public.items_close_order();

-- Si el pedido pasa a entregado, todos sus platos también.
create or replace function public.orders_deliver_items()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update order_items set delivered = true where order_id = new.id and not delivered;
  return new;
end $$;
create trigger orders_deliver_items after update of status on orders
  for each row when (new.status = 'delivered' and old.status is distinct from 'delivered')
  execute function public.orders_deliver_items();

-- ---------- 5. Crear pedidos (interno) -------------------------------

-- Agrega platos a un pedido: valida disponibilidad, descuenta stock (con bloqueo) y calcula tiempos.
-- p_items: [{ "item_id": "...", "qty": 2, "flavors": ["Chocolate + Frutilla", ...] }]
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

-- Cancela un pedido y devuelve al stock lo que no se llegó a entregar.
create or replace function public._cancel_order(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select (u ->> 's')::uuid as sid, (u ->> 'q')::numeric as q
    from order_items oi, jsonb_array_elements(oi.stock_used) u
    where oi.order_id = p_order and not oi.delivered
  loop
    update stock_items set qty = qty + r.q where id = r.sid;
  end loop;
  update orders set status = 'cancelled' where id = p_order;
end $$;

-- ---------- 6. Funciones públicas para el cliente --------------------
-- El cliente es anónimo: no tiene acceso directo a las tablas, solo a estas funciones.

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

-- Salón: menú de la mesa del QR.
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

-- Página pública del restaurante por slug. Solo devuelve información de carta y SEO pública.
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

-- Platos que este token de mesa puede calificar; ningún otro cliente ni mesa queda expuesto.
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

create or replace function public.place_order(p_token text, p_items jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare t dining_tables; oid bigint;
begin
  select * into t from dining_tables where token = p_token;
  if not found then raise exception 'Mesa no válida'; end if;

  insert into orders (restaurant_id, channel, table_id) values (t.restaurant_id, 'dine_in', t.id)
    returning id into oid;
  update orders set eta_minutes = _add_items(oid, t.restaurant_id, p_items) where id = oid;
  return oid;
end $$;

-- Pedidos activos de la mesa, con el tiempo que falta para cada uno.
create or replace function public.get_table_orders(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t dining_tables;
begin
  select * into t from dining_tables where token = p_token;
  if not found then return null; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'status', o.status, 'paid', o.paid,
      'minutes_left', _kitchen_minutes_left(o.id),
      'delayed', exists (select 1 from order_items oi
                         where oi.order_id = o.id and not oi.delivered and oi.delay_minutes > 0),
      'items', (select jsonb_agg(jsonb_build_object(
                  'name', oi.name, 'qty', oi.qty, 'unit_price', oi.unit_price,
                  'flavors', oi.flavors, 'delivered', oi.delivered) order by oi.id)
                from order_items oi where oi.order_id = o.id)
    ) order by o.id)
    from orders o
    where o.table_id = t.id and o.status <> 'cancelled' and not (o.status = 'delivered' and o.paid)
  ), '[]'::jsonb);
end $$;

-- El cliente cancela un pedido de su mesa mientras la cocina no lo empezó.
create or replace function public.cancel_table_order(p_token text, p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare t dining_tables;
begin
  select * into t from dining_tables where token = p_token;
  if not found then raise exception 'Mesa no válida'; end if;
  perform 1 from orders where id = p_order and table_id = t.id and status = 'new' and not paid;
  if not found then raise exception 'No se puede cancelar este pedido'; end if;
  perform _cancel_order(p_order);
end $$;

-- Aviso de pago en efectivo: el camarero lleva el vuelto.
create or replace function public.request_cash(p_token text, p_cash numeric, p_tip int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t dining_tables; due numeric;
begin
  select * into t from dining_tables where token = p_token;
  if not found then raise exception 'Mesa no válida'; end if;

  due := round(table_bill(t.id) * (1 + greatest(0, least(p_tip, 100)) / 100.0), 2);
  if due <= 0 then raise exception 'No hay cuenta pendiente'; end if;
  if p_cash < due then raise exception 'El monto no alcanza para la cuenta'; end if;

  delete from cash_requests where table_id = t.id and status = 'open';
  insert into cash_requests (restaurant_id, table_id, total_due, cash_given, change_due)
    values (t.restaurant_id, t.id, due, p_cash, round(p_cash - due, 2));

  return jsonb_build_object('total', due, 'change', round(p_cash - due, 2));
end $$;

-- Opiniones después de pagar. p_entries: [{ "dish": "...", "stars": 2, "reasons": ["Llegó frío"], "comment": "..." }]
-- Solo se aceptan platos que la mesa pidió y pagó en las últimas 12 horas. Todo es opcional.
create or replace function public.submit_feedback(p_token text, p_entries jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare t dining_tables; e jsonb; n int := 0; st int;
begin
  select * into t from dining_tables where token = p_token;
  if not found then raise exception 'Mesa no válida'; end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 40 then raise exception 'Datos no válidos'; end if;

  for e in select * from jsonb_array_elements(p_entries) loop
    st := nullif(e ->> 'stars', '')::int;
    if st is not null and st not between 1 and 5 then continue; end if;
    if st is null and coalesce(e ->> 'comment', '') = '' and coalesce(e -> 'reasons', '[]'::jsonb) = '[]'::jsonb then continue; end if;
    if not exists (select 1 from order_items oi join orders o on o.id = oi.order_id
                   where o.table_id = t.id and o.paid and oi.name = e ->> 'dish'
                     and o.created_at > now() - interval '12 hours') then continue; end if;
    insert into dish_feedback (restaurant_id, table_id, dish, stars, reasons, comment)
      values (t.restaurant_id, t.id, e ->> 'dish', st,
              case when st <= 2 then array(select jsonb_array_elements_text(coalesce(e -> 'reasons', '[]'::jsonb))) else '{}' end,
              left(nullif(trim(e ->> 'comment'), ''), 500));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- 7. Delivery (público, por enlace de seguimiento) ---------

-- Menú y condiciones de delivery del local (se identifica por el slug).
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

-- p_customer: { "name": "...", "phone": "...", "address": "...", "reference": "...", "pay": "cash"|"online", "cash": 20 }
-- Devuelve el enlace (token) para seguir el pedido. Con pago en línea, queda "awaiting_payment" hasta confirmarse.
create or replace function public.place_delivery_order(p_slug text, p_items jsonb, p_customer jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r      restaurants;
  oid    bigint;
  sub    numeric;
  tot    numeric;
  pay    text := p_customer ->> 'pay';
  cash   numeric := nullif(p_customer ->> 'cash', '')::numeric;
  tok    text;
  pid    uuid;
begin
  select * into r from restaurants where slug = p_slug;
  if not found or not r.delivery_enabled then raise exception 'Delivery no disponible'; end if;
  if coalesce(trim(p_customer ->> 'name'), '') = '' or coalesce(trim(p_customer ->> 'address'), '') = ''
     or length(regexp_replace(coalesce(p_customer ->> 'phone', ''), '\D', '', 'g')) < 6 then
    raise exception 'Completa nombre, teléfono y dirección';
  end if;
  if pay not in ('online', 'cash') then raise exception 'Elige cómo vas a pagar'; end if;

  insert into orders (restaurant_id, channel, status)
    values (r.id, 'delivery', case when pay = 'online' then 'awaiting_payment'::order_status else 'new'::order_status end)
    returning id into oid;
  update orders set eta_minutes = _add_items(oid, r.id, p_items) where id = oid;

  select sum(qty * unit_price) into sub from order_items where order_id = oid;
  if sub < r.delivery_min then raise exception 'El pedido mínimo para delivery es %', r.delivery_min; end if;
  tot := sub + r.delivery_fee;
  if pay = 'cash' and (cash is null or cash < tot) then raise exception 'El efectivo no cubre el total (%)', tot; end if;

  insert into delivery_info (order_id, restaurant_id, customer_name, phone, address, reference, pay_method,
                             cash_given, change_due, fee, total)
    values (oid, r.id, trim(p_customer ->> 'name'), trim(p_customer ->> 'phone'), trim(p_customer ->> 'address'),
            nullif(trim(p_customer ->> 'reference'), ''), pay,
            case when pay = 'cash' then cash end, case when pay = 'cash' then round(cash - tot, 2) end,
            r.delivery_fee, tot)
    returning tracking_token into tok;

  if pay = 'online' then
    insert into payments (restaurant_id, order_id, expected_total, amount, method)
      values (r.id, oid, tot, tot, 'card') returning id into pid;
  end if;

  return jsonb_build_object('order_id', oid, 'tracking_token', tok, 'total', tot, 'payment_id', pid);
end $$;

-- Seguimiento del pedido con el enlace único.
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

-- El cliente cancela mientras la cocina no empezó (si pagó en línea, el reembolso lo gestiona el proveedor de pagos).
create or replace function public.cancel_delivery_order(p_token text)
returns void language plpgsql security definer set search_path = public as $$
declare d delivery_info;
begin
  select * into d from delivery_info where tracking_token = p_token;
  if not found then raise exception 'Pedido no encontrado'; end if;
  perform 1 from orders where id = d.order_id and status in ('new', 'awaiting_payment');
  if not found then raise exception 'Ya no se puede cancelar este pedido'; end if;
  perform _cancel_order(d.order_id);
end $$;

-- ---------- 8. Funciones del personal (requieren iniciar sesión) -----

-- Cambia el estado de un pedido según el rol:
--   dueño / jefe: cualquier avance (no cancelar: usar cancel_order) · ayudante: solo de "new" a "preparing" si tiene platos asignados
--   camarero: de "ready" a "delivered" en el salón
create or replace function public.set_order_status(p_order bigint, p_status order_status)
returns void language plpgsql security definer set search_path = public as $$
declare o orders; allowed boolean := false;
begin
  select * into o from orders where id = p_order;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if p_status in ('cancelled', 'awaiting_payment', 'new') then raise exception 'Estado no permitido'; end if;
  if o.status in ('cancelled', 'awaiting_payment', 'delivered') then raise exception 'El pedido no está activo'; end if;

  if is_staff(o.restaurant_id, array['owner', 'chef']) then allowed := true;
  elsif is_staff(o.restaurant_id, array['cook']) then
    allowed := o.status = 'new' and p_status = 'preparing'
      and exists (select 1 from order_items where order_id = o.id and assigned_to = auth.uid());
  elsif is_staff(o.restaurant_id, array['waiter']) then
    allowed := o.channel = 'dine_in' and o.status = 'ready' and p_status = 'delivered';
  end if;
  if not allowed then raise exception 'Sin permiso'; end if;

  update orders set status = p_status where id = p_order;

  if o.channel = 'delivery' then
    if p_status = 'on_the_way' then
      update delivery_info set departed_at = now() where order_id = p_order;
    elsif p_status = 'delivered' then
      update delivery_info set delivered_at = now() where order_id = p_order;
      perform _collect_delivery_cash(p_order);
    end if;
  end if;
end $$;

create or replace function public._collect_delivery_cash(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare d delivery_info;
begin
  select * into d from delivery_info where order_id = p_order;
  if d.pay_method = 'cash' then
    update orders set paid = true where id = p_order and not paid;
    insert into payments (restaurant_id, order_id, expected_total, amount, method, status)
      values (d.restaurant_id, p_order, d.total, d.total, 'cash', 'approved');
  end if;
end $$;

-- Marca un plato como terminado. Jefe y dueño: cualquiera. Ayudante: solo los suyos.
create or replace function public.mark_item_done(p_item bigint)
returns void language plpgsql security definer set search_path = public as $$
declare oi order_items;
begin
  select * into oi from order_items where id = p_item;
  if not found then raise exception 'Plato no encontrado'; end if;
  if exists (select 1 from orders where id = oi.order_id and status in ('cancelled', 'awaiting_payment')) then
    raise exception 'El pedido no está activo';
  end if;
  if not (is_staff(oi.restaurant_id, array['owner', 'chef'])
          or (is_staff(oi.restaurant_id, array['cook']) and oi.assigned_to = auth.uid())) then
    raise exception 'Sin permiso';
  end if;
  update order_items set delivered = true, prepared_by = coalesce(assigned_to, auth.uid()) where id = p_item;
end $$;

-- "Demorado +5" (o negativo para quitar demora). Solo jefe y dueño.
create or replace function public.add_item_delay(p_item bigint, p_minutes int)
returns void language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select restaurant_id into rid from order_items where id = p_item;
  if rid is null or not is_staff(rid, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  update order_items set delay_minutes = greatest(0, delay_minutes + p_minutes) where id = p_item;
end $$;

-- El jefe asigna un plato a un cocinero (null = sin asignar).
create or replace function public.assign_item(p_item bigint, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select restaurant_id into rid from order_items where id = p_item;
  if rid is null or not is_staff(rid, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  if p_user is not null and not exists (
       select 1 from staff where user_id = p_user and restaurant_id = rid and role in ('chef', 'cook')) then
    raise exception 'Ese usuario no es parte de la cocina';
  end if;
  update order_items set assigned_to = p_user where id = p_item;
end $$;

-- Reparte los platos sin asignar entre los ayudantes, equilibrando la carga.
create or replace function public.auto_assign(p_rest uuid)
returns int language plpgsql security definer set search_path = public as $$
declare r record; cook uuid; n int := 0;
begin
  if not is_staff(p_rest, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  for r in
    select oi.id from order_items oi join orders o on o.id = oi.order_id
    where oi.restaurant_id = p_rest and oi.assigned_to is null and not oi.delivered
      and o.status in ('new', 'preparing')
    order by oi.id
  loop
    select s.user_id into cook from staff s
      where s.restaurant_id = p_rest and s.role = 'cook'
      order by (select count(*) from order_items x where x.assigned_to = s.user_id and not x.delivered), s.user_id
      limit 1;
    if cook is null then
      select user_id into cook from staff where restaurant_id = p_rest and role = 'chef' limit 1;
    end if;
    exit when cook is null;
    update order_items set assigned_to = cook where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Cancela un pedido y devuelve el stock de lo no entregado. Solo jefe y dueño.
create or replace function public.cancel_order(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if not is_staff(o.restaurant_id, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  if o.status in ('delivered', 'cancelled') then raise exception 'El pedido ya está cerrado'; end if;
  perform _cancel_order(p_order);
end $$;

-- Sumar o restar stock (+1 / -1 o cualquier cantidad). Solo jefe y dueño.
create or replace function public.adjust_stock(p_stock uuid, p_delta numeric)
returns void language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  select restaurant_id into rid from stock_items where id = p_stock;
  if rid is null or not is_staff(rid, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  update stock_items set qty = greatest(0, qty + p_delta) where id = p_stock;
end $$;

-- El camarero, el jefe o el dueño confirman que cobraron en efectivo: cierra la cuenta de la mesa.
create or replace function public.close_cash_request(p_request uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r cash_requests;
begin
  select * into r from cash_requests where id = p_request and status = 'open';
  if not found then raise exception 'Solicitud no encontrada'; end if;
  if not is_staff(r.restaurant_id, array['owner', 'chef', 'waiter']) then raise exception 'Sin permiso'; end if;

  update orders set paid = true
    where table_id = r.table_id and not paid and status <> 'cancelled' and created_at <= r.created_at;
  update cash_requests set status = 'done' where id = r.id;
  insert into payments (restaurant_id, table_id, batch_id, expected_total, amount, method, status)
    values (r.restaurant_id, r.table_id, gen_random_uuid(), r.total_due, r.total_due, 'cash', 'approved');
end $$;

-- ---------- 9. Repartidores ------------------------------------------

-- El repartidor retira un pedido listo y sale a entregar (el primero que lo toma se lo queda).
create or replace function public.driver_take(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o orders; n int;
begin
  select * into o from orders where id = p_order and channel = 'delivery';
  if not found or not is_staff(o.restaurant_id, array['driver']) then raise exception 'Sin permiso'; end if;
  update delivery_info set driver_id = auth.uid(), departed_at = now()
    where order_id = p_order and driver_id is null
      and exists (select 1 from orders where id = p_order and status = 'ready');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'El pedido ya no está disponible'; end if;
  update orders set status = 'on_the_way' where id = p_order;
end $$;

create or replace function public.driver_deliver(p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update delivery_info set delivered_at = now()
    where order_id = p_order and driver_id = auth.uid()
      and exists (select 1 from orders where id = p_order and status = 'on_the_way');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Sin permiso o el pedido no está en camino'; end if;
  update orders set status = 'delivered' where id = p_order;
  perform _collect_delivery_cash(p_order);
end $$;

-- Tablero del repartidor: pedidos para retirar (sin dirección), sus entregas (con dirección) y el resumen del día.
create or replace function public.driver_board(p_rest uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare day0 timestamptz;
begin
  if not is_staff(p_rest, array['driver', 'owner']) then raise exception 'Sin permiso'; end if;
  select date_trunc('day', now() at time zone timezone) at time zone timezone into day0 from restaurants where id = p_rest;

  return jsonb_build_object(
    'ready', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id,
               'items', (select jsonb_agg(jsonb_build_object('name', oi.name, 'qty', oi.qty)) from order_items oi where oi.order_id = o.id),
               'pay_method', d.pay_method, 'total', d.total, 'cash_given', d.cash_given, 'change_due', d.change_due) order by o.id)
      from orders o join delivery_info d on d.order_id = o.id
      where o.restaurant_id = p_rest and o.status = 'ready' and d.driver_id is null), '[]'::jsonb),
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'name', d.customer_name, 'phone', d.phone, 'address', d.address,
               'reference', d.reference,
               'items', (select jsonb_agg(jsonb_build_object('name', oi.name, 'qty', oi.qty)) from order_items oi where oi.order_id = o.id),
               'pay_method', d.pay_method, 'total', d.total, 'cash_given', d.cash_given, 'change_due', d.change_due) order by o.id)
      from orders o join delivery_info d on d.order_id = o.id
      where o.restaurant_id = p_rest and o.status = 'on_the_way' and d.driver_id = auth.uid()), '[]'::jsonb),
    'today', (select jsonb_build_object('deliveries', count(*),
                     'cash_collected', coalesce(sum(d.total) filter (where d.pay_method = 'cash'), 0))
              from delivery_info d
              where d.restaurant_id = p_rest and d.driver_id = auth.uid() and d.delivered_at >= day0));
end $$;

-- ---------- 10. Estadísticas (dueño y jefe de cocina) ----------------

-- Pedidos por día de la semana (0 = lunes) y hora, en la zona horaria del local.
create or replace function public.stats_orders(p_rest uuid, p_days int default 30)
returns table (d int, h int, n bigint) language plpgsql stable security definer set search_path = public as $$
declare tz text;
begin
  if not is_staff(p_rest, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  select timezone into tz from restaurants where id = p_rest;
  return query
    select (extract(isodow from o.created_at at time zone tz)::int - 1),
           extract(hour from o.created_at at time zone tz)::int, count(*)
    from orders o
    where o.restaurant_id = p_rest and o.status not in ('cancelled', 'awaiting_payment')
      and (coalesce(p_days, 0) <= 0 or o.created_at >= now() - make_interval(days => p_days))
    group by 1, 2;
end $$;

-- Unidades pedidas por plato, día de la semana y hora. Con esto se arman rankings, franjas y "plato por plato".
create or replace function public.stats_dishes(p_rest uuid, p_days int default 30)
returns table (dish text, d int, h int, units bigint) language plpgsql stable security definer set search_path = public as $$
declare tz text;
begin
  if not is_staff(p_rest, array['owner', 'chef']) then raise exception 'Sin permiso'; end if;
  select timezone into tz from restaurants where id = p_rest;
  return query
    select oi.name, (extract(isodow from o.created_at at time zone tz)::int - 1),
           extract(hour from o.created_at at time zone tz)::int, sum(oi.qty)::bigint
    from order_items oi join orders o on o.id = oi.order_id
    where o.restaurant_id = p_rest and o.status not in ('cancelled', 'awaiting_payment')
      and (coalesce(p_days, 0) <= 0 or o.created_at >= now() - make_interval(days => p_days))
    group by 1, 2, 3;
end $$;

-- Totales agregados en servidor; no obliga al navegador a descargar el historial.
-- Los importes excluyen propinas porque el esquema no las vincula a cada pedido.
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

-- ---------- 11. Pagos en línea (solo el servidor) --------------------

-- La llama la Edge Function del webhook cuando el proveedor confirma un pago.
create or replace function public.settle_payment(p_payment uuid, p_ref text)
returns void language plpgsql security definer set search_path = public as $$
declare p payments; total_paid numeric;
begin
  update payments set status = 'approved', provider_ref = p_ref
    where id = p_payment and status = 'pending' returning * into p;
  if not found then return; end if;

  if p.order_id is not null then                      -- delivery pagado en línea
    update orders set paid = true,
           status = case when status = 'awaiting_payment' then 'new'::order_status else status end
     where id = p.order_id;
    return;
  end if;

  select coalesce(sum(amount), 0) into total_paid
    from payments where batch_id = p.batch_id and status = 'approved';
  if total_paid >= p.expected_total - 0.005 then      -- mesa: cuenta completa (puede ser dividida)
    update orders set paid = true
      where table_id = p.table_id and not paid and status <> 'cancelled'
        and created_at <= (select min(created_at) from payments where batch_id = p.batch_id);
  end if;
end $$;

-- ---------- 12. Permisos de ejecución --------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.is_staff(uuid, text[]) to anon, authenticated;
grant execute on function public.waiter_can_view_order(bigint) to authenticated;

-- Clientes (anónimos): solo con el token de la mesa o el enlace de seguimiento.
grant execute on function
  public.get_menu(text), public.place_order(text, jsonb), public.get_table_orders(text),
  public.get_public_menu(text), public.get_feedback_targets(text),
  public.cancel_table_order(text, bigint), public.request_cash(text, numeric, int),
  public.submit_feedback(text, jsonb),
  public.get_delivery_menu(text), public.place_delivery_order(text, jsonb, jsonb),
  public.get_delivery_order(text), public.cancel_delivery_order(text)
  to anon, authenticated;

-- Personal con sesión (cada función valida el rol).
grant execute on function
  public.set_order_status(bigint, order_status), public.mark_item_done(bigint),
  public.add_item_delay(bigint, int), public.assign_item(bigint, uuid), public.auto_assign(uuid),
  public.cancel_order(bigint), public.adjust_stock(uuid, numeric), public.close_cash_request(uuid),
  public.driver_take(bigint), public.driver_deliver(bigint), public.driver_board(uuid),
  public.stats_orders(uuid, int), public.stats_dishes(uuid, int), public.stats_sales(uuid, int)
  to authenticated;

-- La selección de sabores siempre se verifica en el backend dentro de _add_items.

-- Solo el servidor (clave service_role).
grant execute on function public.settle_payment(uuid, text), public.table_bill(uuid) to service_role;

-- ---------- 13. Seguridad por filas (RLS) ----------------------------
-- Regla general: el cliente anónimo no lee ni escribe tablas. El personal solo ve su local y,
-- salvo en configuración y stock, no escribe directo: usa las funciones de arriba, que validan el rol.

alter table restaurants   enable row level security;
alter table staff         enable row level security;
alter table orders        enable row level security;
alter table order_items   enable row level security;
alter table delivery_info enable row level security;
alter table cash_requests enable row level security;
alter table payments      enable row level security;
alter table dish_feedback enable row level security;
alter table stock_items   enable row level security;
alter table recipes       enable row level security;

create policy "personal ve su local" on restaurants for select using (is_staff(id));
create policy "dueño edita su local" on restaurants for update
  using (is_staff(id, array['owner'])) with check (is_staff(id, array['owner']));

create policy "personal ve el equipo" on staff for select using (is_staff(restaurant_id));
create policy "dueño gestiona el equipo" on staff for all
  using (is_staff(restaurant_id, array['owner'])) with check (is_staff(restaurant_id, array['owner']));

-- Evita que una operación directa por API quite al último dueño del restaurante.
-- El guardado UI también lo comprueba, pero la regla crítica vive en la base.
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

  -- Serializa cambios de propietarios del mismo local para evitar que dos
  -- operaciones simultáneas eliminen a todos los dueños.
  perform 1 from restaurants where id = rid for update;
  if not exists (
    select 1 from staff
    where restaurant_id = rid and role = 'owner' and user_id <> departing_user
  ) then
    raise exception 'El restaurante debe conservar al menos una cuenta de dueño activa';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke execute on function public.prevent_last_owner_removal() from public, anon, authenticated;

drop trigger if exists staff_keep_one_owner on staff;
create trigger staff_keep_one_owner
before update or delete on staff
for each row execute function public.prevent_last_owner_removal();

-- Mesas, menú y sabores: los ve el personal, los edita el dueño.
do $$
declare t text;
begin
  foreach t in array array['dining_tables', 'menu_items', 'flavors'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "personal lee" on %I for select using (is_staff(restaurant_id))', t);
    execute format('create policy "dueño escribe" on %I for all
                    using (is_staff(restaurant_id, array[''owner'']))
                    with check (is_staff(restaurant_id, array[''owner'']))', t);
  end loop;
end $$;

create policy "personal ve recetas" on recipes for select
  using (exists (select 1 from menu_items m where m.id = menu_item_id and is_staff(m.restaurant_id)));
create policy "dueño edita recetas" on recipes for all
  using (exists (select 1 from menu_items m where m.id = menu_item_id and is_staff(m.restaurant_id, array['owner'])))
  with check (exists (select 1 from menu_items m where m.id = menu_item_id and is_staff(m.restaurant_id, array['owner'])));

-- Stock: lo ve la cocina y el dueño; lo modifican solo el jefe de cocina y el dueño.
create policy "cocina ve el stock" on stock_items for select
  using (is_staff(restaurant_id, array['owner', 'chef', 'cook']));
create policy "jefe y dueño modifican el stock" on stock_items for all
  using (is_staff(restaurant_id, array['owner', 'chef']))
  with check (is_staff(restaurant_id, array['owner', 'chef']));

-- Pedidos: ayudante solo los que tienen platos suyos; repartidor solo delivery listo o propio.
create policy "ver pedidos" on orders for select using (
  status <> 'awaiting_payment' and (
    is_staff(restaurant_id, array['owner', 'chef'])
    or (channel = 'dine_in' and is_staff(restaurant_id, array['waiter']))
    or (is_staff(restaurant_id, array['cook']) and exists (
          select 1 from order_items oi
          where oi.order_id = orders.id and oi.assigned_to = auth.uid() and not oi.delivered))
    or (channel = 'delivery' and is_staff(restaurant_id, array['driver']) and (
          status = 'ready' or exists (select 1 from delivery_info d
                                      where d.order_id = orders.id and d.driver_id = auth.uid())))));

create policy "ver platos pedidos" on order_items for select using (
  is_staff(restaurant_id, array['owner', 'chef'])
  or (is_staff(restaurant_id, array['waiter']) and waiter_can_view_order(order_id))
  or (is_staff(restaurant_id, array['cook']) and assigned_to = auth.uid()));

create policy "ver datos de delivery" on delivery_info for select using (
  is_staff(restaurant_id, array['owner', 'chef']) or driver_id = auth.uid());

create policy "ver cobros en efectivo" on cash_requests for select
  using (is_staff(restaurant_id, array['owner', 'chef', 'waiter']));
create policy "ver pagos" on payments for select using (
  is_staff(restaurant_id, array['owner', 'chef'])
  or (table_id is not null and is_staff(restaurant_id, array['waiter'])));
create policy "cocina ve opiniones" on dish_feedback for select
  using (is_staff(restaurant_id, array['owner', 'chef', 'cook']));

-- ---------- 14. Tiempo real ------------------------------------------
-- Los cambios llegan al instante a quien tenga permiso de verlos (se aplica RLS).

alter publication supabase_realtime add table
  orders, order_items, cash_requests, stock_items, delivery_info, dish_feedback;

-- ---------- 15. Datos de ejemplo (opcional) --------------------------
-- 1) Crea tu usuario en Authentication > Users y copia su id.
-- 2) Reemplaza <TU_USER_ID>, quita los "-- " de este bloque y ejecútalo.
--
-- with r as (
--   insert into restaurants (name, slug, delivery_enabled, delivery_fee, delivery_min)
--   values ('Restaurante Demo', 'demo', true, 2.50, 8) returning id
-- ), s as (
--   insert into staff (user_id, restaurant_id, role, display_name)
--   select '<TU_USER_ID>'::uuid, id, 'owner', 'Dueño' from r
-- ), t as (
--   insert into dining_tables (restaurant_id, number) select id, n from r, generate_series(1, 8) n
-- ), f as (
--   insert into flavors (restaurant_id, name)
--   select id, v from r, unnest(array['Vainilla','Chocolate','Dulce de leche','Frutilla','Limón','Menta granizada']) v
-- ), st as (
--   insert into stock_items (restaurant_id, name, unit, qty, min_qty)
--   select id, n, u, q, m from r, (values
--     ('Carne vacuna', 'kg', 12, 5), ('Pan de hamburguesa', 'unidades', 40, 20),
--     ('Lechuga', 'unidades', 3, 6), ('Helado artesanal', 'kg', 9, 4)) x(n, u, q, m)
--   returning id, name
-- ), mi as (
--   insert into menu_items (restaurant_id, category, name, price, prep_minutes, batch_size, bowls, ingredients, allergens)
--   select id, c, n, p, m, k, b, i, a from r, (values
--     ('Principales', 'Hamburguesa clásica', 11.00, 15, 4, null, 'Pan, carne vacuna, lechuga', 'Gluten'),
--     ('Helados', 'Cucurucho 2 bolas', 4.50, 3, 10, 2, 'Helado artesanal, cucurucho', 'Lácteos, gluten')
--   ) x(c, n, p, m, k, b, i, a)
--   returning id, name
-- )
-- insert into recipes (menu_item_id, stock_item_id, qty)
-- select mi.id, st.id, q from (values
--   ('Hamburguesa clásica', 'Carne vacuna', 0.15), ('Hamburguesa clásica', 'Pan de hamburguesa', 1),
--   ('Hamburguesa clásica', 'Lechuga', 0.25), ('Cucurucho 2 bolas', 'Helado artesanal', 0.12)
-- ) x(d, s, q) join mi on mi.name = x.d join st on st.name = x.s;
--
-- Para sumar al equipo: crea cada usuario en Authentication > Users y agrégalo con
-- insert into staff (user_id, restaurant_id, role, display_name)
--   values ('<ID>', '<ID_DEL_LOCAL>', 'chef', 'Jefe de cocina');   -- roles: chef, cook, waiter, driver
