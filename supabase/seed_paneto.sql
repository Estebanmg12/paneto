-- =====================================================================
--  Seed comercial para Paneto · Carta completa, ingredientes, tiempos,
--  stock e insumos con recetas vinculadas.
--  Ejecutar una vez en Supabase > SQL Editor sobre el proyecto de Paneto.
--  Es seguro re-ejecutarlo: conserva el stock existente, omite productos ya
--  cargados y actualiza las recetas sin borrar productos ni historial.
--  Después ejecutar supabase/seed_panetto_catalog.sql para reemplazar los
--  productos de muestra por la carta pública de Panetto Pizzeria.
-- =====================================================================

do $$
declare
  rid uuid;
begin
  select id into rid from public.restaurants where slug = 'paneto' limit 1;
  if rid is null then
    raise exception 'No existe un restaurante con slug "paneto". Créalo primero.';
  end if;

  -- 1. Perfil público y configuración comercial de Paneto
  update public.restaurants
  set
    description = coalesce(nullif(description, ''), 'Panadería de masa madre, focaccias, cocina de horno y café de especialidad. Pedí desde tu mesa con QR o por delivery directo.'),
    cover_url = coalesce(nullif(cover_url, ''), '/images/hero-bakery.jpg'),
    seo_title = coalesce(nullif(seo_title, ''), 'Paneto · Panadería de masa madre, cocina y delivery'),
    seo_description = coalesce(nullif(seo_description, ''), 'Carta digital de Paneto con ingredientes, tiempos de preparación reales y stock actualizado al instante.'),
    currency = 'ARS',
    delivery_enabled = true,
    delivery_fee = 1800,
    delivery_min = 6000,
    delivery_extra_minutes = 18
  where id = rid;

  -- Desactiva el ítem de prueba si existe (sin borrar historial)
  update public.menu_items
  set available = false
  where restaurant_id = rid and lower(name) like '%(prueba)%';

  -- 2. Mesas de ejemplo (1 a 8)
  insert into public.dining_tables (restaurant_id, number)
  select rid, n
  from generate_series(1, 8) as n
  where not exists (
    select 1 from public.dining_tables existing
    where existing.restaurant_id = rid and existing.number = n
  );

  -- 3. Sabores de helado artesanal
  insert into public.flavors (restaurant_id, name, available)
  select rid, v.name, true
  from (values
    ('Dulce de leche'),
    ('Chocolate amargo'),
    ('Frutilla a la crema'),
    ('Limón con menta'),
    ('Vainilla de campo'),
    ('Pistacho'),
    ('Frambuesa al agua'),
    ('Menta granizada')
  ) as v(name)
  on conflict (restaurant_id, name) do update set available = true;

  -- 4. Stock de insumos (incluye 3 ítems bajos para mostrar alertas desde el primer día)
  insert into public.stock_items (restaurant_id, name, unit, qty, min_qty)
  select rid, s.name, s.unit, s.qty, s.min_qty
  from (values
    ('Harina orgánica',       'kg',       18.000,  6.000),
    ('Pan brioche',           'unidades', 24.000, 10.000),
    ('Pan focaccia',          'unidades', 16.000,  6.000),
    ('Pan ciabatta',          'unidades', 14.000,  6.000),
    ('Carne vacuna',          'kg',        8.500,  3.000),
    ('Pechuga de pollo',      'kg',        6.000,  2.500),
    ('Jamón crudo',           'kg',        1.200,  1.000),
    ('Burrata fresca',        'unidades',  4.000,  6.000),
    ('Mozzarella fresca',     'kg',        4.500,  2.000),
    ('Queso cheddar',         'unidades', 32.000, 15.000),
    ('Queso parmesano',       'kg',        1.800,  1.000),
    ('Palta Hass',            'unidades',  5.000,  8.000),
    ('Mix de hojas verdes',   'kg',        2.800,  1.500),
    ('Calabaza asada',        'kg',        3.200,  1.500),
    ('Quinoa cocida',         'kg',        2.400,  1.000),
    ('Tomate y salsa natural','kg',        7.000,  2.500),
    ('Papa fresca',           'kg',       11.000,  4.000),
    ('Café en grano',         'kg',        2.200,  1.000),
    ('Leche entera',          'litros',    9.000,  4.000),
    ('Limón fresco',          'kg',        3.500,  2.000),
    ('Helado artesanal',      'kg',        4.800,  2.500),
    ('Croissant horneado',    'unidades',  3.000,  6.000),
    ('Medialunas de manteca', 'unidades', 16.000,  8.000),
    ('Empanadas crudas',      'unidades', 21.000, 12.000),
    ('Huevos de campo',       'unidades', 28.000, 12.000)
  ) as s(name, unit, qty, min_qty)
  on conflict (restaurant_id, name) do nothing;

  -- 5. Carta completa (18 productos con ingredientes, alérgenos, tiempo y tandas)
  insert into public.menu_items (
    restaurant_id, category, name, description, image_url, price, prep_minutes, batch_size, available, ingredients, allergens, bowls, sort
  )
  select rid, v.category, v.name, v.description, v.image_url, v.price, v.prep_minutes, v.batch_size, v.available, v.ingredients, v.allergens, v.bowls, v.sort
  from (values
    ('Panadería y Masas', 'Pan de campo de masa madre', 'Hogaza artesanal de 750 g con fermentación lenta de 36 horas, corteza crocante y miga alveolada.', '/images/sourdough-loaf.jpg', 4800, 6, 6, true, 'Harina orgánica de trigo, agua filtrada, masa madre natural, sal marina', 'Gluten', null::integer, 10),
    ('Panadería y Masas', 'Focaccia de romero y olivas', 'Masa aireada al aceite de oliva extra virgen con romero fresco, olivas verdes y escamas de sal.', '/images/hero-bakery.jpg', 4200, 7, 6, true, 'Harina orgánica, aceite de oliva extra virgen, romero fresco, aceitunas verdes, sal en escamas', 'Gluten', null::integer, 20),
    ('Panadería y Masas', 'Empanadas al horno (x3)', 'Trío de empanadas doradas al horno: carne cortada a cuchillo, jamón y queso, o espinaca y ricota.', '/images/empanadas.jpg', 5600, 10, 8, true, 'Masa casera, carne vacuna, cebolla, huevo duro, queso cremoso, espinaca, ricota, especias', 'Gluten, Lácteos, Huevo', null::integer, 30),

    ('Sándwiches y Focaccias', 'Focaccia de jamón crudo y burrata', 'Focaccia tibia con jamón crudo estacionado, burrata cremosa, rúcula fresca y tomates confitados.', '/images/hero-bakery.jpg', 11500, 9, 4, true, 'Pan focaccia, jamón crudo, burrata fresca, rúcula, tomates confitados, aceite de oliva, pimienta negra', 'Gluten, Lácteos', null::integer, 40),
    ('Sándwiches y Focaccias', 'Sándwich de pollo grillado y palta', 'Pechuga marinada en hierbas, palta pisada con limón, tomate reliquia y alioli suave en pan ciabatta.', '/images/hero-bakery.jpg', 9800, 11, 4, true, 'Pan ciabatta, pechuga de pollo, palta Hass, tomate fresco, lechuga mantecosa, alioli de ajo asado', 'Gluten, Huevo', null::integer, 50),
    ('Sándwiches y Focaccias', 'Tostón de palta y huevo poché', 'Rebanada gruesa de masa madre tostada, palta cremosa, huevo poché de campo, sésamo y brotes.', '/images/sourdough-loaf.jpg', 8200, 8, 4, true, 'Pan de masa madre, palta Hass, huevo de campo, queso crema, semillas de sésamo, limón, pimentón ahumado', 'Gluten, Huevo, Lácteos, Sésamo', null::integer, 60),

    ('Principales al Horno', 'Hamburguesa Paneto', 'Doble medallón smash de carne vacuna, cheddar fundido, cebolla caramelizada y salsa de la casa en pan brioche.', '/images/artisan-burger.jpg', 12900, 14, 4, true, 'Pan brioche, carne vacuna, queso cheddar, cebolla caramelizada, lechuga, pepinillos, salsa Paneto', 'Gluten, Lácteos, Huevo', null::integer, 70),
    ('Principales al Horno', 'Pizza de masa madre Margherita', 'Base fermentada 48 hs horneada a la piedra con salsa de tomates italianos, mozzarella fior di latte y albahaca.', '/images/wood-pizza.jpg', 13400, 15, 3, true, 'Harina orgánica, masa madre, salsa de tomate natural, mozzarella fresca, albahaca, aceite de oliva', 'Gluten, Lácteos', null::integer, 80),
    ('Principales al Horno', 'Pizza cuatro quesos y miel picante', 'Blend de mozzarella, gorgonzola, parmesano y provolone terminado con miel infusionada y pimienta.', '/images/wood-pizza.jpg', 14900, 16, 3, true, 'Harina orgánica, masa madre, mozzarella fresca, gorgonzola, parmesano, provolone, miel de campo, chile suave', 'Gluten, Lácteos', null::integer, 90),
    ('Principales al Horno', 'Papas rústicas con alioli', 'Cuñas de papa al horno con romero y pimentón ahumado acompañadas de alioli casero.', '/images/artisan-burger.jpg', 5900, 10, 6, true, 'Papa fresca, aceite de oliva, romero fresco, pimentón ahumado, sal marina, alioli casero', 'Huevo', null::integer, 100),

    ('Ensaladas y Bowls', 'Ensalada tibia de estación', 'Mix de hojas verdes, calabaza asada, palta, quinoa, semillas tostadas y vinagreta cítrica de miel.', null, 9400, 9, 5, true, 'Mix de hojas verdes, calabaza asada, palta Hass, quinoa, semillas de zapallo, queso de cabra, vinagreta de limón', 'Lácteos', null::integer, 110),
    ('Ensaladas y Bowls', 'Bowl mediterráneo de pollo', 'Pollo especiado, quinoa tibia, tomate cherry, pepino, aceitunas, hummus y pan pita crocante.', null, 10600, 12, 4, true, 'Pechuga de pollo, quinoa, tomate cherry, pepino, aceitunas verdes, hummus de garbanzo, hierbas frescas', 'Sésamo, Gluten', null::integer, 120),
    ('Ensaladas y Bowls', 'Ensalada César de la casa', 'Lechuga romana crocante, pollo grillado, crutones de masa madre, lascas de parmesano y aderezo César.', null, 9100, 8, 5, true, 'Lechuga romana, pechuga de pollo, pan de masa madre, queso parmesano, aderezo César', 'Gluten, Lácteos, Huevo', null::integer, 130),

    ('Café, Pastelería y Dulces', 'Flat white + croissant de manteca', 'Doble shot de espresso de especialidad con leche texturizada y croissant hojaldrado horneado en el día.', '/images/coffee-pastry.jpg', 5800, 5, 6, true, 'Café en grano de especialidad, leche entera, croissant de manteca hojaldrado', 'Gluten, Lácteos', null::integer, 140),
    ('Café, Pastelería y Dulces', 'Medialunas de manteca (x2)', 'Clásicas medialunas argentinas de fermentación lenta con almíbar cítrico tibio.', '/images/coffee-pastry.jpg', 2900, 3, 10, true, 'Harina de trigo, manteca, leche entera, huevo, azúcar, ralladura de naranja', 'Gluten, Lácteos, Huevo', null::integer, 150),
    ('Café, Pastelería y Dulces', 'Limonada de menta y jengibre', 'Recién exprimida con menta de huerta, jengibre fresco y toque de miel.', '/images/lemonade.jpg', 3600, 3, 10, true, 'Limón fresco, agua filtrada, menta fresca, jengibre, miel de campo, hielo', null, null::integer, 160),
    ('Café, Pastelería y Dulces', 'Cucurucho artesanal (2 bolas)', 'Helado artesanal elaborado en pequeños lotes. Elegí 2 sabores a tu gusto.', null, 4900, 3, 10, true, 'Helado artesanal de crema o fruta natural, cucurucho crocante', 'Gluten, Lácteos', 2, 170),
    ('Café, Pastelería y Dulces', 'Vaso de helado artesanal (3 bolas)', 'Porción generosa en vaso térmico. Combiná hasta 3 sabores de nuestra vitrina del día.', null, 6200, 3, 10, true, 'Helado artesanal de crema o fruta natural', 'Lácteos', 3, 180)
  ) as v(category, name, description, image_url, price, prep_minutes, batch_size, available, ingredients, allergens, bowls, sort)
  where not exists (
    select 1 from public.menu_items existing
    where existing.restaurant_id = rid and existing.name = v.name
  );

  -- 6. Recetas (descuento automático de stock por cada porción vendida)
  insert into public.recipes (menu_item_id, stock_item_id, qty)
  select mi.id, st.id, r.qty
  from (values
    ('Pan de campo de masa madre',          'Harina orgánica',        0.450),
    ('Focaccia de romero y olivas',         'Harina orgánica',        0.300),
    ('Empanadas al horno (x3)',             'Empanadas crudas',       3.000),
    ('Focaccia de jamón crudo y burrata',   'Pan focaccia',           1.000),
    ('Focaccia de jamón crudo y burrata',   'Jamón crudo',            0.090),
    ('Focaccia de jamón crudo y burrata',   'Burrata fresca',         1.000),
    ('Focaccia de jamón crudo y burrata',   'Mix de hojas verdes',    0.040),
    ('Sándwich de pollo grillado y palta',  'Pan ciabatta',           1.000),
    ('Sándwich de pollo grillado y palta',  'Pechuga de pollo',       0.160),
    ('Sándwich de pollo grillado y palta',  'Palta Hass',             0.500),
    ('Sándwich de pollo grillado y palta',  'Tomate y salsa natural', 0.060),
    ('Tostón de palta y huevo poché',       'Harina orgánica',        0.120),
    ('Tostón de palta y huevo poché',       'Palta Hass',             0.500),
    ('Tostón de palta y huevo poché',       'Huevos de campo',        1.000),
    ('Hamburguesa Paneto',                  'Pan brioche',            1.000),
    ('Hamburguesa Paneto',                  'Carne vacuna',           0.180),
    ('Hamburguesa Paneto',                  'Queso cheddar',          2.000),
    ('Pizza de masa madre Margherita',      'Harina orgánica',        0.260),
    ('Pizza de masa madre Margherita',      'Tomate y salsa natural', 0.140),
    ('Pizza de masa madre Margherita',      'Mozzarella fresca',      0.160),
    ('Pizza cuatro quesos y miel picante',  'Harina orgánica',        0.260),
    ('Pizza cuatro quesos y miel picante',  'Mozzarella fresca',      0.120),
    ('Pizza cuatro quesos y miel picante',  'Queso parmesano',        0.045),
    ('Papas rústicas con alioli',           'Papa fresca',            0.300),
    ('Ensalada tibia de estación',          'Mix de hojas verdes',    0.090),
    ('Ensalada tibia de estación',          'Calabaza asada',         0.140),
    ('Ensalada tibia de estación',          'Quinoa cocida',          0.110),
    ('Ensalada tibia de estación',          'Palta Hass',             0.500),
    ('Bowl mediterráneo de pollo',          'Pechuga de pollo',       0.160),
    ('Bowl mediterráneo de pollo',          'Quinoa cocida',          0.140),
    ('Bowl mediterráneo de pollo',          'Tomate y salsa natural', 0.080),
    ('Ensalada César de la casa',           'Mix de hojas verdes',    0.100),
    ('Ensalada César de la casa',           'Pechuga de pollo',       0.140),
    ('Ensalada César de la casa',           'Queso parmesano',        0.030),
    ('Flat white + croissant de manteca',   'Café en grano',          0.018),
    ('Flat white + croissant de manteca',   'Leche entera',           0.180),
    ('Flat white + croissant de manteca',   'Croissant horneado',     1.000),
    ('Medialunas de manteca (x2)',          'Medialunas de manteca',  2.000),
    ('Limonada de menta y jengibre',        'Limón fresco',           0.150),
    ('Cucurucho artesanal (2 bolas)',       'Helado artesanal',       0.130),
    ('Vaso de helado artesanal (3 bolas)',  'Helado artesanal',       0.195)
  ) as r(dish, stock_name, qty)
  join public.menu_items mi on mi.restaurant_id = rid and mi.name = r.dish
  join public.stock_items st on st.restaurant_id = rid and st.name = r.stock_name
  on conflict (menu_item_id, stock_item_id) do update set qty = excluded.qty;
end $$;
