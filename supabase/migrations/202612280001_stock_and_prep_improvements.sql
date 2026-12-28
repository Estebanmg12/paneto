-- Mejora de metadatos de stock y preparación en el catálogo público.
-- Ejecutar en Supabase SQL Editor después de verificar el esquema actual.
-- Es 100% compatible hacia atrás con el frontend y las RPC existentes.

create or replace function public._menu_json(p_rest uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id,
               'category', m.category,
               'name', m.name,
               'price', m.price,
               'description', m.description,
               'image_url', m.image_url,
               'prep_minutes', m.prep_minutes,
               'batch_size', m.batch_size,
               'eta', dish_eta(m.id, 1),
               'ingredients', m.ingredients,
               'allergens', m.allergens,
               'bowls', m.bowls,
               'available', (m.available and dish_portions(m.id) > 0),
               'has_recipe', exists (select 1 from recipes r where r.menu_item_id = m.id),
               'portions', case
                 when exists (select 1 from recipes r where r.menu_item_id = m.id)
                 then greatest(0, dish_portions(m.id))
                 else null
               end)
             order by m.sort, m.name)
      from menu_items m where m.restaurant_id = p_rest), '[]'::jsonb),
    'flavors', coalesce((
      select jsonb_agg(f.name order by f.name)
      from flavors f where f.restaurant_id = p_rest and f.available), '[]'::jsonb))
$$;

-- Permite fijar una cantidad exacta de stock (p. ej. al recibir mercadería o hacer conteo físico).
-- Solo dueño y jefe de cocina pueden ejecutarla.
create or replace function public.set_stock_qty(p_stock uuid, p_qty numeric)
returns void language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if p_qty is null or p_qty < 0 then
    raise exception 'La cantidad de stock no puede ser negativa';
  end if;
  select restaurant_id into rid from stock_items where id = p_stock;
  if rid is null or not is_staff(rid, array['owner', 'chef']) then
    raise exception 'Sin permiso';
  end if;
  update stock_items set qty = round(p_qty, 3) where id = p_stock;
end $$;

revoke execute on function public.set_stock_qty(uuid, numeric) from public, anon, authenticated;
grant execute on function public.set_stock_qty(uuid, numeric) to authenticated;

-- Garantiza que también el dueño y el jefe de cocina puedan actualizar el mínimo de alerta.
-- (Ya cubierto por la política RLS "jefe y dueño modifican el stock", pero se mantiene documentado aquí.)
