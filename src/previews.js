import QRCode from 'qrcode';
import {
  computeStockSummary,
  elapsedMinutes,
  filterMenuItems,
  formatMoney,
  h,
  iconClock,
  renderCartBar,
  renderDishCard,
  renderDishDetailDialog,
  renderLowStockBanner,
  renderMenuControls,
} from './components/menu-ui.js';
import {
  adjustDemoStock,
  cancelDemoOrder,
  demoMenuPayload,
  demoPortions,
  loadDemoState,
  placeDemoOrder,
  resetDemoState,
  saveDemoState,
  setDemoStock,
} from './demo-store.js';

const ui = {
  cart: {},
  search: '',
  activeCategory: 'all',
  fastOnly: false,
  inStockOnly: false,
  stockFilter: 'all',
  latestOrder: null,
  toast: null,
};

let toastTimer = null;

function showToast(message, isError = false) {
  ui.toast = { message, isError };
  document.querySelector('.toast')?.remove();
  const node = document.createElement('div');
  node.className = `toast ${isError ? 'error' : ''}`;
  node.textContent = message;
  document.body.append(node);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.remove(); ui.toast = null; }, 2800);
}

const statusLabel = status => ({
  new: 'Recibido',
  preparing: 'En preparación',
  ready: 'Listo',
  on_the_way: 'En camino',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
}[status] || status);

const roleLabel = role => ({
  owner: 'Dueño',
  chef: 'Jefe de cocina',
  cook: 'Ayudante de cocina',
  waiter: 'Camarero',
  driver: 'Repartidor',
}[role] || role);

function demoTopBar(currentPath) {
  const links = [
    ['/preview/cliente', 'Cliente (QR)'],
    ['/preview/delivery', 'Delivery'],
    ['/preview/cocina', 'Cocina'],
    ['/preview/salon', 'Salón'],
    ['/preview/reparto', 'Reparto'],
    ['/preview/admin', 'Admin'],
  ];
  return `<div class="preview-banner" role="note">
    <div class="preview-banner-left">
      <span class="preview-pill">Demo interactiva</span>
      <span>Carta pública de Panetto. Los pedidos de prueba aparecen en Cocina; el inventario aún no está cargado.</span>
    </div>
    <nav class="preview-nav" aria-label="Recorrer módulos de la demostración">
      ${links.map(([href, label]) => `<a href="${href}" data-link class="${currentPath === href ? 'active' : ''}">${label}</a>`).join('')}
      <button type="button" data-demo-action="reset">Reiniciar</button>
    </nav>
  </div>`;
}

function renderClientPreview(state, mode = 'table') {
  const payload = demoMenuPayload(state);
  const { restaurant, items, delivery, flavors } = payload;
  const categories = [...new Set(items.map(i => i.category))];
  const filtered = filterMenuItems(items, ui);
  const visibleCats = [...new Set(filtered.map(i => i.category))];
  const fastCount = items.filter(i => i.prep_minutes <= 10 && i.available).length;
  const lowCount = items.filter(i => typeof i.portions === 'number' && i.portions > 0 && i.portions <= 5).length;
  const activeTableOrders = mode === 'table'
    ? state.orders.filter(o => o.channel === 'dine_in' && o.table === state.table && o.status !== 'cancelled' && !o.paid)
    : [];

  document.title = `${mode === 'delivery' ? 'Delivery' : 'Carta QR'} · Paneto (Demo)`;

  const latestHtml = ui.latestOrder
    ? `<div class="notice success" role="status" style="margin:0 0 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
         <span><strong>Pedido #${h(ui.latestOrder.id)} enviado a cocina.</strong> Se refleja en la comanda de prueba.</span>
         <a class="button small" href="/preview/cocina" data-link>Ver en Cocina</a>
       </div>`
    : '';

  const activeOrdersHtml = activeTableOrders.length
    ? `<section class="menu-section">
         <div class="menu-section-head"><h2>Pedidos de tu mesa (${state.table})</h2><a class="dish-detail-link" href="/preview/cocina" data-link>Seguir en cocina</a></div>
         <div class="order-list">
           ${activeTableOrders.slice(0, 3).map(o => {
             const remaining = Math.max(0, Math.max(...o.items.map(i => (i.eta_minutes || 10) + (i.delay_minutes || 0))) - elapsedMinutes(o.created_at));
             return `<article class="order-card">
               <div class="order-row">
                 <strong>Pedido #${h(o.id)}</strong>
                 <span class="status ${h(o.status)}">${h(statusLabel(o.status))}</span>
               </div>
               <div class="order-items">
                 ${o.items.map(i => `<div>${h(i.qty)} × ${h(i.name)}${i.delivered ? ' <span class="muted">· listo</span>' : ''}${i.delay_minutes ? ` <span class="status low">+${h(i.delay_minutes)} min</span>` : ''}</div>`).join('')}
               </div>
               <div class="order-row">
                 <span class="muted" style="font-size:13px">${o.status === 'ready' ? 'Listo para entregar en mesa' : `Tiempo estimado restante: ~${remaining || 1} min`}</span>
                 ${o.status === 'new' ? `<button class="button secondary xs" type="button" data-demo-action="cancel-order" data-id="${h(o.id)}">Cancelar</button>` : ''}
               </div>
             </article>`;
           }).join('')}
         </div>
       </section>`
    : '';

  const menuSections = visibleCats.length
    ? visibleCats.map(cat => `
        <section class="menu-section">
          <div class="menu-section-head">
            <h2>${h(cat)}</h2>
            <span class="muted" style="font-size:13px">${filtered.filter(i => i.category === cat).length} opciones</span>
          </div>
          <div class="menu-list">
            ${filtered.filter(i => i.category === cat).map(item => renderDishCard(item, {
              currency: restaurant.currency,
              canOrder: true,
              qty: ui.cart[item.id]?.qty || 0,
              flavorsText: ui.cart[item.id]?.flavors || '',
              dataPrefix: 'demo-cart',
            })).join('')}
          </div>
        </section>`).join('')
    : `<div class="empty" style="margin:24px 0">No encontramos platos con esos filtros. <button class="button secondary small" type="button" data-demo-action="clear-filters" style="margin-left:8px">Ver toda la carta</button></div>`;

  return `<div class="preview-shell">
    ${demoTopBar(mode === 'delivery' ? '/preview/delivery' : '/preview/cliente')}
    <header class="shell site-nav">
      <a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a>
      <div class="panel-actions">
        <a class="button secondary small" href="${mode === 'delivery' ? '/preview/cliente' : '/preview/delivery'}" data-link>${mode === 'delivery' ? 'Cambiar a Mesa QR' : 'Probar Delivery'}</a>
        <span class="status ready">${mode === 'delivery' ? 'Delivery directo' : `Mesa ${h(state.table)}`}</span>
      </div>
    </header>
    <main class="narrow" style="padding-bottom:48px">
      <section class="restaurant-banner has-cover">
        <img class="restaurant-cover-image" src="${h(restaurant.cover_url)}" alt="">
        <div class="restaurant-banner-content">
          <div class="restaurant-banner-info">
            <div class="restaurant-logo" aria-hidden="true">p</div>
            <div>
              <span class="eyebrow">${mode === 'delivery' ? 'Delivery sin comisiones' : `Pedido por QR · Mesa ${h(state.table)}`}</span>
              <h1>${h(restaurant.name)}</h1>
              <p>${h(restaurant.description)}</p>
            </div>
          </div>
          <div class="banner-stats">
            <span class="banner-stat">${items.length} opciones</span>
            <span class="banner-stat">${fastCount} estimadas en ≤10 min</span>
            ${lowCount ? `<span class="banner-stat">${lowCount} con poco stock</span>` : ''}
          </div>
        </div>
      </section>
      ${mode === 'delivery' ? `<div class="notice delivery-note">Envío ${formatMoney(delivery.fee, restaurant.currency)} · pedido mínimo ${formatMoney(delivery.min, restaurant.currency)} · tiempo de viaje aprox. ${h(delivery.extra_minutes)} min</div>` : ''}
      ${latestHtml}
      ${activeOrdersHtml}
      ${renderMenuControls({ categories, search: ui.search, activeCategory: ui.activeCategory, fastOnly: ui.fastOnly, inStockOnly: ui.inStockOnly })}
      ${menuSections}
      ${renderCartBar({ items, cart: ui.cart, currency: restaurant.currency, mode, delivery, actionAttr: `data-demo-action="checkout" data-mode="${mode}"` })}
    </main>
  </div>`;
}

function stockImpactedDishes(state, stockId) {
  return state.menu.filter(m => (m.recipe || []).some(r => r.stock_item_id === stockId)).map(m => m.name);
}

function renderStockView(state, canEdit = true) {
  const summary = computeStockSummary(state.stock);
  const rows = state.stock.filter(s => {
    if (ui.stockFilter === 'low') return Number(s.qty) > 0 && Number(s.qty) <= Number(s.min_qty);
    if (ui.stockFilter === 'out') return Number(s.qty) <= 0;
    return true;
  });

  const tableRows = rows.map(item => {
    const qty = Number(item.qty);
    const min = Number(item.min_qty);
    const isOut = qty <= 0;
    const isLow = !isOut && qty <= min;
    const pct = Math.min(100, min > 0 ? Math.round((qty / (min * 2)) * 100) : qty > 0 ? 100 : 0);
    const dishes = stockImpactedDishes(state, item.id);
    return `<tr>
      <td>
        <strong>${h(item.name)}</strong>
        ${dishes.length ? `<div class="stock-impact">${dishes.slice(0, 3).map(d => `<span>${h(d)}</span>`).join('')}${dishes.length > 3 ? `<span>+${dishes.length - 3}</span>` : ''}</div>` : ''}
      </td>
      <td>
        <strong>${h(qty)} ${h(item.unit)}</strong>
        <div class="stock-progress"><i class="${isOut ? 'out' : isLow ? 'low' : ''}" style="width:${pct}%"></i></div>
      </td>
      <td>${h(min)} ${h(item.unit)}</td>
      <td><span class="status ${isOut ? 'cancelled' : isLow ? 'low' : 'ready'}">${isOut ? 'Sin stock' : isLow ? 'Stock bajo' : 'Óptimo'}</span></td>
      <td>
        ${canEdit
          ? `<div class="stock-controls">
               <button class="button secondary xs" type="button" data-demo-stock="${h(item.id)}" data-delta="-1">−1</button>
               <button class="button secondary xs" type="button" data-demo-stock="${h(item.id)}" data-delta="1">+1</button>
               <button class="button secondary xs" type="button" data-demo-stock="${h(item.id)}" data-delta="5">+5</button>
               <button class="button xs" type="button" data-demo-action="edit-stock" data-id="${h(item.id)}">Ajustar</button>
             </div>`
          : '<span class="muted">Solo lectura</span>'}
      </td>
    </tr>`;
  }).join('');

  return `<div class="metric-grid">
      <div class="metric"><span>Insumos controlados</span><b>${summary.total}</b></div>
      <div class="metric"><span>En nivel óptimo</span><b>${summary.okCount}</b></div>
      <div class="metric warn"><span>Stock bajo</span><b>${summary.lowCount}</b></div>
      <div class="metric alert"><span>Agotados</span><b>${summary.outCount}</b></div>
    </div>
    ${state.stock.length ? '' : '<div class="notice" style="margin:14px 0">La carta oficial no publica el inventario ni las recetas. Agregá los insumos y vinculá recetas antes de mostrar disponibilidad basada en stock.</div>'}
    ${renderLowStockBanner(state.stock)}
    <div class="stock-stack">
      ${canEdit
        ? `<section class="panel-card">
             <h2 style="margin-bottom:10px">Agregar insumo</h2>
             <form class="form-inline" data-demo-form="stock-add">
               <div class="field"><label>Nombre del insumo</label><input name="name" required placeholder="Ej. Rúcula fresca"></div>
               <div class="field"><label>Unidad</label><select name="unit"><option>kg</option><option>unidades</option><option>litros</option></select></div>
               <div class="field"><label>Stock inicial</label><input name="qty" type="number" min="0" step="0.001" value="10" required></div>
               <div class="field"><label>Mínimo alerta</label><input name="min_qty" type="number" min="0" step="0.001" value="3" required></div>
               <button class="button small" type="submit" style="min-height:42px">Agregar</button>
             </form>
           </section>`
        : ''}
      <section class="panel-card">
        <div class="order-row" style="margin-bottom:12px">
          <h2 style="margin:0">Insumos del restaurante</h2>
          <div class="stock-filter-bar" style="margin:0">
            <button type="button" class="filter-chip ${ui.stockFilter === 'all' ? 'active' : ''}" data-demo-stock-filter="all">Todos (${summary.total})</button>
            <button type="button" class="filter-chip ${ui.stockFilter === 'low' ? 'active' : ''}" data-demo-stock-filter="low">Bajos (${summary.lowCount})</button>
            <button type="button" class="filter-chip ${ui.stockFilter === 'out' ? 'active' : ''}" data-demo-stock-filter="out">Sin stock (${summary.outCount})</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Ingrediente y platos vinculados</th><th>Actual</th><th>Mínimo</th><th>Estado</th><th>Ajuste</th></tr></thead>
            <tbody>${tableRows || '<tr><td colspan="5"><div class="empty">No hay insumos en este filtro.</div></td></tr>'}</tbody>
          </table>
        </div>
      </section>
    </div>`;
}

function renderKitchenOrders(state, role, path) {
  const cooks = state.team.filter(t => t.role === 'cook' || t.role === 'chef');
  const activeOrders = state.orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
  const filtered = role === 'cook'
    ? activeOrders.filter(o => o.items.some(i => i.assigned_to === 'u-cook-1' || i.assigned_to === null))
    : path === '/preview/salon'
      ? activeOrders.filter(o => o.channel === 'dine_in')
      : activeOrders;

  const cards = filtered.map(order => {
    const channelLabel = order.channel === 'delivery' ? 'Delivery' : `Mesa ${h(order.table)}`;
    const elapsed = elapsedMinutes(order.created_at);
    const hasDelay = order.items.some(i => !i.delivered && i.delay_minutes > 0);
    const maxItemEta = Math.max(...order.items.filter(i => !i.delivered).map(i => (i.eta_minutes || 10) + (i.delay_minutes || 0)), 0);
    const remaining = order.status === 'ready' ? 0 : Math.max(0, maxItemEta - elapsed);

    const itemsHtml = order.items.map(oi => {
      const dish = state.menu.find(m => m.id === oi.menu_item_id);
      const assignee = cooks.find(c => c.id === oi.assigned_to)?.name || '';
      const controls = path === '/preview/cocina' && !oi.delivered
        ? role === 'chef'
          ? `<div class="ticket-item-controls">
               <select aria-label="Asignar plato" data-demo-assign="${order.id}:${oi.id}">
                 <option value="">Sin asignar</option>
                 ${cooks.map(c => `<option value="${h(c.id)}" ${c.id === oi.assigned_to ? 'selected' : ''}>${h(c.name)}</option>`).join('')}
               </select>
               ${oi.delay_minutes > 0 ? `<button class="button secondary xs" type="button" data-demo-delay="${order.id}:${oi.id}" data-delta="-5">−5m</button>` : ''}
               <button class="button secondary xs" type="button" data-demo-delay="${order.id}:${oi.id}" data-delta="5">+5m</button>
               <button class="button xs" type="button" data-demo-action="item-done" data-order="${order.id}" data-item="${oi.id}">Listo</button>
             </div>`
          : `<div class="ticket-item-controls"><button class="button xs" type="button" data-demo-action="item-done" data-order="${order.id}" data-item="${oi.id}">Marcar listo</button></div>`
        : oi.delivered ? `<span class="status ready">Terminado</span>` : '';

      return `<div class="ticket-item ${oi.delivered ? 'done' : ''}">
        <div style="flex:1;min-width:200px">
          <div class="ticket-item-name">${h(oi.qty)} × ${h(oi.name)}${oi.flavors?.length ? ` <span class="muted">(${h(oi.flavors.join(', '))})</span>` : ''}</div>
          <div class="ticket-item-details">
            <span class="meta-pill time" style="margin-right:4px">${iconClock()} ${dish?.prep_estimated ? 'Prep. aprox.' : 'Prep.'} ${h(dish?.prep_minutes || oi.eta_minutes || 10)} min</span>
            ${oi.delay_minutes ? `<span class="meta-pill queue" style="margin-right:4px">Demora +${h(oi.delay_minutes)} min</span>` : ''}
            ${assignee ? `<span class="meta-pill" style="margin-right:4px">${h(assignee)}</span>` : ''}
            ${dish?.ingredients ? `<div style="margin-top:4px"><strong>Ingredientes:</strong> ${h(dish.ingredients)}</div>` : ''}
            ${dish?.allergens ? `<div style="margin-top:3px"><span class="meta-pill allergen">Alérgenos: ${h(dish.allergens)}</span></div>` : ''}
          </div>
        </div>
        ${controls}
      </div>`;
    }).join('');

    const footerActions = [];
    if (path === '/preview/cocina' && role === 'chef') {
      if (order.status === 'new') footerActions.push(`<button class="button small" type="button" data-demo-action="order-status" data-id="${order.id}" data-status="preparing">Empezar preparación</button>`);
      if (order.status === 'new' || order.status === 'preparing') footerActions.push(`<button class="button secondary small" type="button" data-demo-action="auto-assign">Auto-asignar platos</button>`);
      footerActions.push(`<button class="button danger small" type="button" data-demo-action="cancel-order" data-id="${order.id}">Cancelar (devuelve stock)</button>`);
    }
    if (path === '/preview/admin' && order.status === 'new') {
      footerActions.push(`<button class="button small" type="button" data-demo-action="order-status" data-id="${order.id}" data-status="preparing">Pasar a cocina</button>`);
    }
    if ((path === '/preview/admin' || path === '/preview/salon') && order.status === 'ready' && order.channel === 'dine_in') {
      footerActions.push(`<button class="button small" type="button" data-demo-action="order-status" data-id="${order.id}" data-status="delivered">Marcar entregado</button>`);
    }

    return `<article class="order-card ${hasDelay ? 'is-delayed' : order.status === 'ready' ? 'is-ready' : ''}">
      <div class="order-row">
        <div>
          <h3>${channelLabel} · #${h(order.id)}</h3>
          <span class="muted" style="font-size:13px">Hace ${elapsed} min${order.status === 'ready' ? ' · Listo para retirar' : remaining > 0 ? ` · Restan ~${remaining} min` : ' · Prioridad'}</span>
        </div>
        <span class="status ${h(order.status)}">${h(statusLabel(order.status))}</span>
      </div>
      <div style="margin-top:8px">${itemsHtml}</div>
      ${order.delivery_info ? `<div class="notice" style="margin-top:10px;font-size:13px"><strong>${h(order.delivery_info.customer_name)}</strong> · ${h(order.delivery_info.phone)} · ${h(order.delivery_info.address)} (${formatMoney(order.delivery_info.total, state.restaurant.currency)})</div>` : ''}
      ${footerActions.length ? `<div class="panel-actions" style="margin-top:12px">${footerActions.join('')}</div>` : ''}
    </article>`;
  }).join('');

  return `${path === '/preview/salon' ? '' : renderLowStockBanner(state.stock, `<a class="button secondary xs" href="${path}?tab=stock" data-link>Ver stock</a>`)}
    <div class="order-list">${cards || '<div class="empty">No hay comandas activas. Probá hacer un pedido desde la vista de Cliente.</div>'}</div>`;
}

function renderAdminMenu(state) {
  const rows = state.menu.map(item => {
    const portions = demoPortions(state, item);
    const out = !item.available || (portions !== null && portions <= 0);
    const low = !out && portions !== null && portions <= 5;
    return `<tr>
      <td>
        <strong>${h(item.name)}</strong><br>
        <span class="muted" style="font-size:12px">${h(item.category)} · ${h(item.prep_minutes)} min aprox.</span>
      </td>
      <td>${formatMoney(item.price, state.restaurant.currency)}</td>
      <td><span class="status ${!item.available ? 'cancelled' : 'ready'}">${item.available ? 'En carta' : 'Pausado'}</span></td>
      <td><button class="button secondary xs" type="button" data-demo-action="toggle-dish" data-id="${h(item.id)}">${item.available ? 'Pausar' : 'Activar'}</button></td>
    </tr>`;
  }).join('');

  return `<div class="content-grid wide-left">
    <section class="panel-card">
      <h2>Carta y precios (${state.menu.length} productos)</h2>
      <p style="font-size:13.5px">Precios tomados de la carta pública. Los tiempos son estimaciones; inventario y recetas se configuran por separado.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Producto y preparación estimada</th><th>Precio</th><th>Disponibilidad</th><th>Acción</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
    <section class="panel-card">
      <h2>Agregar plato a la demo</h2>
      <form class="form-grid" data-demo-form="menu-add">
        <div class="field full"><label>Nombre</label><input name="name" required placeholder="Ej. Tarta de espinaca y brie"></div>
        <div class="field"><label>Categoría</label><input name="category" required value="Principales al Horno"></div>
        <div class="field"><label>Precio (ARS)</label><input name="price" type="number" min="0" step="100" value="8500" required></div>
        <div class="field"><label>Preparación (min)</label><input name="prep_minutes" type="number" min="1" value="12" required></div>
        <div class="field"><label>Tanda simultánea</label><input name="batch_size" type="number" min="1" value="4" required></div>
        <div class="field full"><label>Ingredientes</label><input name="ingredients" required placeholder="Espinaca, queso brie, masa madre…"></div>
        <div class="field full"><label>Descripción</label><textarea name="description" placeholder="Breve descripción para la carta del cliente"></textarea></div>
        <button class="button field full" type="submit">Publicar en la carta</button>
      </form>
    </section>
  </div>`;
}

export async function renderPreview(path, requestedRole = '', requestedTab = '') {
  const state = loadDemoState();
  if (path === 'cliente') return renderClientPreview(state, 'table');
  if (path === 'delivery') return renderClientPreview(state, 'delivery');

  const role = path === 'cocina' && requestedRole === 'cook' ? 'cook' : path === 'cocina' ? 'chef' : path === 'admin' ? 'owner' : path === 'salon' ? 'waiter' : 'driver';
  const nav = {
    admin: [['orders', 'Pedidos'], ['menu', 'Menú y recetas'], ['stock', 'Stock'], ['tables', 'Mesas y QR'], ['team', 'Equipo'], ['reviews', 'Opiniones'], ['stats', 'Estadísticas']],
    cocina: [['orders', 'Comandas'], ['stock', 'Stock'], ['reviews', 'Opiniones'], ...(role === 'chef' ? [['stats', 'Estadísticas']] : [])],
    salon: [['orders', 'Pedidos de mesa'], ['cash', 'Cobros']],
    reparto: [['orders', 'Entregas']],
  };
  const allowedTabs = nav[path].map(([id]) => id);
  const tab = allowedTabs.includes(requestedTab) ? requestedTab : 'orders';
  const summary = computeStockSummary(state.stock);
  const titles = { admin: 'Administración', cocina: role === 'cook' ? 'Ayudante de cocina' : 'Cocina', salon: 'Salón', reparto: 'Reparto' };
  const tabLabels = { orders: path === 'cocina' ? 'Comandas activas' : path === 'reparto' ? 'Entregas' : 'Pedidos', menu: 'Menú y precios', stock: 'Control de stock', tables: 'Mesas y códigos QR', team: 'Equipo y roles', reviews: 'Opiniones', stats: 'Estadísticas', cash: 'Avisos de efectivo' };

  document.title = `${titles[path]} · Paneto (Demo)`;

  let body = '';
  if (tab === 'stock') {
    body = renderStockView(state, path === 'admin' || role === 'chef');
  } else if (path === 'admin' && tab === 'menu') {
    body = renderAdminMenu(state);
  } else if (path === 'admin' && tab === 'tables') {
    const cards = await Promise.all([1, 2, 3, 4, 5, 6].map(async num => {
      const url = `${location.origin}/preview/cliente`;
      const img = await QRCode.toDataURL(url, { width: 180, margin: 1, color: { dark: '#20221d', light: '#ffffff' } });
      return `<article class="panel-card table-qr"><img src="${img}" alt="QR demo mesa ${num}"><h2>Mesa ${num}</h2><a href="/preview/cliente" data-link>Abrir carta de esta mesa</a></article>`;
    }));
    body = `<div class="notice" style="margin-bottom:16px">En producción, cada mesa tiene un token único para que el cliente pida solo en su mesa.</div><div class="table-qr-grid">${cards.join('')}</div>`;
  } else if (path === 'admin' && tab === 'team') {
    body = `<section class="panel-card"><h2>Equipo configurado</h2><div class="table-wrap"><table><thead><tr><th>Persona</th><th>Rol</th></tr></thead><tbody>${state.team.map(t => `<tr><td><strong>${h(t.name)}</strong></td><td>${h(roleLabel(t.role))}</td></tr>`).join('')}</tbody></table></div></section>`;
  } else if (tab === 'reviews') {
    body = `<section class="panel-card"><h2>Opiniones recientes de clientes</h2>${state.reviews.map(r => `<article class="review"><div class="order-row"><strong>${h(r.dish)}</strong><span class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span></div><p style="margin:6px 0 2px">${h(r.comment)}</p><small class="muted">${h(r.date)}</small></article>`).join('')}</section>`;
  } else if (tab === 'stats') {
    const revenue = state.orders.filter(o => o.status !== 'cancelled').reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.qty * i.unit_price, 0), 0);
    body = `<div class="metric-grid">
      <div class="metric"><span>Pedidos en demo</span><b>${state.orders.length}</b></div>
      <div class="metric"><span>Facturación estimada</span><b style="font-size:21px">${formatMoney(revenue, state.restaurant.currency)}</b></div>
      <div class="metric warn"><span>Insumos bajos</span><b>${summary.alertItems.length}</b></div>
      <div class="metric"><span>Platos en carta</span><b>${state.menu.length}</b></div>
    </div>
    <section class="panel-card"><h2>Actividad por canal</h2><p>Salón QR: ${state.orders.filter(o => o.channel === 'dine_in').length} pedidos · Delivery directo: ${state.orders.filter(o => o.channel === 'delivery').length} pedidos.</p></section>`;
  } else if (path === 'salon' && tab === 'cash') {
    body = `<section class="panel-card"><h2>Avisos de efectivo</h2><div class="order-list">${state.cashRequests.map(c => `<article class="order-card"><div class="order-row"><strong>Mesa ${h(c.table)}</strong><b>${formatMoney(c.total_due, state.restaurant.currency)}</b></div><p style="margin:6px 0 10px">Recibe ${formatMoney(c.cash_given, state.restaurant.currency)} · llevar vuelto ${formatMoney(c.change_due, state.restaurant.currency)}</p><button class="button small" type="button" data-demo-action="close-cash" data-id="${h(c.id)}">Confirmar cobro</button></article>`).join('') || '<div class="empty">No hay cobros pendientes.</div>'}</div></section>`;
  } else if (path === 'reparto') {
    const ready = state.orders.filter(o => o.channel === 'delivery' && o.status === 'ready');
    const mine = state.orders.filter(o => o.channel === 'delivery' && o.status === 'on_the_way');
    body = `<div class="content-grid">
      <section class="panel-card"><h2>Listos para retirar (${ready.length})</h2><div class="order-list">${ready.map(o => `<article class="order-card"><div class="order-row"><h3>Pedido #${o.id}</h3><span class="status ready">Listo</span></div><p class="muted" style="margin:6px 0">La dirección se revela al retirar el pedido.</p><p><strong>Cobrar:</strong> ${formatMoney(o.delivery_info?.total || 0, state.restaurant.currency)}</p><button class="button small" type="button" data-demo-action="order-status" data-id="${o.id}" data-status="on_the_way">Retirar pedido</button></article>`).join('') || '<div class="empty">No hay entregas listas.</div>'}</div></section>
      <section class="panel-card"><h2>En camino (${mine.length})</h2><div class="order-list">${mine.map(o => `<article class="order-card"><div class="order-row"><h3>Pedido #${o.id}</h3><span class="status on_the_way">En camino</span></div><p><strong>${h(o.delivery_info?.customer_name)}</strong> · ${h(o.delivery_info?.address)}</p><button class="button small" type="button" data-demo-action="order-status" data-id="${o.id}" data-status="delivered">Marcar entregado</button></article>`).join('') || '<div class="empty">No tienes entregas en curso.</div>'}</div></section>
    </div>`;
  } else {
    const activeCount = state.orders.filter(o => !['delivered', 'cancelled'].includes(o.status)).length;
    const prepCount = state.orders.filter(o => o.status === 'preparing').length;
    const readyCount = state.orders.filter(o => o.status === 'ready').length;
    body = `${path === 'admin' || path === 'cocina' ? `<div class="metric-grid">
        <div class="metric"><span>Comandas activas</span><b>${activeCount}</b></div>
        <div class="metric"><span>En preparación</span><b>${prepCount}</b></div>
        <div class="metric"><span>Listos para entregar</span><b>${readyCount}</b></div>
        <div class="metric ${summary.alertItems.length ? 'warn' : ''}"><span>Insumos bajos</span><b>${summary.alertItems.length}</b></div>
      </div>` : ''}
      ${renderKitchenOrders(state, role, `/${path === 'admin' ? 'preview/admin' : path === 'salon' ? 'preview/salon' : 'preview/cocina'}`)}`;
  }

  const sidebarLinks = nav[path].map(([id, label]) => {
    const badge = id === 'stock' && summary.alertItems.length
      ? `<span class="side-badge">${summary.alertItems.length}</span>`
      : id === 'orders' && state.orders.filter(o => !['delivered', 'cancelled'].includes(o.status)).length
        ? `<span class="side-badge green">${state.orders.filter(o => !['delivered', 'cancelled'].includes(o.status)).length}</span>`
        : '';
    return `<a class="side-link ${tab === id ? 'active' : ''}" data-link href="/preview/${path}?tab=${id}${path === 'cocina' ? `&role=${role}` : ''}"><span>${label}</span>${badge}</a>`;
  }).join('');

  const roleSwitch = path === 'cocina'
    ? `<div class="preview-role-switch">
         <a class="button secondary xs" data-link href="/preview/cocina?role=chef&tab=${tab}">Vista Jefe</a>
         <a class="button secondary xs" data-link href="/preview/cocina?role=cook&tab=${tab}">Vista Ayudante</a>
       </div>`
    : '';

  return `<div class="preview-shell">
    ${demoTopBar(`/preview/${path}`)}
    <div class="panel-wrap">
      <aside class="sidebar">
        <div class="mobile-brand"><a class="brand" data-link href="/"><span class="brand-mark">p</span>paneto</a><a class="button secondary xs" data-link href="/preview/cliente">Ver carta</a></div>
        <a class="brand" data-link href="/"><span class="brand-mark">p</span>paneto</a>
        <div class="side-label">${h(state.restaurant.name)} · ${h(titles[path])}</div>
        <nav class="side-nav" aria-label="Secciones de ${h(titles[path])}">${sidebarLinks}</nav>
        ${roleSwitch}
        <div class="side-bottom">
          <div class="profile"><strong>${role === 'chef' ? 'Lucía Fernández' : role === 'cook' ? 'Tomás Ríos' : role === 'waiter' ? 'Valentina Paz' : role === 'driver' ? 'Nicolás Vera' : 'Dueño Paneto'}</strong>${h(roleLabel(role))}<span class="preview-small">Sesión de demostración</span></div>
          <a class="button secondary small" style="width:100%;margin-top:10px" data-link href="/login">Acceso real (Supabase)</a>
        </div>
      </aside>
      <main class="panel-main">
        <header class="panel-top">
          <div><span class="eyebrow">${h(titles[path])} · Demo</span><h1>${h(tabLabels[tab] || titles[path])}</h1><p>Cada cambio en pedidos o stock se refleja al instante en toda la demostración.</p></div>
          <div class="panel-actions">
            ${path === 'cocina' && role === 'chef' && tab === 'orders' ? `<button class="button secondary small" type="button" data-demo-action="auto-assign">Auto-asignar platos</button>` : ''}
            <a class="button small" data-link href="/preview/cliente">+ Probar pedido cliente</a>
          </div>
        </header>
        ${body}
        <p class="preview-footnote">Demostración interactiva de Paneto · No modifica datos en Supabase</p>
      </main>
    </div>
  </div>`;
}

export function handlePreviewClick(event, rerender) {
  const path = location.pathname;
  if (!path.startsWith('/preview/')) return false;

  const state = loadDemoState();

  const openDish = event.target.closest('[data-open-dish]');
  if (openDish) {
    const id = openDish.dataset.openDish;
    const item = demoMenuPayload(state).items.find(i => i.id === id);
    if (!item) return true;
    document.querySelector('#dish-detail-dialog')?.remove();
    const cartEntry = ui.cart[id] || { qty: 0, flavors: '' };
    document.body.insertAdjacentHTML('beforeend', renderDishDetailDialog(item, {
      currency: state.restaurant.currency,
      canOrder: true,
      qty: cartEntry.qty,
      flavors: state.flavors,
      flavorsText: cartEntry.flavors,
      addAttr: 'data-demo-modal-add',
    }));
    const dlg = document.querySelector('#dish-detail-dialog');
    dlg.showModal();
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    return true;
  }

  const pickFlavor = event.target.closest('[data-pick-flavor]');
  if (pickFlavor) {
    const input = document.querySelector('[data-modal-flavors]');
    const bowls = Number(pickFlavor.closest('[data-bowls]')?.dataset.bowls || 2);
    if (input) {
      const current = input.value.split(/\s*\+\s*/).map(s => s.trim()).filter(Boolean);
      const val = pickFlavor.dataset.pickFlavor;
      if (current.length < bowls) current.push(val);
      else current[current.length - 1] = val;
      input.value = current.join(' + ');
      pickFlavor.classList.add('selected');
    }
    return true;
  }

  const modalAdd = event.target.closest('[data-demo-modal-add]');
  if (modalAdd) {
    const id = modalAdd.dataset.demoModalAdd;
    const item = demoMenuPayload(state).items.find(i => i.id === id);
    if (!item) return true;
    const entry = ui.cart[id] || { qty: 0, flavors: '' };
    const maxQty = typeof item.portions === 'number' ? item.portions : 50;
    if (entry.qty >= maxQty) { showToast(`Solo quedan ${maxQty} porciones de ${item.name}`, true); return true; }
    const flavorInput = document.querySelector('[data-modal-flavors]');
    if (item.bowls) {
      const val = flavorInput?.value?.trim();
      if (!val) { showToast(`Elegí ${item.bowls} sabores antes de agregar`, true); return true; }
      entry.flavors = entry.flavors ? `${entry.flavors}, ${val}` : val;
    }
    entry.qty += 1;
    ui.cart[id] = entry;
    ui.latestOrder = null;
    document.querySelector('#dish-detail-dialog')?.close();
    showToast(`Agregado: ${item.name}`);
    rerender();
    return true;
  }

  const closeModal = event.target.closest('[data-close-modal]');
  if (closeModal) { closeModal.closest('dialog')?.close(); return true; }

  const cartBtn = event.target.closest('[data-demo-cart]');
  if (cartBtn) {
    const id = cartBtn.dataset.demoCart;
    const delta = Number(cartBtn.dataset.delta);
    const item = demoMenuPayload(state).items.find(i => i.id === id);
    if (!item) return true;
    const entry = ui.cart[id] || { qty: 0, flavors: '' };
    const maxQty = typeof item.portions === 'number' ? item.portions : 50;
    const next = Math.max(0, Math.min(maxQty, entry.qty + delta));
    if (delta > 0 && next === entry.qty) { showToast(`Stock máximo alcanzado (${maxQty} disp.)`, true); return true; }
    entry.qty = next;
    if (next === 0) delete ui.cart[id]; else ui.cart[id] = entry;
    ui.latestOrder = null;
    rerender();
    return true;
  }

  const catBtn = event.target.closest('[data-menu-category]');
  if (catBtn) { ui.activeCategory = catBtn.dataset.menuCategory; rerender(); return true; }

  const filterBtn = event.target.closest('[data-menu-filter]');
  if (filterBtn) {
    if (filterBtn.dataset.menuFilter === 'fast') ui.fastOnly = !ui.fastOnly;
    if (filterBtn.dataset.menuFilter === 'instock') ui.inStockOnly = !ui.inStockOnly;
    rerender();
    return true;
  }

  const stockFilter = event.target.closest('[data-demo-stock-filter]');
  if (stockFilter) { ui.stockFilter = stockFilter.dataset.demoStockFilter; rerender(); return true; }

  const stockBtn = event.target.closest('[data-demo-stock]');
  if (stockBtn) {
    adjustDemoStock(state, stockBtn.dataset.demoStock, Number(stockBtn.dataset.delta));
    showToast('Stock actualizado');
    rerender();
    return true;
  }

  const delayBtn = event.target.closest('[data-demo-delay]');
  if (delayBtn) {
    const [oid, iid] = delayBtn.dataset.demoDelay.split(':').map(Number);
    const item = state.orders.find(o => o.id === oid)?.items.find(i => i.id === iid);
    if (item) {
      item.delay_minutes = Math.max(0, (item.delay_minutes || 0) + Number(delayBtn.dataset.delta));
      saveDemoState(state);
      showToast(`Demora ajustada (${item.delay_minutes} min)`);
      rerender();
    }
    return true;
  }

  const act = event.target.closest('[data-demo-action]');
  if (!act) return false;
  const action = act.dataset.demoAction;

  if (action === 'reset') {
    resetDemoState();
    ui.cart = {}; ui.latestOrder = null; ui.search = ''; ui.activeCategory = 'all'; ui.fastOnly = false; ui.inStockOnly = false;
    showToast('Demostración reiniciada');
    rerender();
  } else if (action === 'clear-filters') {
    ui.search = ''; ui.activeCategory = 'all'; ui.fastOnly = false; ui.inStockOnly = false;
    rerender();
  } else if (action === 'checkout') {
    const mode = act.dataset.mode || 'table';
    const items = demoMenuPayload(state).items;
    const chosen = Object.entries(ui.cart).filter(([, c]) => c.qty > 0);
    if (!chosen.length) { showToast('Agrega al menos un plato', true); return true; }
    const subtotal = chosen.reduce((s, [id, c]) => s + Number(items.find(i => i.id === id)?.price || 0) * c.qty, 0);
    const fee = mode === 'delivery' ? state.restaurant.delivery_fee : 0;
    const total = subtotal + fee;
    document.querySelector('#demo-checkout-dialog')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<dialog id="demo-checkout-dialog">
      <div class="modal-card" style="padding:24px">
        <button class="modal-close" type="button" data-close-modal aria-label="Cerrar">×</button>
        <span class="eyebrow">${mode === 'delivery' ? 'Delivery directo · Demo' : `Mesa ${state.table} · Demo`}</span>
        <h2 style="margin:4px 0 12px">Confirmar pedido</h2>
        <div class="order-items" style="border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-bottom:12px">
          ${chosen.map(([id, c]) => {
            const p = items.find(i => i.id === id);
            return `<div class="order-row" style="padding:4px 0"><span>${c.qty} × ${h(p?.name)}</span><strong>${formatMoney((p?.price || 0) * c.qty, state.restaurant.currency)}</strong></div>`;
          }).join('')}
        </div>
        <div class="order-row" style="margin-bottom:14px"><strong>Total${fee ? ' (incl. envío)' : ''}</strong><strong>${formatMoney(total, state.restaurant.currency)}</strong></div>
        <form data-demo-form="checkout" data-mode="${mode}" class="form-grid">
          ${mode === 'delivery' ? `
            <div class="field full"><label>Nombre</label><input name="name" required value="Sofía Demo"></div>
            <div class="field"><label>Teléfono</label><input name="phone" required value="11 5555-2345"></div>
            <div class="field"><label>Dirección</label><input name="address" required value="Av. Córdoba 1450"></div>
            <div class="field full"><label>¿Con cuánto pagás?</label><input name="cash" type="number" min="${total}" value="${total}" required></div>
          ` : `<div class="notice field full">Al confirmar, el pedido aparece en Cocina. El inventario de esta carta todavía no está configurado.</div>`}
          <button class="button field full" type="submit">Confirmar pedido ahora</button>
        </form>
      </div>
    </dialog>`);
    const dlg = document.querySelector('#demo-checkout-dialog');
    dlg.showModal();
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
  } else if (action === 'cancel-order') {
    const order = state.orders.find(o => o.id === Number(act.dataset.id));
    const hadTrackedStock = order?.items.some(item => item.stock_used?.length);
    cancelDemoOrder(state, act.dataset.id);
    showToast(hadTrackedStock ? 'Pedido cancelado y stock restaurado' : 'Pedido cancelado');
    rerender();
  } else if (action === 'order-status') {
    const order = state.orders.find(o => o.id === Number(act.dataset.id));
    if (order) {
      order.status = act.dataset.status;
      if (order.status === 'preparing') order.started_at = new Date().toISOString();
      if (order.status === 'delivered') { order.paid = true; order.items.forEach(i => { i.delivered = true; }); }
      saveDemoState(state);
      showToast(`Pedido #${order.id}: ${statusLabel(order.status)}`);
      rerender();
    }
  } else if (action === 'item-done') {
    const order = state.orders.find(o => o.id === Number(act.dataset.order));
    const item = order?.items.find(i => i.id === Number(act.dataset.item));
    if (item) {
      item.delivered = true;
      if (order.items.every(i => i.delivered) && ['new', 'preparing'].includes(order.status)) order.status = 'ready';
      saveDemoState(state);
      showToast(`${item.name} listo`);
      rerender();
    }
  } else if (action === 'auto-assign') {
    const cooks = state.team.filter(t => t.role === 'cook');
    let count = 0;
    for (const o of state.orders.filter(x => ['new', 'preparing'].includes(x.status))) {
      for (const oi of o.items) {
        if (!oi.delivered && !oi.assigned_to && cooks.length) {
          oi.assigned_to = cooks[count % cooks.length].id;
          count++;
        }
      }
    }
    saveDemoState(state);
    showToast(count ? `${count} plato(s) asignados` : 'Todos los platos ya estaban asignados');
    rerender();
  } else if (action === 'edit-stock') {
    const st = state.stock.find(s => s.id === act.dataset.id);
    if (!st) return true;
    document.querySelector('#demo-stock-dialog')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<dialog id="demo-stock-dialog">
      <div class="modal-card" style="padding:24px">
        <button class="modal-close" type="button" data-close-modal aria-label="Cerrar">×</button>
        <span class="eyebrow">Ajuste de stock</span>
        <h2 style="margin:4px 0 14px">${h(st.name)}</h2>
        <form data-demo-form="edit-stock" data-id="${h(st.id)}" class="form-grid">
          <div class="field"><label>Cantidad actual (${h(st.unit)})</label><input name="qty" type="number" min="0" step="0.001" value="${h(st.qty)}" required></div>
          <div class="field"><label>Alerta mínimo (${h(st.unit)})</label><input name="min_qty" type="number" min="0" step="0.001" value="${h(st.min_qty)}" required></div>
          <button class="button field full" type="submit">Guardar stock</button>
        </form>
      </div>
    </dialog>`);
    const dlg = document.querySelector('#demo-stock-dialog');
    dlg.showModal();
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
  } else if (action === 'toggle-dish') {
    const dish = state.menu.find(m => m.id === act.dataset.id);
    if (dish) { dish.available = !dish.available; saveDemoState(state); rerender(); }
  } else if (action === 'close-cash') {
    state.cashRequests = state.cashRequests.filter(c => c.id !== act.dataset.id);
    saveDemoState(state);
    showToast('Cobro confirmado');
    rerender();
  }
  return true;
}

export function handlePreviewChange(event, rerender) {
  if (!location.pathname.startsWith('/preview/')) return false;
  const assign = event.target.dataset.demoAssign;
  if (!assign) return false;
  const state = loadDemoState();
  const [oid, iid] = assign.split(':').map(Number);
  const item = state.orders.find(o => o.id === oid)?.items.find(i => i.id === iid);
  if (item) {
    item.assigned_to = event.target.value || null;
    saveDemoState(state);
    showToast('Asignación actualizada');
    rerender();
  }
  return true;
}

export function handlePreviewInput(event, rerender) {
  if (!location.pathname.startsWith('/preview/')) return false;
  if (event.target.matches('[data-menu-search]')) {
    ui.search = event.target.value;
    rerender();
    const input = document.querySelector('[data-menu-search]');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    return true;
  }
  return false;
}

export function handlePreviewSubmit(event, rerender) {
  const form = event.target.closest('form[data-demo-form]');
  if (!form) return false;
  event.preventDefault();
  const state = loadDemoState();
  const values = Object.fromEntries(new FormData(form));
  const kind = form.dataset.demoForm;

  try {
    if (kind === 'checkout') {
      const mode = form.dataset.mode || 'table';
      const selections = Object.entries(ui.cart).filter(([, c]) => c.qty > 0).map(([id, c]) => {
        const product = state.menu.find(m => m.id === id);
        return {
          item_id: id,
          qty: c.qty,
          flavors: product?.bowls ? (c.flavors ? c.flavors.split(',').map(x => x.trim()).filter(Boolean) : Array.from({ length: c.qty }, () => state.flavors.slice(0, product.bowls).join(' + '))) : [],
        };
      });
      const order = placeDemoOrder(state, { channel: mode === 'delivery' ? 'delivery' : 'dine_in', selections, customer: values });
      ui.cart = {};
      ui.latestOrder = order;
      form.closest('dialog')?.close();
      showToast(`Pedido #${order.id} enviado a cocina`);
      rerender();
    } else if (kind === 'stock-add') {
      state.stock.push({
        id: `st-${Date.now()}`,
        name: values.name.trim(),
        unit: values.unit,
        qty: Number(values.qty || 0),
        min_qty: Number(values.min_qty || 0),
      });
      saveDemoState(state);
      showToast('Insumo agregado');
      rerender();
    } else if (kind === 'edit-stock') {
      setDemoStock(state, form.dataset.id, values.qty, values.min_qty);
      form.closest('dialog')?.close();
      showToast('Stock guardado');
      rerender();
    } else if (kind === 'menu-add') {
      state.menu.unshift({
        id: `mi-${Date.now()}`,
        category: values.category.trim(),
        name: values.name.trim(),
        price: Number(values.price || 0),
        prep_minutes: Number(values.prep_minutes || 10),
        batch_size: Number(values.batch_size || 4),
        ingredients: values.ingredients.trim(),
        description: values.description.trim(),
        allergens: null,
        image_url: null,
        available: true,
        bowls: null,
        recipe: [],
      });
      saveDemoState(state);
      showToast('Plato publicado en la carta');
      rerender();
    }
  } catch (error) {
    showToast(error.message || 'No se pudo completar', true);
  }
  return true;
}
