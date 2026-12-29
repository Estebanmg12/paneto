-- SOLO PARA UNA INSTANCIA AISLADA DE DESARROLLO.
-- Copia de referencia de la carta pública de Panetto Pizzeria; no se sincroniza
-- con Fudo y sus precios, disponibilidad y promociones pueden cambiar.
-- Los tiempos son estimaciones de demo. No contiene recetas ni stock reales.
-- No ejecutar en producción ni en una base real del restaurante.

do $demo_guard$
begin
  if current_setting('app.allow_demo_seed', true) is distinct from 'true' then
    raise exception 'Este seed es solo de demo. Habilítalo explícitamente en una base aislada de desarrollo.';
  end if;
end
$demo_guard$;

do $$
declare
  rid uuid;
begin
  select id into rid from public.restaurants where slug = 'paneto' limit 1;
  if rid is null then
    raise exception 'No existe un restaurante con slug "paneto". Ejecuta seed_paneto.sql primero.';
  end if;

  update public.restaurants
  set
    name = 'Panetto Pizzeria',
    description = 'Pizza napolitana artesanal, panchos, calzone y bebidas en Córdoba 57, Resistencia, Chaco.',
    cover_url = 'https://fudo-apps-storage.s3.sa-east-1.amazonaws.com/production/323032/common/products/247',
    currency = 'ARS'
  where id = rid;

  update public.menu_items
  set available = false
  where restaurant_id = rid and name in (
    'Pan de campo de masa madre',
    'Focaccia de romero y olivas',
    'Empanadas al horno (x3)',
    'Focaccia de jamón crudo y burrata',
    'Sándwich de pollo grillado y palta',
    'Tostón de palta y huevo poché',
    'Hamburguesa Paneto',
    'Pizza de masa madre Margherita',
    'Pizza cuatro quesos y miel picante',
    'Papas rústicas con alioli',
    'Ensalada tibia de estación',
    'Bowl mediterráneo de pollo',
    'Ensalada César de la casa',
    'Flat white + croissant de manteca',
    'Medialunas de manteca (x2)',
    'Limonada de menta y jengibre',
    'Cucurucho artesanal (2 bolas)',
    'Vaso de helado artesanal (3 bolas)'
  );

  insert into public.menu_items (
    restaurant_id, category, name, description, image_url, price,
    prep_minutes, batch_size, available, ingredients, allergens, bowls, sort
  )
  select
    rid,
    v.category,
    v.name,
    null,
    case when v.photo_id is null then null else
      'https://fudo-apps-storage.s3.sa-east-1.amazonaws.com/production/323032/common/products/' || v.photo_id::text
    end,
    v.price,
    case v.category
      when 'Entradas' then 10
      when 'Panchos' then 12
      when 'Calzone' then 15
      when 'Pizzas' then 15
      when 'Pizzas individuales' then 12
      when 'Pizza in teglia' then 15
      when 'Gaseosas' then 2
      when 'Tragos' then 5
      when 'Tragos de autor' then 5
      when 'Cerveza' then 2
      when 'Jarras' then 4
      when 'Jugos' then 3
      when 'Vinos' then 2
      when 'Postres' then 5
      else 12
    end,
    4,
    true,
    null,
    null,
    null,
    (case v.category
      when 'Entradas' then 1000
      when 'Panchos' then 2000
      when 'Calzone' then 3000
      when 'Pizzas' then 4000
      when 'Pizzas individuales' then 5000
      when 'Pizza in teglia' then 6000
      when 'Gaseosas' then 7000
      when 'Tragos' then 8000
      when 'Tragos de autor' then 9000
      when 'Cerveza' then 10000
      when 'Jarras' then 11000
      when 'Jugos' then 12000
      when 'Vinos' then 13000
      when 'Postres' then 14000
      else 15000
    end) + row_number() over (partition by v.category order by v.name)
  from (values
    ('Entradas', 'TAPA GRATIS (Exclusivo VEREDA)', 0, null::integer),
    ('Entradas', 'Papas fritas', 10000, null::integer),
    ('Entradas', 'Papas fritas gratinadas', 15000, null::integer),
    ('Entradas', 'Pollo in Pastella x6u.', 12000, null::integer),
    ('Entradas', 'Empanada x1u. Panceta y Bechamel', 2000, null::integer),
    ('Entradas', 'Empanada x1u. Jamon y Queso', 2000, 195),
    ('Entradas', 'Empanada x1u Carne', 2000, null::integer),
    ('Panchos', 'Pancho Napolitano (Individual)', 18000, 131),
    ('Panchos', 'Pancho Diavolo (Individual)', 18000, 132),
    ('Panchos', 'Pancho Roquefort (Individuales)', 18000, 133),
    ('Panchos', 'Pancho Clasico (individual)', 15000, 134),
    ('Calzone', 'Calzone Caprese', 18000, null::integer),
    ('Pizzas', 'PIZZA LIBRE (Especial Martes)', 18000, null::integer),
    ('Pizzas', 'Amalfi (Pizza del Mes)', 26000, 247),
    ('Pizzas', 'Marinara', 18000, 17),
    ('Pizzas', 'Margarita', 20000, 10),
    ('Pizzas', 'Benicia', 24000, null::integer),
    ('Pizzas', 'Candy B', 25000, 112),
    ('Pizzas', 'Diavola', 25000, 18),
    ('Pizzas', 'Fugazzeta', 25000, 20),
    ('Pizzas', 'Granja', 25000, 23),
    ('Pizzas', 'Toscana', 25000, 50),
    ('Pizzas', 'Rucola', 25000, null::integer),
    ('Pizzas', 'Rojita', 25000, 21),
    ('Pizzas', 'Sorrento', 27000, 146),
    ('Pizzas', 'Napoletana', 28000, 91),
    ('Pizzas', 'Quattro Formaggi', 28000, 22),
    ('Pizzas', 'Extra de mozzarella a tu pizza', 4000, null::integer),
    ('Pizzas individuales', 'Margarita (Individual)', 15000, null::integer),
    ('Pizzas individuales', 'Amalfi (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Diavola (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Toscana (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Benicia (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Candy B (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Fugazzeta (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Rojita (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Rucola (Individual)', 20000, null::integer),
    ('Pizzas individuales', 'Granja (Individual)', 18000, null::integer),
    ('Pizzas individuales', 'Napoletana (Individual)', 20000, null::integer),
    ('Pizzas individuales', 'Quattro Formaggi (Individual)', 20000, null::integer),
    ('Pizzas individuales', 'Combo x3 Pizzas Individuales', 40000, null::integer),
    ('Pizza in teglia', 'Pizza in Teglia', 15000, null::integer),
    ('Gaseosas', 'Agua con gas', 3000, null::integer),
    ('Gaseosas', 'Coca Cola Zero', 3000, null::integer),
    ('Gaseosas', 'Fanta', 3000, null::integer),
    ('Gaseosas', 'Sprite', 3000, null::integer),
    ('Tragos', 'Promo 2x1', 0, null::integer),
    ('Tragos', 'Aperol Spritz', 8000, null::integer),
    ('Tragos', 'Cynar Julep', 7000, null::integer),
    ('Tragos', 'Caipirinha', 7000, null::integer),
    ('Tragos', 'Caipiroska', 7000, null::integer),
    ('Tragos', 'Fernet Branca', 7000, 14),
    ('Tragos', 'Tinto de Verano', 7500, 245),
    ('Tragos', 'Gin Tonic Spirito BLU', 6500, 139),
    ('Tragos', 'Mojito', 7000, 38),
    ('Tragos', 'Negroni', 7000, 26),
    ('Tragos', 'Vermut Carpano', 6500, 31),
    ('Tragos', 'Whisky Johnnie Walker Red Label', 10000, 84),
    ('Tragos de autor', 'Callejon Bohemian (De Autor)', 8500, 250),
    ('Tragos de autor', 'Durazno al Paso (De Autor)', 8000, 251),
    ('Tragos de autor', 'Sol de Panetto (De Autor)', 8500, 257),
    ('Cerveza', 'PROMO 2 PINTAS GRATIS (JUEVES)', 0, null::integer),
    ('Cerveza', 'HAPPY HOUR 2x1', 6500, 78),
    ('Cerveza', 'BIRRA LIBRE - Especial VIERNES', 15000, null::integer),
    ('Cerveza', 'Pinta - American Amber (El Perro)', 6500, 90),
    ('Cerveza', 'Pinta - Dorada (El Perro)', 6500, 48),
    ('Cerveza', 'Pinta - Session IPA (El Perro)', 6500, 44),
    ('Cerveza', 'Menabrea - Bionda 330ml (Italiana)', 6000, 225),
    ('Jarras', 'Jarra de  Limonada', 15000, null::integer),
    ('Jarras', 'Jarra de Naranja', 15000, null::integer),
    ('Jarras', 'Jarra de Fernet Branca', 18000, 243),
    ('Jarras', 'Jarra de Tinto de Verano', 18000, 244),
    ('Jugos', 'Jugo de Naranja', 5000, null::integer),
    ('Jugos', 'Jugo de Limonada', 5000, null::integer),
    ('Vinos', 'Petite Fleur - Cabernet Franc', 22000, null::integer),
    ('Vinos', 'Petite Fleur - Malbec', 22000, null::integer),
    ('Vinos', 'Malbec Fabre Montmayou', 17000, null::integer),
    ('Vinos', 'Reserva Malbec - Fabre Montmayou', 20000, null::integer),
    ('Vinos', 'H J. Fabre Assemblage Malbec', 16000, null::integer),
    ('Vinos', 'Tanito - Blend', 25000, null::integer),
    ('Vinos', 'Rosso D'' Uco - Blend', 25000, null::integer),
    ('Vinos', 'Copa de Vino - A Elección', 7000, null::integer),
    ('Postres', 'Tiramisú', 10000, null::integer)
  ) as v(category, name, price, photo_id)
  on conflict (restaurant_id, name) do update set
    category = excluded.category,
    description = excluded.description,
    image_url = excluded.image_url,
    price = excluded.price,
    prep_minutes = excluded.prep_minutes,
    batch_size = excluded.batch_size,
    available = excluded.available,
    ingredients = excluded.ingredients,
    allergens = excluded.allergens,
    bowls = excluded.bowls,
    sort = excluded.sort;
end $$;
