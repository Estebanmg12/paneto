// Almacén interactivo exclusivo de /preview/* (modo demostración para ventas).
// Persiste únicamente en sessionStorage del navegador; nunca toca Supabase ni reemplaza Auth/RLS.

const STORAGE_KEY = 'paneto_demo_state_v1';

const clone = value => JSON.parse(JSON.stringify(value));
const roundQty = value => Math.round(Number(value || 0) * 1000) / 1000;

export function createInitialDemoState() {
  const now = Date.now();
  return {
    restaurant: {
      name: 'Paneto',
      slug: 'paneto',
      currency: 'ARS',
      description: 'Panadería de masa madre, focaccias, cocina de horno y café de especialidad. Pedí desde tu mesa con QR o por delivery directo.',
      cover_url: '/images/hero-bakery.jpg',
      delivery_enabled: true,
      delivery_fee: 1800,
      delivery_min: 6000,
      delivery_extra_minutes: 18,
    },
    table: 8,
    nextOrderId: 286,
    nextItemId: 100,
    flavors: [
      'Dulce de leche',
      'Chocolate amargo',
      'Frutilla a la crema',
      'Limón con menta',
      'Vainilla de campo',
      'Pistacho',
      'Frambuesa al agua',
      'Menta granizada',
    ],
    stock: [
      { id: 'st-harina', name: 'Harina orgánica', unit: 'kg', qty: 18, min_qty: 6 },
      { id: 'st-brioche', name: 'Pan brioche', unit: 'unidades', qty: 24, min_qty: 10 },
      { id: 'st-focaccia', name: 'Pan focaccia', unit: 'unidades', qty: 16, min_qty: 6 },
      { id: 'st-ciabatta', name: 'Pan ciabatta', unit: 'unidades', qty: 14, min_qty: 6 },
      { id: 'st-carne', name: 'Carne vacuna', unit: 'kg', qty: 8.5, min_qty: 3 },
      { id: 'st-pollo', name: 'Pechuga de pollo', unit: 'kg', qty: 6, min_qty: 2.5 },
      { id: 'st-crudo', name: 'Jamón crudo', unit: 'kg', qty: 1.2, min_qty: 1 },
      { id: 'st-burrata', name: 'Burrata fresca', unit: 'unidades', qty: 4, min_qty: 6 },
      { id: 'st-mozzarella', name: 'Mozzarella fresca', unit: 'kg', qty: 4.5, min_qty: 2 },
      { id: 'st-cheddar', name: 'Queso cheddar', unit: 'unidades', qty: 32, min_qty: 15 },
      { id: 'st-parmesano', name: 'Queso parmesano', unit: 'kg', qty: 1.8, min_qty: 1 },
      { id: 'st-palta', name: 'Palta Hass', unit: 'unidades', qty: 5, min_qty: 8 },
      { id: 'st-hojas', name: 'Mix de hojas verdes', unit: 'kg', qty: 2.8, min_qty: 1.5 },
      { id: 'st-calabaza', name: 'Calabaza asada', unit: 'kg', qty: 3.2, min_qty: 1.5 },
      { id: 'st-quinoa', name: 'Quinoa cocida', unit: 'kg', qty: 2.4, min_qty: 1 },
      { id: 'st-tomate', name: 'Tomate y salsa natural', unit: 'kg', qty: 7, min_qty: 2.5 },
      { id: 'st-papa', name: 'Papa fresca', unit: 'kg', qty: 11, min_qty: 4 },
      { id: 'st-cafe', name: 'Café en grano', unit: 'kg', qty: 2.2, min_qty: 1 },
      { id: 'st-leche', name: 'Leche entera', unit: 'litros', qty: 9, min_qty: 4 },
      { id: 'st-limon', name: 'Limón fresco', unit: 'kg', qty: 3.5, min_qty: 2 },
      { id: 'st-helado', name: 'Helado artesanal', unit: 'kg', qty: 4.8, min_qty: 2.5 },
      { id: 'st-croissant', name: 'Croissant horneado', unit: 'unidades', qty: 3, min_qty: 6 },
      { id: 'st-medialunas', name: 'Medialunas de manteca', unit: 'unidades', qty: 16, min_qty: 8 },
      { id: 'st-empanadas', name: 'Empanadas crudas', unit: 'unidades', qty: 21, min_qty: 12 },
      { id: 'st-huevos', name: 'Huevos de campo', unit: 'unidades', qty: 28, min_qty: 12 },
    ],
    menu: [
      {
        id: 'mi-pan-campo', category: 'Panadería y Masas', name: 'Pan de campo de masa madre',
        description: 'Hogaza artesanal de 750 g con fermentación lenta de 36 horas, corteza crocante y miga alveolada.',
        image_url: '/images/sourdough-loaf.jpg', price: 4800, prep_minutes: 6, batch_size: 6, available: true,
        ingredients: 'Harina orgánica de trigo, agua filtrada, masa madre natural, sal marina', allergens: 'Gluten', bowls: null,
        recipe: [{ stock_item_id: 'st-harina', qty: 0.45 }],
      },
      {
        id: 'mi-focaccia-romero', category: 'Panadería y Masas', name: 'Focaccia de romero y olivas',
        description: 'Masa aireada al aceite de oliva extra virgen con romero fresco, olivas verdes y escamas de sal.',
        image_url: '/images/hero-bakery.jpg', price: 4200, prep_minutes: 7, batch_size: 6, available: true,
        ingredients: 'Harina orgánica, aceite de oliva extra virgen, romero fresco, aceitunas verdes, sal en escamas', allergens: 'Gluten', bowls: null,
        recipe: [{ stock_item_id: 'st-harina', qty: 0.3 }],
      },
      {
        id: 'mi-empanadas', category: 'Panadería y Masas', name: 'Empanadas al horno (x3)',
        description: 'Trío de empanadas doradas al horno: carne cortada a cuchillo, jamón y queso, o espinaca y ricota.',
        image_url: '/images/empanadas.jpg', price: 5600, prep_minutes: 10, batch_size: 8, available: true,
        ingredients: 'Masa casera, carne vacuna, cebolla, huevo duro, queso cremoso, espinaca, ricota, especias', allergens: 'Gluten, Lácteos, Huevo', bowls: null,
        recipe: [{ stock_item_id: 'st-empanadas', qty: 3 }],
      },
      {
        id: 'mi-focaccia-crudo', category: 'Sándwiches y Focaccias', name: 'Focaccia de jamón crudo y burrata',
        description: 'Focaccia tibia con jamón crudo estacionado, burrata cremosa, rúcula fresca y tomates confitados.',
        image_url: '/images/hero-bakery.jpg', price: 11500, prep_minutes: 9, batch_size: 4, available: true,
        ingredients: 'Pan focaccia, jamón crudo, burrata fresca, rúcula, tomates confitados, aceite de oliva, pimienta negra', allergens: 'Gluten, Lácteos', bowls: null,
        recipe: [{ stock_item_id: 'st-focaccia', qty: 1 }, { stock_item_id: 'st-crudo', qty: 0.09 }, { stock_item_id: 'st-burrata', qty: 1 }, { stock_item_id: 'st-hojas', qty: 0.04 }],
      },
      {
        id: 'mi-sandwich-pollo', category: 'Sándwiches y Focaccias', name: 'Sándwich de pollo grillado y palta',
        description: 'Pechuga marinada en hierbas, palta pisada con limón, tomate reliquia y alioli suave en pan ciabatta.',
        image_url: '/images/hero-bakery.jpg', price: 9800, prep_minutes: 11, batch_size: 4, available: true,
        ingredients: 'Pan ciabatta, pechuga de pollo, palta Hass, tomate fresco, lechuga mantecosa, alioli de ajo asado', allergens: 'Gluten, Huevo', bowls: null,
        recipe: [{ stock_item_id: 'st-ciabatta', qty: 1 }, { stock_item_id: 'st-pollo', qty: 0.16 }, { stock_item_id: 'st-palta', qty: 0.5 }, { stock_item_id: 'st-tomate', qty: 0.06 }],
      },
      {
        id: 'mi-toston-palta', category: 'Sándwiches y Focaccias', name: 'Tostón de palta y huevo poché',
        description: 'Rebanada gruesa de masa madre tostada, palta cremosa, huevo poché de campo, sésamo y brotes.',
        image_url: '/images/sourdough-loaf.jpg', price: 8200, prep_minutes: 8, batch_size: 4, available: true,
        ingredients: 'Pan de masa madre, palta Hass, huevo de campo, queso crema, semillas de sésamo, limón, pimentón ahumado', allergens: 'Gluten, Huevo, Lácteos, Sésamo', bowls: null,
        recipe: [{ stock_item_id: 'st-harina', qty: 0.12 }, { stock_item_id: 'st-palta', qty: 0.5 }, { stock_item_id: 'st-huevos', qty: 1 }],
      },
      {
        id: 'mi-burger', category: 'Principales al Horno', name: 'Hamburguesa Paneto',
        description: 'Doble medallón smash de carne vacuna, cheddar fundido, cebolla caramelizada y salsa de la casa en pan brioche.',
        image_url: '/images/artisan-burger.jpg', price: 12900, prep_minutes: 14, batch_size: 4, available: true,
        ingredients: 'Pan brioche, carne vacuna, queso cheddar, cebolla caramelizada, lechuga, pepinillos, salsa Paneto', allergens: 'Gluten, Lácteos, Huevo', bowls: null,
        recipe: [{ stock_item_id: 'st-brioche', qty: 1 }, { stock_item_id: 'st-carne', qty: 0.18 }, { stock_item_id: 'st-cheddar', qty: 2 }],
      },
      {
        id: 'mi-pizza-margherita', category: 'Principales al Horno', name: 'Pizza de masa madre Margherita',
        description: 'Base fermentada 48 hs horneada a la piedra con salsa de tomates italianos, mozzarella fior di latte y albahaca.',
        image_url: '/images/wood-pizza.jpg', price: 13400, prep_minutes: 15, batch_size: 3, available: true,
        ingredients: 'Harina orgánica, masa madre, salsa de tomate natural, mozzarella fresca, albahaca, aceite de oliva', allergens: 'Gluten, Lácteos', bowls: null,
        recipe: [{ stock_item_id: 'st-harina', qty: 0.26 }, { stock_item_id: 'st-tomate', qty: 0.14 }, { stock_item_id: 'st-mozzarella', qty: 0.16 }],
      },
      {
        id: 'mi-pizza-4q', category: 'Principales al Horno', name: 'Pizza cuatro quesos y miel picante',
        description: 'Blend de mozzarella, gorgonzola, parmesano y provolone terminado con miel infusionada y pimienta.',
        image_url: '/images/wood-pizza.jpg', price: 14900, prep_minutes: 16, batch_size: 3, available: true,
        ingredients: 'Harina orgánica, masa madre, mozzarella fresca, gorgonzola, parmesano, provolone, miel de campo, chile suave', allergens: 'Gluten, Lácteos', bowls: null,
        recipe: [{ stock_item_id: 'st-harina', qty: 0.26 }, { stock_item_id: 'st-mozzarella', qty: 0.12 }, { stock_item_id: 'st-parmesano', qty: 0.045 }],
      },
      {
        id: 'mi-papas', category: 'Principales al Horno', name: 'Papas rústicas con alioli',
        description: 'Cuñas de papa al horno con romero y pimentón ahumado acompañadas de alioli casero.',
        image_url: '/images/artisan-burger.jpg', price: 5900, prep_minutes: 10, batch_size: 6, available: true,
        ingredients: 'Papa fresca, aceite de oliva, romero fresco, pimentón ahumado, sal marina, alioli casero', allergens: 'Huevo', bowls: null,
        recipe: [{ stock_item_id: 'st-papa', qty: 0.3 }],
      },
      {
        id: 'mi-ensalada-tibia', category: 'Ensaladas y Bowls', name: 'Ensalada tibia de estación',
        description: 'Mix de hojas verdes, calabaza asada, palta, quinoa, semillas tostadas y vinagreta cítrica de miel.',
        image_url: null, price: 9400, prep_minutes: 9, batch_size: 5, available: true,
        ingredients: 'Mix de hojas verdes, calabaza asada, quinoa, palta Hass, semillas de zapallo, queso de cabra, vinagreta de limón', allergens: 'Lácteos', bowls: null,
        recipe: [{ stock_item_id: 'st-hojas', qty: 0.09 }, { stock_item_id: 'st-calabaza', qty: 0.14 }, { stock_item_id: 'st-quinoa', qty: 0.11 }, { stock_item_id: 'st-palta', qty: 0.5 }],
      },
      {
        id: 'mi-bowl-med', category: 'Ensaladas y Bowls', name: 'Bowl mediterráneo de pollo',
        description: 'Pollo especiado, quinoa tibia, tomate cherry, pepino, aceitunas, hummus y pan pita crocante.',
        image_url: null, price: 10600, prep_minutes: 12, batch_size: 4, available: true,
        ingredients: 'Pechuga de pollo, quinoa, tomate cherry, pepino, aceitunas verdes, hummus de garbanzo, hierbas frescas', allergens: 'Sésamo, Gluten', bowls: null,
        recipe: [{ stock_item_id: 'st-pollo', qty: 0.16 }, { stock_item_id: 'st-quinoa', qty: 0.14 }, { stock_item_id: 'st-tomate', qty: 0.08 }],
      },
      {
        id: 'mi-cesar', category: 'Ensaladas y Bowls', name: 'Ensalada César de la casa',
        description: 'Lechuga romana crocante, pollo grillado, crutones de masa madre, lascas de parmesano y aderezo César.',
        image_url: null, price: 9100, prep_minutes: 8, batch_size: 5, available: true,
        ingredients: 'Lechuga romana, pechuga de pollo, pan de masa madre, queso parmesano, aderezo César', allergens: 'Gluten, Lácteos, Huevo', bowls: null,
        recipe: [{ stock_item_id: 'st-hojas', qty: 0.1 }, { stock_item_id: 'st-pollo', qty: 0.14 }, { stock_item_id: 'st-parmesano', qty: 0.03 }],
      },
      {
        id: 'mi-flat-croissant', category: 'Café, Pastelería y Dulces', name: 'Flat white + croissant de manteca',
        description: 'Doble shot de espresso de especialidad con leche texturizada y croissant hojaldrado horneado en el día.',
        image_url: '/images/coffee-pastry.jpg', price: 5800, prep_minutes: 5, batch_size: 6, available: true,
        ingredients: 'Café en grano de especialidad, leche entera, croissant de manteca hojaldrado', allergens: 'Gluten, Lácteos', bowls: null,
        recipe: [{ stock_item_id: 'st-cafe', qty: 0.018 }, { stock_item_id: 'st-leche', qty: 0.18 }, { stock_item_id: 'st-croissant', qty: 1 }],
      },
      {
        id: 'mi-medialunas', category: 'Café, Pastelería y Dulces', name: 'Medialunas de manteca (x2)',
        description: 'Clásicas medialunas argentinas de fermentación lenta con almíbar cítrico tibio.',
        image_url: '/images/coffee-pastry.jpg', price: 2900, prep_minutes: 3, batch_size: 10, available: true,
        ingredients: 'Harina de trigo, manteca, leche entera, huevo, azúcar, ralladura de naranja', allergens: 'Gluten, Lácteos, Huevo', bowls: null,
        recipe: [{ stock_item_id: 'st-medialunas', qty: 2 }],
      },
      {
        id: 'mi-limonada', category: 'Café, Pastelería y Dulces', name: 'Limonada de menta y jengibre',
        description: 'Recién exprimida con menta de huerta, jengibre fresco y toque de miel.',
        image_url: '/images/lemonade.jpg', price: 3600, prep_minutes: 3, batch_size: 10, available: true,
        ingredients: 'Limón fresco, agua filtrada, menta fresca, jengibre, miel de campo, hielo', allergens: null, bowls: null,
        recipe: [{ stock_item_id: 'st-limon', qty: 0.15 }],
      },
      {
        id: 'mi-cucurucho', category: 'Café, Pastelería y Dulces', name: 'Cucurucho artesanal (2 bolas)',
        description: 'Helado artesanal elaborado en pequeños lotes. Elegí 2 sabores a tu gusto.',
        image_url: null, price: 4900, prep_minutes: 3, batch_size: 10, available: true,
        ingredients: 'Helado artesanal de crema o fruta natural, cucurucho crocante', allergens: 'Gluten, Lácteos', bowls: 2,
        recipe: [{ stock_item_id: 'st-helado', qty: 0.13 }],
      },
      {
        id: 'mi-vaso-helado', category: 'Café, Pastelería y Dulces', name: 'Vaso de helado artesanal (3 bolas)',
        description: 'Porción generosa en vaso térmico. Combiná hasta 3 sabores de nuestra vitrina del día.',
        image_url: null, price: 6200, prep_minutes: 3, batch_size: 10, available: true,
        ingredients: 'Helado artesanal de crema o fruta natural', allergens: 'Lácteos', bowls: 3,
        recipe: [{ stock_item_id: 'st-helado', qty: 0.195 }],
      },
    ],
    team: [
      { id: 'u-chef', name: 'Lucía Fernández', role: 'chef' },
      { id: 'u-cook-1', name: 'Tomás Ríos', role: 'cook' },
      { id: 'u-cook-2', name: 'Mía Cabrera', role: 'cook' },
      { id: 'u-waiter', name: 'Valentina Paz', role: 'waiter' },
      { id: 'u-driver', name: 'Nicolás Vera', role: 'driver' },
    ],
    orders: [
      {
        id: 285, channel: 'dine_in', table: 8, status: 'preparing', paid: false,
        created_at: new Date(now - 6 * 60000).toISOString(),
        started_at: new Date(now - 4 * 60000).toISOString(),
        items: [
          {
            id: 91, menu_item_id: 'mi-burger', name: 'Hamburguesa Paneto', qty: 2, unit_price: 12900,
            eta_minutes: 14, delay_minutes: 0, delivered: false, assigned_to: 'u-cook-1', flavors: [],
            stock_used: [{ s: 'st-brioche', q: 2 }, { s: 'st-carne', q: 0.36 }, { s: 'st-cheddar', q: 4 }],
          },
          {
            id: 92, menu_item_id: 'mi-papas', name: 'Papas rústicas con alioli', qty: 1, unit_price: 5900,
            eta_minutes: 10, delay_minutes: 0, delivered: false, assigned_to: 'u-cook-2', flavors: [],
            stock_used: [{ s: 'st-papa', q: 0.3 }],
          },
        ],
      },
      {
        id: 284, channel: 'delivery', table: null, status: 'new', paid: false,
        created_at: new Date(now - 2 * 60000).toISOString(),
        started_at: null,
        delivery_info: {
          customer_name: 'Camila Soto', phone: '11 5555-8241', address: 'Av. Santa Fe 2480 · Piso 3B',
          reference: 'Timbre blanco', pay_method: 'cash', cash_given: 30000, change_due: 5300, total: 24700,
        },
        items: [
          {
            id: 93, menu_item_id: 'mi-focaccia-crudo', name: 'Focaccia de jamón crudo y burrata', qty: 1, unit_price: 11500,
            eta_minutes: 9, delay_minutes: 0, delivered: false, assigned_to: null, flavors: [],
            stock_used: [{ s: 'st-focaccia', q: 1 }, { s: 'st-crudo', q: 0.09 }, { s: 'st-burrata', q: 1 }, { s: 'st-hojas', q: 0.04 }],
          },
          {
            id: 94, menu_item_id: 'mi-ensalada-tibia', name: 'Ensalada tibia de estación', qty: 1, unit_price: 9400,
            eta_minutes: 9, delay_minutes: 5, delivered: false, assigned_to: null, flavors: [],
            stock_used: [{ s: 'st-hojas', q: 0.09 }, { s: 'st-calabaza', q: 0.14 }, { s: 'st-quinoa', q: 0.11 }, { s: 'st-palta', q: 0.5 }],
          },
          {
            id: 95, menu_item_id: 'mi-limonada', name: 'Limonada de menta y jengibre', qty: 1, unit_price: 3600,
            eta_minutes: 3, delay_minutes: 0, delivered: true, assigned_to: 'u-cook-2', flavors: [],
            stock_used: [{ s: 'st-limon', q: 0.15 }],
          },
        ],
      },
      {
        id: 283, channel: 'dine_in', table: 3, status: 'ready', paid: false,
        created_at: new Date(now - 14 * 60000).toISOString(),
        started_at: new Date(now - 12 * 60000).toISOString(),
        items: [
          {
            id: 96, menu_item_id: 'mi-empanadas', name: 'Empanadas al horno (x3)', qty: 2, unit_price: 5600,
            eta_minutes: 10, delay_minutes: 0, delivered: true, assigned_to: 'u-cook-1', flavors: [],
            stock_used: [{ s: 'st-empanadas', q: 6 }],
          },
        ],
      },
      {
        id: 281, channel: 'delivery', table: null, status: 'ready', paid: false,
        created_at: new Date(now - 19 * 60000).toISOString(),
        started_at: new Date(now - 17 * 60000).toISOString(),
        delivery_info: {
          customer_name: 'Mateo Díaz', phone: '11 4982-1120', address: 'Av. San Martín 1240 · Timbre 2',
          reference: 'Portón verde', pay_method: 'cash', cash_given: 20000, change_due: 4800, total: 15200,
        },
        items: [
          {
            id: 97, menu_item_id: 'mi-pizza-margherita', name: 'Pizza de masa madre Margherita', qty: 1, unit_price: 13400,
            eta_minutes: 15, delay_minutes: 0, delivered: true, assigned_to: 'u-cook-1', flavors: [],
            stock_used: [{ s: 'st-harina', q: 0.26 }, { s: 'st-tomate', q: 0.14 }, { s: 'st-mozzarella', q: 0.16 }],
          },
        ],
      },
    ],
    cashRequests: [
      { id: 'cr-1', table: 5, total_due: 16400, cash_given: 20000, change_due: 3600, created_at: new Date(now - 4 * 60000).toISOString() },
    ],
    reviews: [
      { dish: 'Focaccia de jamón crudo y burrata', stars: 5, comment: 'El pan llegó tibio y la burrata increíble. Excelente tiempo.', date: 'Hoy' },
      { dish: 'Hamburguesa Paneto', stars: 5, comment: 'Muy rica y el pan brioche es otro nivel.', date: 'Hoy' },
      { dish: 'Ensalada tibia de estación', stars: 4, comment: 'Porción abundante y súper fresca.', date: 'Ayer' },
    ],
  };
}

export function loadDemoState() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.menu?.length && parsed?.stock?.length) return parsed;
    }
  } catch { /* ignore storage errors */ }
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

export function saveDemoState(state) {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  return state;
}

export function resetDemoState() {
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

export function demoPortions(state, menuItem) {
  if (!menuItem?.recipe?.length) return null;
  let min = Infinity;
  for (const line of menuItem.recipe) {
    const st = state.stock.find(s => s.id === line.stock_item_id);
    if (!st || line.qty <= 0) return 0;
    min = Math.min(min, Math.floor(Number(st.qty) / Number(line.qty)));
  }
  return min === Infinity ? null : Math.max(0, min);
}

export function demoDishEta(state, menuItem, extraQty = 1) {
  let units = 0;
  let delays = 0;
  const now = Date.now();
  for (const order of state.orders) {
    if (!['new', 'preparing'].includes(order.status)) continue;
    for (const oi of order.items) {
      if (oi.menu_item_id !== menuItem.id || oi.delivered) continue;
      let weight = 1;
      if (order.status === 'preparing' && order.started_at) {
        const elapsedMin = (now - new Date(order.started_at).getTime()) / 60000;
        weight = Math.max(0, 1 - elapsedMin / Math.max(1, menuItem.prep_minutes));
      }
      units += oi.qty * weight;
      delays += Number(oi.delay_minutes || 0);
    }
  }
  const batch = Math.max(1, menuItem.batch_size || 4);
  return Math.max(1, Math.ceil((units + extraQty) / batch) * menuItem.prep_minutes + delays);
}

export function demoMenuPayload(state) {
  return {
    restaurant: state.restaurant,
    table: state.table,
    delivery: {
      enabled: state.restaurant.delivery_enabled,
      fee: state.restaurant.delivery_fee,
      min: state.restaurant.delivery_min,
      extra_minutes: state.restaurant.delivery_extra_minutes,
    },
    flavors: state.flavors,
    items: state.menu.map(item => {
      const portions = demoPortions(state, item);
      return {
        ...item,
        eta: demoDishEta(state, item, 1),
        portions,
        has_recipe: Boolean(item.recipe?.length),
        available: Boolean(item.available) && (portions === null || portions > 0),
      };
    }),
  };
}

export function placeDemoOrder(state, { channel, selections, customer }) {
  const stockMap = new Map(state.stock.map(s => [s.id, s]));
  const items = [];
  let maxEta = 1;
  let subtotal = 0;

  // Validate availability and stock atomically
  for (const sel of selections) {
    const product = state.menu.find(m => m.id === sel.item_id);
    if (!product || !product.available) throw new Error('Uno de los platos elegidos no está disponible.');
    const qty = Number(sel.qty || 0);
    if (qty < 1) continue;
    for (const line of (product.recipe || [])) {
      const st = stockMap.get(line.stock_item_id);
      const need = roundQty(line.qty * qty);
      if (!st || Number(st.qty) < need) {
        throw new Error(`Sin stock suficiente de ${st?.name || 'ingrediente'} para ${product.name}.`);
      }
    }
  }

  // Deduct stock and build order items
  for (const sel of selections) {
    const product = state.menu.find(m => m.id === sel.item_id);
    const qty = Number(sel.qty || 0);
    const stockUsed = [];
    for (const line of (product.recipe || [])) {
      const st = stockMap.get(line.stock_item_id);
      const need = roundQty(line.qty * qty);
      st.qty = roundQty(Math.max(0, Number(st.qty) - need));
      stockUsed.push({ s: st.id, q: need });
    }
    const eta = demoDishEta(state, product, qty);
    maxEta = Math.max(maxEta, eta);
    subtotal += Number(product.price) * qty;
    items.push({
      id: state.nextItemId++,
      menu_item_id: product.id,
      name: product.name,
      qty,
      unit_price: product.price,
      eta_minutes: eta,
      delay_minutes: 0,
      delivered: false,
      assigned_to: null,
      flavors: sel.flavors || [],
      stock_used: stockUsed,
    });
  }

  if (!items.length) throw new Error('Agrega al menos un plato.');
  const fee = channel === 'delivery' ? Number(state.restaurant.delivery_fee || 0) : 0;
  const total = subtotal + fee;
  if (channel === 'delivery' && subtotal < Number(state.restaurant.delivery_min || 0)) {
    throw new Error(`El pedido mínimo para delivery es $${Number(state.restaurant.delivery_min).toLocaleString('es-AR')}.`);
  }

  const order = {
    id: state.nextOrderId++,
    channel,
    table: channel === 'dine_in' ? state.table : null,
    status: 'new',
    paid: false,
    eta_minutes: maxEta,
    created_at: new Date().toISOString(),
    started_at: null,
    items,
    ...(channel === 'delivery' ? {
      delivery_info: {
        customer_name: customer?.name || 'Cliente Demo',
        phone: customer?.phone || '11 5555-0000',
        address: customer?.address || 'Dirección de ejemplo',
        reference: customer?.reference || '',
        pay_method: 'cash',
        cash_given: Number(customer?.cash || total),
        change_due: Math.max(0, Number(customer?.cash || total) - total),
        total,
      },
    } : {}),
  };

  state.orders.unshift(order);
  saveDemoState(state);
  return clone(order);
}

export function cancelDemoOrder(state, orderId) {
  const order = state.orders.find(o => o.id === Number(orderId));
  if (!order || ['delivered', 'cancelled'].includes(order.status)) return;
  for (const oi of order.items) {
    if (oi.delivered) continue;
    for (const u of (oi.stock_used || [])) {
      const st = state.stock.find(s => s.id === u.s);
      if (st) st.qty = roundQty(Number(st.qty) + Number(u.q));
    }
  }
  order.status = 'cancelled';
  saveDemoState(state);
}

export function adjustDemoStock(state, stockId, delta) {
  const st = state.stock.find(s => s.id === stockId);
  if (!st) return;
  st.qty = roundQty(Math.max(0, Number(st.qty) + Number(delta)));
  saveDemoState(state);
}

export function setDemoStock(state, stockId, qty, minQty) {
  const st = state.stock.find(s => s.id === stockId);
  if (!st) return;
  if (qty !== undefined && qty !== '') st.qty = roundQty(Math.max(0, Number(qty)));
  if (minQty !== undefined && minQty !== '') st.min_qty = roundQty(Math.max(0, Number(minQty)));
  saveDemoState(state);
}
