// Almacén interactivo exclusivo de /preview/* (modo demostración para ventas).
// Persiste únicamente en sessionStorage del navegador; nunca toca Supabase ni reemplaza Auth/RLS.
import { panettoCatalog } from './panetto-catalog.js';

const STORAGE_KEY = 'paneto_demo_state_v2';

const clone = value => JSON.parse(JSON.stringify(value));
const roundQty = value => Math.round(Number(value || 0) * 1000) / 1000;

export function createInitialDemoState() {
  const now = Date.now();
  return {
    restaurant: {
      name: 'Panetto Pizzeria',
      slug: 'paneto',
      currency: 'ARS',
      description: 'Pizza napolitana artesanal, panchos, calzone y bebidas en Córdoba 57, Resistencia, Chaco.',
      cover_url: 'https://fudo-apps-storage.s3.sa-east-1.amazonaws.com/production/323032/common/products/247',
      delivery_enabled: true,
      delivery_fee: 1800,
      delivery_min: 6000,
      delivery_extra_minutes: 18,
    },
    table: 8,
    nextOrderId: 286,
    nextItemId: 100,
    flavors: [],
    stock: [],
    menu: panettoCatalog.map(item => ({ ...item })),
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
            id: 91, menu_item_id: 'mi-napoletana', name: 'Napoletana', qty: 2, unit_price: 28000,
            eta_minutes: 15, delay_minutes: 0, delivered: false, assigned_to: 'u-cook-1', flavors: [],
            stock_used: [],
          },
          {
            id: 92, menu_item_id: 'mi-papas-fritas', name: 'Papas fritas', qty: 1, unit_price: 10000,
            eta_minutes: 10, delay_minutes: 0, delivered: false, assigned_to: 'u-cook-2', flavors: [],
            stock_used: [],
          },
        ],
      },
      {
        id: 284, channel: 'delivery', table: null, status: 'new', paid: false,
        created_at: new Date(now - 2 * 60000).toISOString(),
        started_at: null,
        delivery_info: {
          customer_name: 'Camila Soto', phone: '11 5555-8241', address: 'Av. Santa Fe 2480 · Piso 3B',
          reference: 'Timbre blanco', pay_method: 'cash', cash_given: 50000, change_due: 200, total: 49800,
        },
        items: [
          {
            id: 93, menu_item_id: 'mi-pancho-napolitano-individual', name: 'Pancho Napolitano (Individual)', qty: 1, unit_price: 18000,
            eta_minutes: 12, delay_minutes: 0, delivered: false, assigned_to: null, flavors: [],
            stock_used: [],
          },
          {
            id: 94, menu_item_id: 'mi-margarita-individual', name: 'Margarita (Individual)', qty: 1, unit_price: 15000,
            eta_minutes: 12, delay_minutes: 5, delivered: false, assigned_to: null, flavors: [],
            stock_used: [],
          },
          {
            id: 95, menu_item_id: 'mi-jarra-de-limonada', name: 'Jarra de Limonada', qty: 1, unit_price: 15000,
            eta_minutes: 4, delay_minutes: 0, delivered: true, assigned_to: 'u-cook-2', flavors: [],
            stock_used: [],
          },
        ],
      },
      {
        id: 283, channel: 'dine_in', table: 3, status: 'ready', paid: false,
        created_at: new Date(now - 14 * 60000).toISOString(),
        started_at: new Date(now - 12 * 60000).toISOString(),
        items: [
          {
            id: 96, menu_item_id: 'mi-empanada-x1u-jamon-y-queso', name: 'Empanada x1u. Jamon y Queso', qty: 2, unit_price: 2000,
            eta_minutes: 10, delay_minutes: 0, delivered: true, assigned_to: 'u-cook-1', flavors: [],
            stock_used: [],
          },
        ],
      },
      {
        id: 281, channel: 'delivery', table: null, status: 'ready', paid: false,
        created_at: new Date(now - 19 * 60000).toISOString(),
        started_at: new Date(now - 17 * 60000).toISOString(),
        delivery_info: {
          customer_name: 'Mateo Díaz', phone: '11 4982-1120', address: 'Av. San Martín 1240 · Timbre 2',
          reference: 'Portón verde', pay_method: 'cash', cash_given: 22000, change_due: 200, total: 21800,
        },
        items: [
          {
            id: 97, menu_item_id: 'mi-margarita', name: 'Margarita', qty: 1, unit_price: 20000,
            eta_minutes: 15, delay_minutes: 0, delivered: true, assigned_to: 'u-cook-1', flavors: [],
            stock_used: [],
          },
        ],
      },
    ],
    cashRequests: [
      { id: 'cr-1', table: 5, total_due: 16400, cash_given: 20000, change_due: 3600, created_at: new Date(now - 4 * 60000).toISOString() },
    ],
    reviews: [
      { dish: 'Napoletana', stars: 5, comment: 'Muy rica, con masa liviana y borde bien aireado.', date: 'Hoy' },
      { dish: 'Pancho Napolitano (Individual)', stars: 5, comment: 'Muy buen pan de pizza y sabores frescos.', date: 'Hoy' },
      { dish: 'Tiramisú', stars: 4, comment: 'Buen cierre para compartir después de la pizza.', date: 'Ayer' },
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
