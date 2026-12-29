# Paneto · sistema de gestión para restaurantes

Este repositorio incluye una aplicación web para clientes y personal, junto con el esquema PostgreSQL y políticas RLS de Supabase. La interfaz usa Supabase cuando `.env.local` contiene una URL de proyecto válida y una clave Publishable.

La guía [descubrimiento con Panetto](docs/descubrimiento-panetto.md) ayuda a definir qué funciones de Fudo usan antes de diseñar una migración. No requiere compartir contraseñas ni claves.

La [ruta de reemplazo](docs/roadmap-reemplazo-fudo.md) separa el trabajo que podemos avanzar sin acceso al restaurante del piloto y la migración que requieren su participación.

## Aplicación web

La interfaz usa Vite y `@supabase/supabase-js`. Para iniciarla en local:

1. Instala Node.js 20 o posterior.
2. Ejecuta `npm install` y luego `npm run dev`.
3. Abre la dirección local que muestra Vite. Copia `.env.example` como `.env.local` y completa la URL y la clave Publishable del proyecto.
4. Para recorrer la **demostración interactiva** con datos locales, abrí `/preview/cliente`, `/preview/delivery`, `/preview/cocina`, `/preview/salon`, `/preview/reparto` o `/preview/admin`. Los pedidos solo se guardan en el navegador y nunca modifican Supabase.
5. Los scripts `supabase/demo/seed_paneto.sql` y `supabase/demo/seed_panetto_catalog.sql` son datos de muestra para una instancia aislada de desarrollo. El primero carga productos, inventario y recetas ficticias; el segundo carga una copia pública del catálogo de Panetto. Ambos abortan por defecto. Para usarlos solo en una base aislada de desarrollo, ejecuta `SET app.allow_demo_seed = 'true';` en la misma sesión SQL antes del seed. Todavía no existe un importador validado para una migración real.
6. `npm run build` genera la carpeta `dist` para publicar.

La conexión de Auth está separada en `src/auth/staff-auth.js`; el cliente configurado con variables de entorno está en `src/lib/supabase.js`. Los datos de las vistas de muestra viven en `src/preview-data.js` y nunca se usan para autenticar ni para acceder a datos del restaurante.

La carta de `/preview/cliente` está en `src/panetto-catalog.js` y es una copia de referencia basada en la [carta pública de Panetto Pizzeria](https://menu.fu.do/panettopizzeria/qr-menu). No se conecta a Fudo ni se actualiza cuando cambian sus productos o precios. Algunas fotos no están publicadas en esa carta y los tiempos de preparación son estimaciones de la demo.

Rutas principales:

- Públicas: `/`, `/menu/:slug`, `/menu/:slug?table=<token>`, `/m/:token`, `/delivery/:slug`, `/seguimiento/:token`.
- Personal (requieren Supabase Auth y asignación en `staff`): `/login`, `/admin`, `/cocina`, `/salon`, `/reparto`.
- Demostraciones locales interactivas sin autenticación: `/preview/cliente`, `/preview/delivery`, `/preview/admin`, `/preview/cocina`, `/preview/salon`, `/preview/reparto`.

Las rutas de personal verifican Supabase Auth y la fila de `staff` cuando las variables están configuradas. Los cambios de pedidos se envían a las RPC existentes; precios y stock se determinan en la base. Las comprobaciones del frontend sirven para orientar la interfaz: la autorización definitiva depende de RLS y RPC en el backend, y debe probarse contra una instancia antes de tratarla como terminada. Vercel y Netlify tienen reglas de fallback para rutas directas.

El menú permite pedidos de mesa y delivery en efectivo. En `/menu/:slug?table=<token>` se usa el token válido de la mesa (el mismo del QR); `place_order` resuelve ese token a `dining_tables.id` en el servidor. La respuesta de la RPC se usa para mostrar la confirmación sin intentar leer `orders`. El pago online queda pendiente de desplegar y configurar las Edge Functions del proveedor descritas más abajo. Las imágenes se referencian por URL; para subirlas desde el panel todavía falta configurar Supabase Storage.

En este checkout de Paneto, si el slug público es `paneto`, las URLs locales son `http://localhost:5173/menu/paneto` (carta), `http://localhost:5173/delivery/paneto` (pedido delivery en efectivo) y `http://localhost:5173/login` (acceso real del equipo). Para mesa, agrega `?table=<token-del-QR>` a `/menu/paneto`, o abre directamente `/m/<token-del-QR>`. La ruta `/preview/*` solo presenta datos inventados.

El contenido público se renderiza en el navegador e incluye metadatos y datos estructurados. Google puede indexar ese contenido renderizado; para que vistas previas de redes sociales reciban metadatos por restaurante sin ejecutar JavaScript, falta publicar una capa SSR o prerender en el hosting.

## Supabase y base de datos

`schema.sql` es la referencia local del esquema completo. `supabase/migrations/202612220001_public_catalog_metadata.sql`, `202612220002_waiter_dine_in_scope.sql` y `202612220003_keep_restaurant_owner.sql` son borradores para una base anterior; no se aplican automáticamente. Antes de ejecutar una migración sobre una base existente hay que comparar su esquema.

El cliente utiliza la clave pública Publishable y no acepta claves `sb_secret_` ni claves JWT con rol `service_role`. La clave heredada `anon` solo se admite por compatibilidad; no uses claves secretas en el navegador.

`schema.sql` contiene el backend de salón con QR, delivery con seguimiento, cocina con jefe y ayudantes, repartidores, stock con recetas, opiniones, estadísticas, seguridad por filas y tiempo real.

La aplicación consulta datos reales de Supabase en las rutas públicas y paneles; las vistas de muestra solo sirven para revisar la presentación. Auth, RLS, RPC y Realtime deben probarse con usuarios de cada rol contra la instancia destino antes de dar por verificada su configuración.

## Configurar y verificar Supabase

Cuando se decida conectar una instancia, la configuración local de Vite necesitará estas variables en `.env.local` (o `.env`):

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Se obtienen en **Project Settings > API**. La URL y la clave Publishable se publican al navegador en una app Vite y quedan protegidas por RLS. Nunca incluyas una clave Secret o `service_role` en variables `VITE_*` ni en el cliente; las integraciones que requieran privilegios de servidor deberán ejecutarse en Edge Functions.

La aplicación no crea usuarios ni modifica el esquema al arrancar. Para completar la configuración de la instancia:

1. Comparar el esquema desplegado con la referencia local y revisar grants, RLS, RPC y Realtime.
2. Configurar Auth para correo y contraseña; permitir `http://localhost:5173/**` en desarrollo y la URL HTTPS real del hosting en Redirect URLs. Crear usuarios reales desde Auth; esta interfaz no expone registro público.
3. Insertar las asignaciones reales de personal en `staff`:
   ```sql
   insert into staff (user_id, restaurant_id, role, display_name)
   values ('<ID_USUARIO>', '<ID_DEL_LOCAL>', 'chef', 'Jefe de cocina');
   -- roles: owner, chef, cook, waiter, driver
   ```
4. Reiniciar Vite tras configurar `.env.local` y probar cada ruta con usuarios de cada rol y también sin sesión.
5. Revisar permisos desde la API además de ocultar acciones en UI; documentar como verificados solo los flujos probados.

Para Storage harán falta un bucket y políticas propios. Para pagos online hacen falta Edge Functions, secreto del proveedor y webhook; esas credenciales pertenecen al servidor. El despliegue SSR/prerender también queda pendiente si se necesitan metadatos sociales y SEO que funcionen sin JavaScript.

## Quién puede hacer qué

| Rol | Ve | Puede hacer |
|---|---|---|
| Cliente (sin cuenta) | Su menú, su mesa o su pedido de delivery, con el token del QR o el enlace de seguimiento | Pedir, cancelar mientras la cocina no empezó, pagar y opinar. No toca las tablas. |
| Dueño (`owner`) | Todo | Todo: menú, recetas, equipo, delivery, stock, estadísticas |
| Jefe de cocina (`chef`) | Todos los pedidos, stock, opiniones, estadísticas | Repartir platos, demoras, avanzar y cancelar pedidos, modificar stock |
| Ayudante (`cook`) | Solo los platos que le asignaron, el stock y las opiniones | Empezar a preparar y terminar sus propios platos |
| Camarero (`waiter`) | Pedidos del salón y avisos de efectivo | Entregar pedidos listos y cobrar en efectivo |
| Repartidor (`driver`) | Pedidos de delivery listos (sin dirección) y los suyos (con dirección) | Retirar, entregar y cobrar en efectivo |

El esquema propuesto limita operaciones por rol con políticas RLS y funciones SQL. Incluye un trigger para impedir que una modificación quite al último dueño del local. Son reglas pendientes de revisión y prueba contra la instancia destino; no se consideran seguridad verificada hasta comprobarlas allí. El precio, el tiempo y el descuento de stock de cada pedido se plantean para que los calcule el servidor.

## Qué hace automáticamente el servidor

- **Stock:** al pedir se descuenta el stock según la receta, de forma atómica. Si falta un ingrediente, el pedido entero se rechaza. Al cancelar se devuelve lo que no se entregó.
- **Platos agotados:** `get_menu` marca como no disponible un plato cuando el stock no alcanza para una porción y avisa cuando quedan 5 o menos.
- **Tiempo de espera:** se calcula por plato según la cola de cocina, los platos en preparación y las demoras. En delivery se suman los minutos de viaje.
- **Cierre de preparación:** cuando todos los platos están terminados, el pedido queda listo; el camarero registra la entrega en salón y el repartidor toma los pedidos de delivery.

## Ejemplos con supabase-js (v2)

```js
import { createClient } from '@supabase/supabase-js'
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
```

### Cliente en el salón (`https://tuapp.com/m/<token>`)

```js
const { data: menu } = await supabase.rpc('get_menu', { p_token: token })
const { data: orderId } = await supabase.rpc('place_order', {
  p_token: token,
  p_items: [
    { item_id: hamburguesaId, qty: 2 },
    { item_id: heladoId, qty: 1, flavors: ['Chocolate + Frutilla'] }, // una entrada por unidad
  ],
})
// Estado de la mesa, cada 10 s
const { data: pedidos } = await supabase.rpc('get_table_orders', { p_token: token })
await supabase.rpc('cancel_table_order', { p_token: token, p_order: orderId })
await supabase.rpc('request_cash', { p_token: token, p_cash: 50, p_tip: 10 })
// Después de pagar (todo opcional; las razones solo se guardan con 1 o 2 estrellas)
await supabase.rpc('submit_feedback', { p_token: token, p_entries: [
  { dish: 'Hamburguesa', stars: 2, reasons: ['Demoró mucho'], comment: 'Llegó tibia' },
]})
```

### Cliente de delivery (`https://tuapp.com/delivery/<slug>`)

```js
const { data: info } = await supabase.rpc('get_delivery_menu', { p_slug: 'demo' })
// info.delivery = { enabled, fee, min, extra_minutes }
const { data } = await supabase.rpc('place_delivery_order', {
  p_slug: 'demo',
  p_items: [{ item_id: hamburguesaId, qty: 1 }],
  p_customer: { name: 'Ana', phone: '555 123 4567', address: 'Calle Falsa 123',
                reference: 'Timbre B', pay: 'cash', cash: 20 },   // pay: 'cash' | 'online'
})
// data = { order_id, tracking_token, total, payment_id }
// Guarda el enlace https://tuapp.com/seguimiento/<tracking_token> y envíalo por WhatsApp o SMS
const { data: pedido } = await supabase.rpc('get_delivery_order', { p_token: data.tracking_token })
// pedido: status, minutes_left, driver, items, address, change_due...
await supabase.rpc('cancel_delivery_order', { p_token: data.tracking_token })
```

El seguimiento usa un enlace con token aleatorio y no el teléfono, así que nadie puede ver pedidos ajenos adivinando un número.

### Cocina (jefe y ayudantes, con sesión iniciada)

```js
await supabase.auth.signInWithPassword({ email, password })

// El jefe ve todo; cada ayudante recibe solo lo suyo (lo filtra la base de datos)
const { data } = await supabase.from('orders')
  .select('*, dining_tables(number), order_items(*), delivery_info(customer_name, address)')
  .not('status', 'in', '(delivered,cancelled)').order('id')

supabase.channel('cocina')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, refresh)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, refresh)
  .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_items' }, refresh)
  .subscribe()

await supabase.rpc('auto_assign', { p_rest: restaurantId })            // jefe: repartir platos
await supabase.rpc('assign_item', { p_item: itemId, p_user: cookId })   // jefe: asignar uno
await supabase.rpc('set_order_status', { p_order: id, p_status: 'preparing' })
await supabase.rpc('mark_item_done', { p_item: itemId })                // plato terminado
await supabase.rpc('add_item_delay', { p_item: itemId, p_minutes: 5 })  // jefe: demorado (−5 quita demora)
await supabase.rpc('cancel_order', { p_order: id })                     // jefe: cancela y devuelve stock
await supabase.rpc('adjust_stock', { p_stock: stockId, p_delta: -1 })   // jefe: ajustar stock
await supabase.rpc('close_cash_request', { p_request: requestId })      // cobro en efectivo en el salón
```

Para el aviso de stock bajo, la app compara `qty <= min_qty` en `stock_items` y muestra el cartel o la notificación.

### Repartidor

```js
const { data: tablero } = await supabase.rpc('driver_board', { p_rest: restaurantId })
// tablero = { ready: [...sin dirección], mine: [...con dirección y teléfono], today: { deliveries, cash_collected } }
await supabase.rpc('driver_take', { p_order: id })      // retira y sale; el primero que lo toma se lo queda
await supabase.rpc('driver_deliver', { p_order: id })   // entregado; si era efectivo, queda cobrado
```

### Dueño

```js
await supabase.from('menu_items').insert({ restaurant_id, category: 'Principales', name: 'Sándwich', price: 9.5, prep_minutes: 9, batch_size: 4 })
await supabase.from('recipes').insert({ menu_item_id, stock_item_id, qty: 0.15 })   // por porción
await supabase.from('restaurants').update({ delivery_enabled: true, delivery_fee: 2.5, delivery_min: 8 }).eq('id', restaurantId)
await supabase.from('staff').insert({ user_id, restaurant_id, role: 'cook', display_name: 'Ayudante 3' })

// Estadísticas (también las puede llamar el jefe de cocina). d: 0 = lunes … 6 = domingo; h: hora 0–23 en la zona del local
const { data: porHora }  = await supabase.rpc('stats_orders', { p_rest: restaurantId, p_days: 30 }) // 0 = todo el historial
const { data: porPlato } = await supabase.rpc('stats_dishes', { p_rest: restaurantId, p_days: 30 }) // plato × día × hora
const { data: opiniones } = await supabase.from('dish_feedback').select('*').order('created_at', { ascending: false })

// Códigos QR: genera una imagen con esta URL por mesa
const { data: mesas } = await supabase.from('dining_tables').select('number, token')
mesas.forEach(m => makeQr(`https://tuapp.com/m/${m.token}`, `Mesa ${m.number}`))
```

## Pagos con QR o tarjeta (Mercado Pago)

Esta parte necesita dos Edge Functions de Supabase con la clave `service_role` y el token de tu cuenta del proveedor.

1. **`create-payment`:** recibe el token de la mesa (o el `payment_id` de un delivery en línea). Para una mesa calcula el total con `table_bill`, crea las filas en `payments` en estado `pending` (todas con el mismo `batch_id` si la cuenta se divide) y pide al proveedor el QR o enlace de cada parte, usando el `id` del pago como referencia. Para delivery en línea, `place_delivery_order` ya creó el pago pendiente.
2. **`payment-webhook`:** el proveedor avisa cuando un pago se aprobó. La función verifica la firma, consulta el pago al proveedor y llama a `settle_payment(id_del_pago, referencia)`. En una mesa, cuando las partes aprobadas cubren el total, los pedidos quedan pagados. En delivery, el pedido pasa de `awaiting_payment` a `new` y entra a la cocina.

Los datos exactos (URLs, firma, formato de los avisos) dependen del proveedor y del país; consúltalos en su documentación.

## Pendientes antes de abrir a clientes reales

- **Abuso del QR y del delivery:** alguien podría pedir desde afuera con una foto del QR, o llenar la cocina de pedidos falsos. Opciones: que el camarero confirme el primer pedido de cada mesa, rotar los tokens por turno, limitar pedidos por minuto y verificar el teléfono en delivery.
- **Delivery en línea sin pago:** un pedido en `awaiting_payment` reserva stock. Conviene una tarea programada que cancele los que lleven más de 15 minutos sin pagarse.
- **Reembolsos:** al cancelar un pedido pagado en línea, el reembolso lo hace el proveedor de pagos; la base de datos solo cancela el pedido.
- **Actualización del cliente:** el cliente consulta cada 10 segundos. Para cambios instantáneos hay que sumar un canal de tiempo real que no exponga las tablas.
- **Demoras en cadena:** la demora de un plato sube el tiempo de los pedidos nuevos y el de ese pedido, pero no el de los que esperan detrás.
- **Mapa y ubicación del repartidor:** no está incluido; el seguimiento muestra estado y minutos.
- **Historial:** las estadísticas se calculan sobre `orders` y `order_items`, que no se borran (los cancelados quedan marcados). Con meses de datos, conviene resumirlos por día.
- **Plan de pago y copias de seguridad:** el plan gratuito pausa proyectos inactivos y no es el adecuado para un local real.
