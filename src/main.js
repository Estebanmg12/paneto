import QRCode from 'qrcode';
import { panelTabLabel, panelTabs, roleRoute, routeRoles } from './auth/roles.js';
import { getSignedInStaff, signInStaff, signOutStaff } from './auth/staff-auth.js';
import {
  computeStockSummary,
  elapsedMinutes,
  filterMenuItems,
  formatMoney,
  h as e,
  iconClock,
  renderCartBar,
  renderDishCard,
  renderDishDetailDialog,
  renderLowStockBanner,
  renderMenuControls,
} from './components/menu-ui.js';
import { supabase, supabaseConfigError } from './lib/supabase.js';
import { panettoProductImage } from './panetto-catalog.js';
import {
  handlePreviewChange,
  handlePreviewClick,
  handlePreviewInput,
  handlePreviewSubmit,
  renderPreview,
} from './previews.js';
import './styles.css';

const app = document.querySelector('#app');

const state = {
  cart: {},
  menu: null,
  memberships: [],
  profile: null,
  restaurant: null,
  panelTab: 'orders',
  busy: false,
  latestOrder: null,
  tableCash: null,
  menuSearch: '',
  menuCategory: 'all',
  menuFastOnly: false,
  menuInStockOnly: false,
  stockFilter: 'all',
};

let channel = null;
let poller = null;
let realtimePoller = null;
let realtimeUnavailable = false;
let activePath = null;

const cash = (value, currency = 'ARS') => formatMoney(value, currency);
const statusLabel = status => ({
  awaiting_payment: 'Esperando pago',
  new: 'Recibido',
  preparing: 'En preparación',
  ready: 'Listo',
  on_the_way: 'En camino',
  delivered: 'Entregado',
  cancelled: 'Cancelado',
}[status] || status || 'Sin estado');
const roleLabel = role => ({
  owner: 'Dueño',
  chef: 'Jefe de cocina',
  cook: 'Ayudante de cocina',
  waiter: 'Camarero',
  driver: 'Repartidor',
}[role] || role);

const route = () => window.location.pathname.replace(/\/$/, '') || '/';
const slug = text => String(text || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
const marketingShareImage = 'https://paneto.appstudiodev.workers.dev/images/paneto-social-preview.jpg';
const rpc = async (name, args) => {
  if (!supabase) throw new Error('Esta función requiere una conexión real a Supabase.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
};
const fmtError = error => e(error?.message || 'No se pudo completar la operación. Intenta otra vez.');
const go = (to, replace = false) => {
  if (replace) history.replaceState({}, '', to); else history.pushState({}, '', to);
  window.scrollTo(0, 0);
  renderRoute();
};

function seo(title, description, image) {
  document.title = title;
  document.getElementById('restaurant-jsonld')?.remove();
  const put = (attribute, key, content) => {
    let node = document.head.querySelector(`meta[${attribute}="${key}"]`);
    if (!node) { node = document.createElement('meta'); node.setAttribute(attribute, key); document.head.append(node); }
    node.content = content;
  };
  put('name', 'description', description);
  put('property', 'og:title', title);
  put('property', 'og:description', description);
  put('property', 'og:url', `${location.origin}${route()}`);
  put('name', 'twitter:card', image ? 'summary_large_image' : 'summary');
  put('name', 'twitter:title', title);
  put('name', 'twitter:description', description);
  const privateRoute = ['/login', '/admin', '/cocina', '/salon', '/reparto'].includes(route()) || route().startsWith('/preview/') || route().startsWith('/m/') || route().startsWith('/seguimiento/');
  put('name', 'robots', privateRoute ? 'noindex,nofollow' : 'index,follow');
  for (const [attribute, key] of [['property', 'og:image'], ['name', 'twitter:image']]) {
    if (image) put(attribute, key, image);
    else document.head.querySelector(`meta[${attribute}="${key}"]`)?.remove();
  }
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
  canonical.href = `${location.origin}${route()}`;
}

function markBusy(button, busy, label) {
  if (!button) return;
  button.disabled = busy;
  if (busy) { button.dataset.label = button.textContent; button.textContent = label || 'Guardando…'; }
  else if (button.dataset.label) { button.textContent = button.dataset.label; delete button.dataset.label; }
}

function marketing() {
  seo('Paneto · Sistema de gestión para restaurantes', 'Explora una demo de carta, pedidos, cocina y administración para restaurantes.', marketingShareImage);
  app.innerHTML = `
    <header class="shell site-nav">
      <a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a>
      <nav class="nav-links">
        <a href="#funciones">Funciones</a>
        <a href="#carta">Carta</a>
        <a href="/preview/cocina" data-link>Ver cocina</a>
        <a class="button secondary small" href="/login" data-link>Acceso del personal</a>
      </nav>
    </header>
    <main class="shell">
      <section class="hero">
        <div>
          <span class="eyebrow">Demo interactiva para restaurantes</span>
          <h1>Explorá cómo fluye un pedido.</h1>
          <p class="hero-copy">Probá una carta basada en información pública de Panetto y seguí pedidos ficticios por los paneles de cocina y administración. La demo no está conectada a Fudo ni a la operación real de Panetto.</p>
          <div class="hero-actions">
            <a class="button" href="/preview/cliente" data-link>Probar demo de carta</a>
            <a class="button secondary" href="/preview/cocina" data-link>Ver demo de cocina</a>
            <a class="button ghost" href="/preview/admin" data-link>Abrir administración demo</a>
          </div>
        </div>
        <div class="hero-art" aria-label="Vista de demostración de pedidos y cocina">
          <img class="hero-art-img" src="${panettoProductImage(247)}" alt="Pizza Amalfi de Panetto Pizzeria">
          <div class="order-board">
            <div class="board-head">Comanda de ejemplo · Cocina <span>Pedido demo</span></div>
            <div class="ticket"><div class="ticket-no">M08</div><div><b>Pizza Napoletana</b><small>Mesa · 2 unidades · ejemplo</small></div><span class="ticket-eta">15 min</span></div>
            <div class="ticket"><div class="ticket-no">#42</div><div><b>Pancho Napolitano</b><small>Delivery · pedido de ejemplo</small></div><span class="ticket-eta">12 min</span></div>
            <div class="ticket"><div class="ticket-no">M03</div><div><b>Empanada de Jamón y Queso</b><small>Mesa · 2 unidades · ejemplo</small></div><span class="ticket-eta ready">Listo</span></div>
          </div>
        </div>
      </section>

      <section class="section" id="carta">
        <span class="eyebrow">Experiencia del cliente</span>
        <h2>Una selección de productos de la carta pública de Panetto.</h2>
        <div class="showcase-strip">
          <article class="showcase-card"><img src="${panettoProductImage(247)}" alt="Pizza Amalfi del mes" loading="lazy"><div><strong>Amalfi · pizza del mes</strong><span>$26.000 · pizza grande</span></div></article>
          <article class="showcase-card"><img src="${panettoProductImage(91)}" alt="Pizza Napoletana" loading="lazy"><div><strong>Pizza Napoletana</strong><span>$28.000 · pizza grande</span></div></article>
          <article class="showcase-card"><img src="${panettoProductImage(131)}" alt="Pancho Napolitano individual" loading="lazy"><div><strong>Pancho Napolitano</strong><span>$18.000 · individual</span></div></article>
          <article class="showcase-card"><img src="${panettoProductImage(10)}" alt="Pizza Margarita" loading="lazy"><div><strong>Margarita</strong><span>$20.000 · pizza grande</span></div></article>
        </div>
        <p class="muted" style="margin:12px 0 0;font-size:13px">Fotos y precios de referencia tomados de la carta pública. No se actualizan automáticamente.</p>
      </section>

      <section class="section" id="funciones">
        <span class="eyebrow">Operación completa</span>
        <h2>Desde que el cliente elige hasta que sale el pedido.</h2>
        <div class="feature-grid">
          <article class="feature">
            <span class="feature-no">01 · Clientes y QR</span>
            <h3>Exploración de la carta</h3>
            <p>La demo permite buscar y filtrar productos. Ingredientes, alérgenos y disponibilidad real requieren datos validados por el restaurante.</p>
            <a class="feature-link" href="/preview/cliente" data-link>Probar vista cliente</a>
          </article>
          <article class="feature">
            <span class="feature-no">02 · Cocina</span>
            <h3>Flujo de cocina simulado</h3>
            <p>Los pedidos de prueba aparecen en la demo de cocina, donde se pueden recorrer estados y asignaciones con datos de ejemplo.</p>
            <a class="feature-link" href="/preview/cocina" data-link>Probar vista cocina</a>
          </article>
          <article class="feature">
            <span class="feature-no">03 · Stock y recetas</span>
            <h3>Panel de inventario de prueba</h3>
            <p>Podés recorrer el panel de stock. Panetto todavía no tiene recetas ni existencias reales cargadas en esta app.</p>
            <a class="feature-link" href="/preview/admin?tab=stock" data-link>Ver control de stock</a>
          </article>
        </div>
      </section>

      <aside class="cta-band">
        <div>
          <h2>Probá un pedido de principio a fin.</h2>
          <p>Hacelo desde Cliente y seguí su recorrido en Cocina. Los cambios viven solo en esta demo.</p>
        </div>
        <div class="hero-actions" style="margin:0">
          <a class="button" href="/preview/cliente" data-link>Abrir demo interactiva</a>
          <a class="button secondary" href="/login" data-link>Entrar como personal</a>
        </div>
      </aside>
    </main>
    <footer class="shell footer">
      <a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a>
      <span>Demo de gestión para restaurantes · datos de ejemplo</span>
    </footer>`;
}

function loading(message = 'Cargando…') { app.innerHTML = `<div class="loading">${e(message)}</div>`; }
function setupMessage() {
  if (supabase) return '';
  return `<div class="notice warn">${e(supabaseConfigError || 'Supabase no está configurado.')} No se usan cuentas ni contraseñas de ejemplo. Podés recorrer la <a href="/preview/cliente" data-link>demo interactiva</a> sin iniciar sesión.</div>`;
}

function loginPage(message = '') {
  seo('Acceso del personal · Paneto', 'Inicio de sesión del equipo del restaurante.');
  app.innerHTML = `<a class="brand" style="display:flex;width:max-content;margin:24px auto" href="/" data-link><span class="brand-mark">p</span>paneto</a>
    <main class="auth-card">
      <span class="eyebrow">Espacio del equipo</span>
      <h1>Iniciar sesión</h1>
      <p>Usa la cuenta que el dueño agregó al equipo de su restaurante.</p>
      ${setupMessage()}
      ${message ? `<div class="notice error" role="alert">${e(message)}</div>` : ''}
      <form data-form="login">
        <div class="field"><label for="email">Correo electrónico</label><input id="email" name="email" type="email" autocomplete="username" required></div>
        <div class="field"><label for="password">Contraseña</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
        <button class="button" type="submit" ${supabase ? '' : 'disabled'}>Entrar</button>
      </form>
      <p style="margin:16px 0 0;text-align:center;font-size:13px"><a href="/preview/admin" data-link style="color:var(--green);font-weight:600">Explorar demo interactiva sin cuenta</a></p>
    </main>`;
}

async function guard(path) {
  if (!supabase) { go('/login', true); return null; }
  const session = await getSignedInStaff();
  if (!session.user) { go('/login', true); return null; }
  if (!session.profile) {
    app.innerHTML = `<main class="auth-card"><h1>Sin acceso al restaurante</h1><p>Esta cuenta no tiene una asignación en la tabla <code>staff</code>. Pide al dueño que la agregue al equipo.</p><button class="button secondary" data-action="logout">Cerrar sesión</button></main>`;
    return null;
  }
  const memberships = session.memberships.filter(m => routeRoles[path]?.includes(m.role));
  if (!memberships.length) { go(roleRoute(session.profile.role), true); return null; }
  const profile = memberships.find(m => m.restaurant_id === session.profile.restaurant_id) || memberships[0];
  if (profile.restaurant_id !== session.profile.restaurant_id) sessionStorage.setItem('paneto_restaurant', profile.restaurant_id);
  const { data: restaurant, error } = await supabase.from('restaurants').select('*').eq('id', profile.restaurant_id).single();
  if (error) throw error;
  state.profile = profile; state.memberships = memberships; state.restaurant = restaurant;
  return session;
}

function panelSidebar(path, stockAlertCount = 0) {
  const options = panelTabs(path, state.profile.role).map(tab => [tab, panelTabLabel(tab)]);
  const name = state.restaurant?.name || 'Restaurante';
  const profile = state.profile;
  const chooser = state.memberships.length > 1 ? `<select aria-label="Cambiar restaurante" data-action="restaurant"><option value="">Cambiar restaurante</option>${state.memberships.map(m => `<option value="${e(m.restaurant_id)}" ${m.restaurant_id === profile.restaurant_id ? 'selected' : ''}>${e(m.display_name || roleLabel(m.role))} · ${e(roleLabel(m.role))}</option>`).join('')}</select>` : '';
  return `<aside class="sidebar">
    <div class="mobile-brand"><a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a><button class="button secondary small" data-action="logout">Salir</button></div>
    <a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a>
    <div class="side-label">${e(name)}</div>
    <nav class="side-nav" aria-label="Secciones del panel">
      ${options.map(([id, text]) => `<a class="side-link ${state.panelTab === id ? 'active' : ''}" ${state.panelTab === id ? 'aria-current="page"' : ''} href="${path}?tab=${id}" data-panel-tab="${id}"><span>${text}</span>${id === 'stock' && stockAlertCount ? `<span class="side-badge">${stockAlertCount}</span>` : ''}</a>`).join('')}
    </nav>
    <div class="side-bottom">
      <div class="profile"><strong>${e(profile.display_name || roleLabel(profile.role))}</strong>${e(roleLabel(profile.role))}${chooser}</div>
      <button class="button secondary small" style="width:100%;margin-top:10px" data-action="logout">Cerrar sesión</button>
    </div>
  </aside>`;
}

function panelFrame(path, title, subtitle, body, actions = '', stockAlertCount = 0) {
  seo(`${title} · ${state.restaurant?.name || 'Paneto'}`, 'Panel interno de gestión del restaurante.');
  const navTitle = path === '/admin' ? 'Administración' : path === '/cocina' ? 'Cocina' : path === '/salon' ? 'Salón' : 'Reparto';
  return `<div class="panel-wrap">${panelSidebar(path, stockAlertCount)}<main class="panel-main"><header class="panel-top"><div><span class="eyebrow">${navTitle}</span><h1>${title}</h1><p>${subtitle}</p></div><div class="panel-actions">${actions}</div></header>${realtimeUnavailable ? '<div class="notice warn" style="margin-bottom:14px">Tiempo real no está disponible; el panel consulta cambios cada 15 segundos.</div>' : ''}${body}</main></div>`;
}

const itemLines = items => (items || []).map(item => `<div>${e(item.qty)} × ${e(item.name)}${item.flavors?.length ? ` <span class="muted">(${e(item.flavors.join(', '))})</span>` : ''}${item.delivered ? ' <span class="muted">· listo</span>' : ''}</div>`).join('') || '<span class="muted">Sin platos visibles</span>';

async function loadOrders(path) {
  let query = supabase
    .from('orders')
    .select('id,restaurant_id,channel,table_id,status,eta_minutes,created_at,started_at,paid,dining_tables(number),order_items(id,name,qty,unit_price,flavors,eta_minutes,delivered,assigned_to,delay_minutes,menu_items(prep_minutes,ingredients,allergens,batch_size)),delivery_info(customer_name,phone,address,reference,pay_method,total)');
  query = query.eq('restaurant_id', state.profile.restaurant_id).order('created_at', { ascending: false }).limit(80);
  if (path === '/salon') query = query.eq('channel', 'dine_in').in('status', ['new', 'preparing', 'ready']);
  else query = query.in('status', ['new', 'preparing', 'ready', 'on_the_way']);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

function orderCard(order, path, cooks = []) {
  const role = state.profile.role;
  const table = order.dining_tables?.number;
  const channelLabel = order.channel === 'delivery' ? 'Delivery' : `Mesa ${table ?? '—'}`;
  const elapsed = elapsedMinutes(order.created_at);
  const hasDelay = (order.order_items || []).some(i => !i.delivered && Number(i.delay_minutes || 0) > 0);
  const maxRemainingEta = Math.max(
    ...(order.order_items || []).filter(i => !i.delivered).map(i => Number(i.eta_minutes || i.menu_items?.prep_minutes || 10) + Number(i.delay_minutes || 0)),
    0,
  );
  const remaining = order.status === 'ready' ? 0 : Math.max(0, maxRemainingEta - elapsed);

  const buttons = [];
  if (path === '/cocina') {
    if (role === 'chef' && ['new', 'preparing'].includes(order.status)) {
      if (order.status === 'new') buttons.push(`<button class="button small" data-order-action="status" data-id="${order.id}" data-status="preparing">Empezar preparación</button>`);
      buttons.push(`<button class="button secondary small" data-order-action="auto" data-id="${order.id}">Asignar sin asignar</button>`);
    }
    if (role === 'cook' && order.status === 'new' && (order.order_items || []).some(item => item.assigned_to === state.profile.user_id && !item.delivered)) {
      buttons.push(`<button class="button small" data-order-action="status" data-id="${order.id}" data-status="preparing">Empezar mi pedido</button>`);
    }
    if (role === 'chef' && !['delivered', 'cancelled'].includes(order.status)) {
      buttons.push(`<button class="button danger small" data-order-action="cancel" data-id="${order.id}">Cancelar</button>`);
    }
  }
  if (path === '/admin' && role === 'owner' && !['delivered', 'cancelled', 'awaiting_payment'].includes(order.status)) {
    if (order.status === 'new') buttons.push(`<button class="button small" data-order-action="status" data-id="${order.id}" data-status="preparing">Empezar preparación</button>`);
    else if (order.status === 'preparing') buttons.push(`<button class="button small" data-order-action="status" data-id="${order.id}" data-status="ready">Marcar listo</button>`);
    else if (order.status === 'ready' && order.channel === 'dine_in') buttons.push(`<button class="button small" data-order-action="status" data-id="${order.id}" data-status="delivered">Marcar entregado</button>`);
    buttons.push(`<button class="button danger small" data-order-action="cancel" data-id="${order.id}">Cancelar</button>`);
  }
  if (path === '/salon' && order.status === 'ready') {
    buttons.push(`<button class="button small" data-order-action="status" data-id="${order.id}" data-status="delivered">Marcar entregado</button>`);
  }

  const items = (order.order_items || []).map(item => {
    const prepMin = Number(item.menu_items?.prep_minutes || item.eta_minutes || 0);
    const ingredients = item.menu_items?.ingredients || '';
    const allergens = item.menu_items?.allergens || '';
    let action = '';
    if (path === '/cocina' && !item.delivered) {
      if (role === 'chef') {
        action = `<div class="ticket-item-controls">
          <select aria-label="Asignar plato" data-assign-item="${item.id}"><option value="">Sin asignar</option>${cooks.map(c => `<option value="${e(c.user_id)}" ${c.user_id === item.assigned_to ? 'selected' : ''}>${e(c.display_name)}</option>`).join('')}</select>
          ${item.delay_minutes > 0 ? `<button class="button secondary xs" data-order-action="undelay" data-id="${item.id}">−5 min</button>` : ''}
          <button class="button secondary xs" data-order-action="delay" data-id="${item.id}">+5 min</button>
          <button class="button xs" data-order-action="done" data-id="${item.id}">Listo</button>
        </div>`;
      } else if (item.assigned_to === state.profile.user_id) {
        action = `<button class="button xs" data-order-action="done" data-id="${item.id}">Plato listo</button>`;
      }
    } else if (item.delivered) {
      action = `<span class="status ready">Listo</span>`;
    }

    return `<div class="ticket-item ${item.delivered ? 'done' : ''}">
      <div style="flex:1;min-width:190px">
        <div class="ticket-item-name">${e(item.qty)} × ${e(item.name)}${item.flavors?.length ? ` <span class="muted">(${e(item.flavors.join(', '))})</span>` : ''}</div>
        <div class="ticket-item-details">
          ${prepMin ? `<span class="meta-pill time" style="margin-right:4px">${iconClock()} Prep. ${e(prepMin)} min</span>` : ''}
          ${item.delay_minutes ? `<span class="meta-pill queue" style="margin-right:4px">Demora +${e(item.delay_minutes)} min</span>` : ''}
          ${ingredients ? `<div style="margin-top:3px"><strong>Ingredientes:</strong> ${e(ingredients)}</div>` : ''}
          ${allergens ? `<div style="margin-top:3px"><span class="meta-pill allergen">Alérgenos: ${e(allergens)}</span></div>` : ''}
        </div>
      </div>
      ${action}
    </div>`;
  }).join('');

  return `<article class="order-card ${hasDelay ? 'is-delayed' : order.status === 'ready' ? 'is-ready' : ''}">
    <div class="order-row">
      <div>
        <h3>${channelLabel} · #${e(order.id)}</h3>
        <span class="muted" style="font-size:13px">${new Date(order.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} · Hace ${elapsed} min${order.status === 'ready' ? ' · Listo para retirar' : remaining > 0 ? ` · Restan ~${remaining} min` : ''}${order.paid ? ' · Pagado' : ''}</span>
      </div>
      <span class="status ${e(order.status)}">${e(statusLabel(order.status))}</span>
    </div>
    <div style="margin-top:8px">${items || itemLines(order.order_items)}</div>
    ${order.delivery_info ? `<div class="notice" style="margin-top:10px;font-size:13px"><strong>${e(order.delivery_info.customer_name)}</strong> · ${e(order.delivery_info.phone)}<br>${e(order.delivery_info.address)} ${e(order.delivery_info.reference || '')}</div>` : ''}
    ${buttons.length ? `<div class="panel-actions" style="margin-top:12px">${buttons.join('')}</div>` : ''}
  </article>`;
}

async function loadCash() {
  const { data, error } = await supabase.from('cash_requests').select('id,restaurant_id,table_id,total_due,cash_given,change_due,status,created_at,dining_tables(number)').eq('restaurant_id', state.profile.restaurant_id).eq('status', 'open').order('created_at');
  if (error) throw error; return data || [];
}
function cashPanel(cashRequests) {
  const cards = cashRequests.map(r => `<article class="order-card"><div class="order-row"><div><h3>Mesa ${e(r.dining_tables?.number ?? '—')}</h3><span class="muted">Aviso ${new Date(r.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</span></div><b>${cash(r.total_due, state.restaurant.currency)}</b></div><p style="margin:12px 0 0">Recibe ${cash(r.cash_given, state.restaurant.currency)} · vuelto ${cash(r.change_due, state.restaurant.currency)}</p><button class="button small" style="margin-top:12px" data-order-action="cash" data-id="${e(r.id)}">Confirmar cobro</button></article>`).join('');
  return `<section class="panel-card"><h2>Avisos de efectivo</h2><div class="order-list">${cards || '<div class="empty">No hay cobros pendientes.</div>'}</div></section>`;
}
async function cashOnlyPanel() { return cashPanel(await loadCash()); }
async function loadCooks() {
  const { data, error } = await supabase.from('staff').select('user_id,display_name,role').eq('restaurant_id', state.profile.restaurant_id).in('role', ['chef', 'cook']);
  if (error) throw error; return data || [];
}
async function loadStock() {
  const { data, error } = await supabase.from('stock_items').select('*').eq('restaurant_id', state.profile.restaurant_id).order('name');
  if (error) throw error; return data || [];
}
async function loadMenuWithRecipes() {
  const [itemsResult, stockResult] = await Promise.all([
    supabase.from('menu_items').select('id,name,category,price,prep_minutes,batch_size,available,ingredients,allergens,image_url,description').eq('restaurant_id', state.profile.restaurant_id).order('sort').order('name'),
    loadStock(),
  ]);
  if (itemsResult.error) throw itemsResult.error;
  const items = itemsResult.data || [];
  const ids = items.map(i => i.id);
  const recipesResult = ids.length ? await supabase.from('recipes').select('menu_item_id,stock_item_id,qty').in('menu_item_id', ids) : { data: [], error: null };
  if (recipesResult.error) throw recipesResult.error;
  return { items, stock: stockResult, recipes: recipesResult.data || [] };
}

function calcDishPortions(menuItemId, recipes, stockMap) {
  const lines = recipes.filter(r => r.menu_item_id === menuItemId);
  if (!lines.length) return null;
  let min = Infinity;
  for (const line of lines) {
    const st = stockMap.get(line.stock_item_id);
    if (!st || Number(line.qty) <= 0) return 0;
    min = Math.min(min, Math.floor(Number(st.qty) / Number(line.qty)));
  }
  return min === Infinity ? null : Math.max(0, min);
}

async function ordersPanel(path) {
  if (path === '/reparto') return driverPanel();
  const [orders, cooks, cashRequests, stockItems] = await Promise.all([
    loadOrders(path),
    path === '/cocina' && state.profile.role === 'chef' ? loadCooks() : Promise.resolve([]),
    path === '/salon' ? loadCash() : Promise.resolve([]),
    path === '/cocina' ? loadStock().catch(() => []) : Promise.resolve([]),
  ]);
  if (path === '/salon') {
    const rows = orders.map(o => orderCard(o, path)).join('');
    const ready = orders.filter(o => o.status === 'ready').length;
    return `<div class="content-grid"><section class="panel-card"><div class="order-row"><h2>Pedidos de las mesas</h2><span class="status ready">${ready} listo(s)</span></div><p class="muted">Consulta los pedidos en cocina y entrega los que ya están listos.</p><div class="order-list">${rows || '<div class="empty">No hay pedidos activos en salón.</div>'}</div></section>${cashPanel(cashRequests)}</div>`;
  }
  const active = orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
  const stockBanner = renderLowStockBanner(stockItems, `<a class="button secondary xs" href="${path}?tab=stock" data-panel-tab="stock">Revisar stock</a>`);
  const summary = computeStockSummary(stockItems);
  const kpis = path === '/cocina' ? `<div class="metric-grid">
      <div class="metric"><span>Comandas activas</span><b>${active.length}</b></div>
      <div class="metric"><span>En preparación</span><b>${active.filter(o => o.status === 'preparing').length}</b></div>
      <div class="metric"><span>Listos</span><b>${active.filter(o => o.status === 'ready').length}</b></div>
      <div class="metric ${summary.alertItems.length ? 'warn' : ''}"><span>Insumos bajos</span><b>${summary.alertItems.length}</b></div>
    </div>` : '';
  const cooksLine = state.profile.role === 'chef'
    ? `<p class="muted" style="margin:0 0 12px">${cooks.filter(c => c.role === 'cook').length} ayudante(s) de cocina · cada comanda muestra ingredientes, alérgenos y tiempos.</p>`
    : `<p class="muted" style="margin:0 0 12px">Solo aparecen los platos asignados a tu cuenta. Marca cada plato cuando esté terminado.</p>`;
  return `${kpis}${stockBanner}<section class="panel-card"><div class="order-row"><h2>Comandas activas</h2><span class="status">${active.length}</span></div>${cooksLine}<div class="order-list">${active.map(o => orderCard(o, path, cooks)).join('') || '<div class="empty">Todavía no hay pedidos activos.</div>'}</div></section>`;
}

async function driverPanel() {
  const board = await rpc('driver_board', { p_rest: state.profile.restaurant_id });
  const ready = board?.ready || []; const mine = board?.mine || []; const today = board?.today || {};
  const card = (order, own) => `<article class="order-card"><div class="order-row"><h3>Pedido #${e(order.id)}</h3><span class="status ${own ? 'on_the_way' : 'ready'}">${own ? 'En camino' : 'Listo para retirar'}</span></div><div class="order-items">${itemLines(order.items)}</div>${own ? `<div><b>${e(order.name)}</b> · <a href="tel:${e(order.phone)}">${e(order.phone)}</a><p style="margin:8px 0">${e(order.address)}${order.reference ? ` · ${e(order.reference)}` : ''}</p></div>` : '<p class="muted">La dirección se mostrará cuando retires el pedido.</p>'}<div class="notice ${order.pay_method === 'cash' ? 'warn' : ''}">${order.pay_method === 'cash' ? `Cobrar ${cash(order.total, state.restaurant.currency)} · recibe ${cash(order.cash_given, state.restaurant.currency)}${order.change_due > 0 ? ` · llevar vuelto ${cash(order.change_due, state.restaurant.currency)}` : ''}` : 'Pago online registrado'}</div><button class="button small" style="margin-top:12px" data-order-action="${own ? 'deliver' : 'take'}" data-id="${e(order.id)}">${own ? 'Marcar entregado' : 'Retirar pedido'}</button></article>`;
  return `<div class="metric-grid"><div class="metric"><span>Entregas de hoy</span><b>${e(today.deliveries || 0)}</b></div><div class="metric"><span>Efectivo cobrado</span><b style="font-size:21px">${cash(today.cash_collected, state.restaurant.currency)}</b></div></div><div class="content-grid"><section class="panel-card"><h2>Pedidos disponibles</h2><div class="order-list">${ready.map(o => card(o, false)).join('') || '<div class="empty">No hay pedidos listos para retirar.</div>'}</div></section><section class="panel-card"><h2>Mis entregas</h2><div class="order-list">${mine.map(o => card(o, true)).join('') || '<div class="empty">No tienes entregas en curso.</div>'}</div></section></div>`;
}

async function menuAdmin() {
  const [itemsResult, flavorsResult, stockResult] = await Promise.all([
    supabase.from('menu_items').select('*').eq('restaurant_id', state.profile.restaurant_id).order('sort').order('name'),
    supabase.from('flavors').select('*').eq('restaurant_id', state.profile.restaurant_id).order('name'),
    supabase.from('stock_items').select('id,name,unit,qty').eq('restaurant_id', state.profile.restaurant_id).order('name'),
  ]);
  if (itemsResult.error) throw itemsResult.error;
  if (flavorsResult.error) throw flavorsResult.error;
  if (stockResult.error) throw stockResult.error;
  const rows = itemsResult.data || [];
  const ids = rows.map(item => item.id);
  const recipesResult = ids.length ? await supabase.from('recipes').select('menu_item_id,stock_item_id,qty,stock_items(name,unit)').in('menu_item_id', ids) : { data: [], error: null };
  if (recipesResult.error) throw recipesResult.error;
  const recipes = recipesResult.data || [];
  const stock = stockResult.data || [];
  const stockMap = new Map(stock.map(s => [s.id, s]));

  const body = rows.map(item => {
    const itemRecipes = recipes.filter(r => r.menu_item_id === item.id);
    const portions = calcDishPortions(item.id, recipes, stockMap);
    const stockStateLabel = !item.available ? 'Pausado' : portions === 0 ? 'Sin stock' : portions === null ? 'Sin límite' : `${portions} porc.`;
    const stockClass = !item.available || portions === 0 ? 'cancelled' : portions !== null && portions <= 5 ? 'low' : 'ready';
    const recipe = itemRecipes.map(r => `<div class="order-row" style="padding:5px 0"><span>${e(r.stock_items?.name || 'Ingrediente eliminado')} · ${e(r.qty)} ${e(r.stock_items?.unit || '')} por porción</span><button class="button secondary xs" data-recipe-delete="${e(item.id)}" data-stock-id="${e(r.stock_item_id)}">Quitar</button></div>`).join('');
    const ingredientOptions = stock.map(s => `<option value="${e(s.id)}">${e(s.name)} (${e(s.unit)})</option>`).join('');
    return `<tr>
      <td><strong>${e(item.name)}</strong><br><span class="muted" style="font-size:12px">${e(item.category)} · ${e(item.prep_minutes)} min (tanda ${e(item.batch_size || 4)})</span></td>
      <td>${cash(item.price, state.restaurant.currency)}</td>
      <td><span class="status ${stockClass}">${stockStateLabel}</span></td>
      <td><div class="panel-actions"><button class="button secondary xs" data-menu-edit="${e(item.id)}">Editar</button><button class="button secondary xs" data-menu-toggle="${e(item.id)}" data-available="${item.available}">${item.available ? 'Pausar' : 'Activar'}</button><button class="button secondary xs" data-menu-delete="${e(item.id)}">Eliminar</button></div></td>
    </tr>
    <tr><td colspan="4"><details><summary style="cursor:pointer;font-size:13px;color:var(--green);font-weight:600">Receta · ${itemRecipes.length} ingrediente(s) vinculado(s)</summary>${recipe || '<p class="muted" style="margin:8px 0">Sin receta: este plato no descontará existencias.</p>'}${stock.length ? `<form class="panel-actions" style="margin-top:10px" data-form="recipe-add"><input type="hidden" name="menu_item_id" value="${e(item.id)}"><select name="stock_item_id" aria-label="Ingrediente">${ingredientOptions}</select><input name="qty" type="number" min="0.001" step="0.001" placeholder="Cant. por porción" required><button class="button secondary xs">Guardar ingrediente</button></form>` : '<p class="muted">Agrega ingredientes en la sección Stock antes de crear una receta.</p>'}</details></td></tr>`;
  }).join('');

  const flavors = (flavorsResult.data || []).map(f => `<span class="order-row" style="padding:6px 0"><span class="status ${f.available ? 'ready' : 'cancelled'}">${e(f.name)} · ${f.available ? 'disponible' : 'agotado'}</span><button class="button secondary xs" data-flavor-toggle="${e(f.id)}" data-available="${f.available}">${f.available ? 'Agotar' : 'Activar'}</button></span>`).join('');

  return `<div class="content-grid">
    <section class="panel-card">
      <h2>Agregar plato</h2>
      <form class="form-grid" data-form="menu-add">
        <div class="field"><label>Nombre</label><input name="name" required maxlength="120"></div>
        <div class="field"><label>Categoría</label><input name="category" required maxlength="80" placeholder="Principales al Horno"></div>
        <div class="field"><label>Precio</label><input name="price" type="number" min="0" step="0.01" required></div>
        <div class="field"><label>Preparación (min)</label><input name="prep_minutes" type="number" min="1" value="10" required></div>
        <div class="field"><label>Tanda simultánea</label><input name="batch_size" type="number" min="1" value="4" required></div>
        <div class="field"><label>Alérgenos</label><input name="allergens" placeholder="Gluten, Lácteos"></div>
        <div class="field full"><label>Ingredientes</label><input name="ingredients" placeholder="Pan brioche, carne vacuna, queso cheddar…"></div>
        <div class="field full"><label>Descripción</label><textarea name="description" maxlength="600"></textarea></div>
        <div class="field full"><label>URL de imagen</label><input name="image_url" type="url" placeholder="https://… o ruta de imagen local"></div>
        <button class="button field full" type="submit">Agregar al menú</button>
      </form>
    </section>
    <section class="panel-card">
      <h2>Menú, tiempos y porciones</h2>
      <div class="table-wrap"><table><thead><tr><th>Plato</th><th>Precio</th><th>Stock</th><th>Acciones</th></tr></thead><tbody>${body || '<tr><td colspan="4">Todavía no hay platos en la carta.</td></tr>'}</tbody></table></div>
      <p class="muted" style="margin:12px 0 0">El servidor fija el precio vigente y descuenta la receta al recibir cada pedido.</p>
    </section>
    <section class="panel-card">
      <h2>Sabores (helados)</h2>
      ${flavors || '<p>Sin sabores configurados.</p>'}
      <form class="panel-actions" style="margin-top:10px" data-form="flavor-add"><input name="name" aria-label="Nuevo sabor" placeholder="Nuevo sabor" required><button class="button secondary small">Agregar</button></form>
    </section>
  </div>`;
}

async function staffPanel() {
  const { data, error } = await supabase.from('staff').select('user_id,restaurant_id,role,display_name').eq('restaurant_id', state.profile.restaurant_id).order('display_name');
  if (error) throw error;
  const rows = (data || []).map(person => `<tr><td>${e(person.display_name || 'Sin nombre')}</td><td><select data-staff-role="${e(person.user_id)}">${['owner', 'chef', 'cook', 'waiter', 'driver'].map(role => `<option value="${role}" ${person.role === role ? 'selected' : ''}>${roleLabel(role)}</option>`).join('')}</select></td><td><code>${e(person.user_id.slice(0, 8))}…</code></td><td>${person.user_id === state.profile.user_id ? 'Tu cuenta' : `<button class="button secondary xs" data-staff-delete="${e(person.user_id)}">Quitar</button>`}</td></tr>`).join('');
  return `<div class="content-grid"><section class="panel-card"><h2>Agregar persona</h2><p>Primero crea la cuenta en Supabase Auth. Luego pega su UUID para asignarla al restaurante y elegir su rol.</p><form class="form-grid" data-form="staff-add"><div class="field full"><label>UUID de Supabase Auth</label><input name="user_id" required placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"></div><div class="field"><label>Nombre visible</label><input name="display_name" required></div><div class="field"><label>Rol</label><select name="role"><option value="chef">Jefe de cocina</option><option value="cook">Ayudante de cocina</option><option value="waiter">Camarero</option><option value="driver">Repartidor</option><option value="owner">Dueño</option></select></div><button class="button field full">Agregar al equipo</button></form></section><section class="panel-card"><h2>Equipo actual</h2><div class="table-wrap"><table><thead><tr><th>Persona</th><th>Rol</th><th>Cuenta</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="4">Sin miembros.</td></tr>'}</tbody></table></div><p class="muted" style="margin:12px 0 0">El dueño actual debe conservar al menos una cuenta con rol de dueño.</p></section></div>`;
}

async function tablesPanel() {
  const { data, error } = await supabase.from('dining_tables').select('id,number,token').eq('restaurant_id', state.profile.restaurant_id).order('number');
  if (error) throw error;
  const cards = await Promise.all((data || []).map(async table => {
    const url = `${location.origin}/m/${encodeURIComponent(table.token)}`;
    const image = await QRCode.toDataURL(url, { width: 240, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#20221d', light: '#ffffff' } });
    return `<article class="panel-card table-qr"><img src="${image}" alt="Código QR de mesa ${e(table.number)}"><h2>Mesa ${e(table.number)}</h2><a href="/m/${e(table.token)}" data-link>Abrir menú de esta mesa</a></article>`;
  }));
  return `<div class="notice">Cada QR contiene un token aleatorio de mesa. El personal puede acceder a esta lista; clientes solo reciben los datos de su propio token.</div><section class="panel-card" style="margin:16px 0"><h2>Agregar mesa</h2><form class="panel-actions" data-form="table-add"><div class="field"><label>Número de mesa</label><input name="number" type="number" min="1" step="1" required></div><button class="button">Crear mesa</button></form></section><div class="table-qr-grid">${cards.join('') || '<div class="empty">Todavía no hay mesas configuradas.</div>'}</div>`;
}

async function settingsPanel() {
  const r = state.restaurant;
  return `<div class="content-grid"><section class="panel-card"><h2>Datos públicos</h2><form class="form-grid" data-form="restaurant"><div class="field"><label>Nombre</label><input name="name" value="${e(r.name)}" required></div><div class="field"><label>Enlace corto</label><input name="slug" value="${e(r.slug)}" pattern="[a-z0-9-]+" required></div><div class="field full"><label>Descripción pública</label><textarea name="description">${e(r.description || '')}</textarea></div><div class="field full"><label>Imagen del restaurante</label><input name="cover_url" type="url" value="${e(r.cover_url || '')}" placeholder="https://…"></div><div class="field"><label>Logo</label><input name="logo_url" type="url" value="${e(r.logo_url || '')}" placeholder="https://…"></div><div class="field"><label>Título SEO</label><input name="seo_title" value="${e(r.seo_title || '')}"></div><div class="field full"><label>Descripción SEO</label><textarea name="seo_description">${e(r.seo_description || '')}</textarea></div><div class="field"><label>Moneda ISO</label><input name="currency" value="${e(r.currency || 'ARS')}" maxlength="3"></div><button class="button field full">Guardar datos</button></form></section><section class="panel-card"><h2>Delivery</h2><form class="form-grid" data-form="delivery-settings"><div class="field full"><label><input name="delivery_enabled" type="checkbox" ${r.delivery_enabled ? 'checked' : ''}> Recibir pedidos de delivery</label></div><div class="field"><label>Costo de envío</label><input name="delivery_fee" type="number" min="0" step="0.01" value="${e(r.delivery_fee)}"></div><div class="field"><label>Pedido mínimo</label><input name="delivery_min" type="number" min="0" step="0.01" value="${e(r.delivery_min)}"></div><div class="field"><label>Minutos extra estimados</label><input name="delivery_extra_minutes" type="number" min="0" step="1" value="${e(r.delivery_extra_minutes)}"></div><button class="button field full">Guardar delivery</button></form><div class="notice warn" style="margin-top:16px">El cobro online requiere desplegar las Edge Functions del proveedor. Por ahora, el checkout público solo ofrece efectivo.</div><p style="margin:15px 0 0"><a href="/menu/${e(r.slug)}" data-link>Ver página pública</a> · <a href="/delivery/${e(r.slug)}" data-link>Abrir delivery</a></p></section></div>`;
}

async function stockPanel() {
  const { items, stock, recipes } = await loadMenuWithRecipes();
  const canEdit = state.profile.role === 'owner' || state.profile.role === 'chef';
  const summary = computeStockSummary(stock);
  const filtered = stock.filter(s => {
    if (state.stockFilter === 'low') return Number(s.qty) > 0 && Number(s.qty) <= Number(s.min_qty);
    if (state.stockFilter === 'out') return Number(s.qty) <= 0;
    return true;
  });

  const rows = filtered.map(item => {
    const qty = Number(item.qty);
    const min = Number(item.min_qty);
    const isOut = qty <= 0;
    const isLow = !isOut && qty <= min;
    const pct = Math.min(100, min > 0 ? Math.round((qty / (min * 2)) * 100) : qty > 0 ? 100 : 0);
    const dishNames = recipes
      .filter(r => r.stock_item_id === item.id)
      .map(r => items.find(i => i.id === r.menu_item_id)?.name)
      .filter(Boolean);
    return `<tr>
      <td>
        <strong>${e(item.name)}</strong>
        ${dishNames.length ? `<div class="stock-impact">${dishNames.slice(0, 3).map(d => `<span>${e(d)}</span>`).join('')}${dishNames.length > 3 ? `<span>+${dishNames.length - 3}</span>` : ''}</div>` : ''}
      </td>
      <td>
        <strong>${e(qty)} ${e(item.unit)}</strong>
        <div class="stock-progress"><i class="${isOut ? 'out' : isLow ? 'low' : ''}" style="width:${pct}%"></i></div>
      </td>
      <td>${e(min)} ${e(item.unit)}</td>
      <td><span class="status ${isOut ? 'cancelled' : isLow ? 'low' : 'ready'}">${isOut ? 'Sin stock' : isLow ? 'Stock bajo' : 'Óptimo'}</span></td>
      <td>${canEdit
        ? `<div class="stock-controls">
             <button class="button secondary xs" data-stock-delta="${e(item.id)}" data-delta="-1">−1</button>
             <button class="button secondary xs" data-stock-delta="${e(item.id)}" data-delta="1">+1</button>
             <button class="button secondary xs" data-stock-delta="${e(item.id)}" data-delta="5">+5</button>
             <button class="button xs" data-stock-edit="${e(item.id)}">Ajustar</button>
           </div>`
        : '<span class="muted">Solo consulta</span>'}</td>
    </tr>`;
  }).join('');

  return `<div class="metric-grid">
      <div class="metric"><span>Insumos controlados</span><b>${summary.total}</b></div>
      <div class="metric"><span>En nivel óptimo</span><b>${summary.okCount}</b></div>
      <div class="metric warn"><span>Stock bajo</span><b>${summary.lowCount}</b></div>
      <div class="metric alert"><span>Sin stock</span><b>${summary.outCount}</b></div>
    </div>
    ${renderLowStockBanner(stock)}
    <div class="stock-stack">
      ${canEdit
        ? `<section class="panel-card">
             <h2 style="margin-bottom:10px">Agregar ingrediente</h2>
             <form class="form-inline" data-form="stock-add">
               <div class="field"><label>Nombre</label><input name="name" required placeholder="Ej. Rúcula fresca"></div>
               <div class="field"><label>Unidad</label><select name="unit"><option>kg</option><option>unidades</option><option>litros</option></select></div>
               <div class="field"><label>Cantidad inicial</label><input type="number" name="qty" min="0" step="0.001" value="0"></div>
               <div class="field"><label>Alerta mínimo</label><input type="number" name="min_qty" min="0" step="0.001" value="0"></div>
               <button class="button small" type="submit" style="min-height:42px">Agregar</button>
             </form>
           </section>`
        : '<section class="panel-card"><p>El jefe de cocina o el dueño actualiza las existencias.</p></section>'}
      <section class="panel-card">
        <div class="order-row" style="margin-bottom:12px">
          <h2 style="margin:0">Existencias</h2>
          <div class="stock-filter-bar" style="margin:0">
            <button type="button" class="filter-chip ${state.stockFilter === 'all' ? 'active' : ''}" data-stock-filter="all">Todos (${summary.total})</button>
            <button type="button" class="filter-chip ${state.stockFilter === 'low' ? 'active' : ''}" data-stock-filter="low">Bajos (${summary.lowCount})</button>
            <button type="button" class="filter-chip ${state.stockFilter === 'out' ? 'active' : ''}" data-stock-filter="out">Sin stock (${summary.outCount})</button>
          </div>
        </div>
        <div class="table-wrap">
          <table><thead><tr><th>Ingrediente y platos</th><th>Cantidad</th><th>Mínimo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="5"><div class="empty">No hay ingredientes en este filtro.</div></td></tr>'}</tbody></table>
        </div>
      </section>
    </div>`;
}

async function reviewsPanel() {
  const { data, error } = await supabase.from('dish_feedback').select('dish,stars,reasons,comment,created_at').eq('restaurant_id', state.profile.restaurant_id).order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  const rows = data || [];
  return `<section class="panel-card"><h2>Opiniones recientes</h2>${rows.map(item => `<div class="review"><div class="order-row"><strong>${e(item.dish)}</strong><span class="stars">${item.stars ? '★'.repeat(item.stars) + '☆'.repeat(5 - item.stars) : 'Sin calificación'}</span></div>${item.comment ? `<p style="margin:7px 0">${e(item.comment)}</p>` : ''}${item.reasons?.length ? `<p class="muted" style="margin:5px 0">${e(item.reasons.join(' · '))}</p>` : ''}<small class="muted">${new Date(item.created_at).toLocaleDateString('es-AR')}</small></div>`).join('') || '<div class="empty">Todavía no hay opiniones.</div>'}</section>`;
}

async function statsPanel() {
  const [counts, dishes, salesRows] = await Promise.all([
    rpc('stats_orders', { p_rest: state.profile.restaurant_id, p_days: 30 }),
    rpc('stats_dishes', { p_rest: state.profile.restaurant_id, p_days: 30 }),
    rpc('stats_sales', { p_rest: state.profile.restaurant_id, p_days: 30 }),
  ]);
  const sales = salesRows?.[0] || {};
  const byDish = new Map();
  (dishes || []).forEach(d => byDish.set(d.dish, (byDish.get(d.dish) || 0) + Number(d.units || 0)));
  const ranking = [...byDish].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const ordersByTime = (counts || []).reduce((sum, row) => sum + Number(row.n || 0), 0);
  return `<div class="metric-grid"><div class="metric"><span>Pedidos · 30 días</span><b>${e(sales.orders_count || 0)}</b></div><div class="metric"><span>Pagados · 30 días</span><b>${e(sales.paid_orders || 0)}</b></div><div class="metric"><span>Ventas pagadas sin propina</span><b style="font-size:21px">${cash(sales.revenue, state.restaurant.currency)}</b></div><div class="metric"><span>Pedidos por franja</span><b>${e(ordersByTime)}</b></div></div><section class="panel-card"><h2>Platos más pedidos</h2>${ranking.map(([name, units]) => `<div class="order-row" style="padding:10px 0;border-bottom:1px solid var(--line)"><span>${e(name)}</span><strong>${e(units)} unidades</strong></div>`).join('') || '<div class="empty">Aún no hay actividad en el período.</div>'}<p class="muted" style="margin:13px 0 0">Las ventas se agregan en Supabase. Los pedidos sin confirmar y las propinas no se incluyen.</p></section>`;
}

async function adminPanel(stockAlertCount) {
  let body;
  if (state.panelTab === 'menu') body = await menuAdmin();
  else if (state.panelTab === 'stock') body = await stockPanel();
  else if (state.panelTab === 'team') body = await staffPanel();
  else if (state.panelTab === 'tables') body = await tablesPanel();
  else if (state.panelTab === 'settings') body = await settingsPanel();
  else if (state.panelTab === 'reviews') body = await reviewsPanel();
  else if (state.panelTab === 'stats') body = await statsPanel();
  else {
    const orders = await loadOrders('/admin');
    const total = orders.length;
    body = `<div class="metric-grid"><div class="metric"><span>Pedidos visibles</span><b>${e(total)}</b></div><div class="metric"><span>En preparación</span><b>${orders.filter(o => ['new', 'preparing'].includes(o.status)).length}</b></div><div class="metric"><span>Listos</span><b>${orders.filter(o => o.status === 'ready').length}</b></div><div class="metric ${stockAlertCount ? 'warn' : ''}"><span>Insumos bajos</span><b>${stockAlertCount}</b></div></div><section class="panel-card"><h2>Pedidos recientes</h2><div class="order-list">${orders.slice(0, 20).map(o => orderCard(o, '/admin')).join('') || '<div class="empty">Todavía no hay pedidos.</div>'}</div></section>`;
  }
  return panelFrame('/admin', ({ orders: 'Pedidos', menu: 'Menú y precios', tables: 'Mesas y códigos QR', stock: 'Control de stock', team: 'Equipo y roles', settings: 'Restaurante', reviews: 'Opiniones', stats: 'Estadísticas' }[state.panelTab] || 'Administración'), `${state.restaurant.name} · ${roleLabel(state.profile.role)}`, body, '', stockAlertCount);
}

async function privatePanel(path) {
  const session = await guard(path);
  if (!session || !state.profile) return;
  const requestedTab = new URLSearchParams(location.search).get('tab') || 'orders';
  const allowedTabs = panelTabs(path, state.profile.role);
  state.panelTab = allowedTabs.includes(requestedTab) ? requestedTab : 'orders';
  try {
    const stockForBadge = ['owner', 'chef', 'cook'].includes(state.profile.role) ? await loadStock().catch(() => []) : [];
    const alertCount = computeStockSummary(stockForBadge).alertItems.length;
    let html;
    if (path === '/admin') html = await adminPanel(alertCount);
    else if (state.panelTab === 'stock') html = panelFrame(path, 'Control de stock', 'Existencias del restaurante y platos vinculados.', await stockPanel(), '', alertCount);
    else if (state.panelTab === 'reviews') html = panelFrame(path, 'Opiniones', 'Comentarios y calificaciones de clientes.', await reviewsPanel(), '', alertCount);
    else if (state.panelTab === 'stats' && state.profile.role === 'chef') html = panelFrame(path, 'Estadísticas', 'Actividad de pedidos y platos.', await statsPanel(), '', alertCount);
    else if (state.panelTab === 'cash' && path === '/salon') html = panelFrame(path, 'Cobros', 'Avisos de efectivo de las mesas.', await cashOnlyPanel(), '', alertCount);
    else html = panelFrame(path, path === '/cocina' ? 'Comandas' : path === '/salon' ? 'Pedidos de mesa' : 'Entregas', path === '/cocina' ? 'Pedidos activos, ingredientes y tiempos de preparación.' : path === '/salon' ? 'Entrega los platos listos y confirma cobros.' : 'Retira pedidos listos y consulta tus entregas.', await ordersPanel(path), path === '/cocina' && state.profile.role === 'chef' ? '<button class="button secondary small" data-order-action="reload">Actualizar</button>' : '', alertCount);
    app.innerHTML = html;
    startRealtime(state.profile.restaurant_id);
  } catch (error) {
    app.innerHTML = `<main class="narrow" style="padding-top:60px"><div class="notice error">${fmtError(error)}</div><button class="button secondary" style="margin-top:14px" data-action="refresh">Volver a cargar</button></main>`;
  }
}

function startRealtime(restaurantId) {
  if (!supabase || channel?.topic?.includes(restaurantId)) return;
  if (channel) supabase.removeChannel(channel);
  clearInterval(realtimePoller);
  realtimeUnavailable = false;
  const nextChannel = supabase.channel(`restaurant-${restaurantId}`);
  channel = nextChannel;
  ['orders', 'order_items', 'cash_requests', 'stock_items', 'delivery_info', 'dish_feedback'].forEach(table => {
    nextChannel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `restaurant_id=eq.${restaurantId}` }, () => {
      clearTimeout(window.__panelRefresh); window.__panelRefresh = setTimeout(() => privatePanel(route()), 250);
    });
  });
  nextChannel.subscribe(status => {
    if (channel !== nextChannel) return;
    if (status === 'SUBSCRIBED') {
      clearInterval(realtimePoller);
      realtimePoller = null;
      if (realtimeUnavailable) {
        realtimeUnavailable = false;
        privatePanel(route());
      }
      return;
    }
    if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status) && !realtimePoller) {
      realtimeUnavailable = true;
      realtimePoller = setInterval(() => privatePanel(route()), 15000);
      if (state.profile) privatePanel(route());
    }
  });
}

function stopRealtime() {
  if (channel && supabase) supabase.removeChannel(channel);
  clearInterval(realtimePoller);
  realtimePoller = null;
  channel = null;
}

function renderLoadedPublicMenu(slugValue, mode, token, tableOrders = [], targets = []) {
  const data = state.menu;
  if (!data) return;
  const restaurant = data.restaurant || {};
  const items = data.items || [];
  const categories = [...new Set(items.map(item => item.category || 'Carta'))];
  const filtered = filterMenuItems(items, {
    search: state.menuSearch,
    activeCategory: state.menuCategory,
    fastOnly: state.menuFastOnly,
    inStockOnly: state.menuInStockOnly,
  });
  const visibleCats = [...new Set(filtered.map(item => item.category || 'Carta'))];
  const fastCount = items.filter(i => Number(i.prep_minutes || 999) <= 10 && i.available).length;
  const lowCount = items.filter(i => typeof i.portions === 'number' && i.portions > 0 && i.portions <= 5).length;

  const tableDue = tableOrders.filter(order => !order.paid).reduce((sum, order) => sum + (order.items || []).reduce((subtotal, item) => subtotal + Number(item.unit_price || 0) * Number(item.qty || 0), 0), 0);
  if (mode === 'table' && (!tableDue || (state.tableCash && tableDue > Number(state.tableCash.total || 0) + 0.005))) state.tableCash = null;
  const canOrder = mode === 'table' || (mode === 'delivery' && data.delivery?.enabled);
  const coverUrl = restaurant.cover_url || '';
  const cover = coverUrl ? `<img class="restaurant-cover-image" src="${e(coverUrl)}" alt="" fetchpriority="high">` : '';
  const onlyTestItem = items.length === 1 && /prueba/i.test(items[0].name || '');

  const menuSections = items.length === 0
    ? '<div class="empty" role="status">Este restaurante todavía no tiene productos publicados. Cargá productos desde Administración después de revisar que estás en la instancia correcta.</div>'
    : visibleCats.length
      ? visibleCats.map(category => `
          <section class="menu-section">
            <div class="menu-section-head">
              <h2>${e(category)}</h2>
              <span class="muted" style="font-size:13px">${filtered.filter(i => (i.category || 'Carta') === category).length} opciones</span>
            </div>
            <div class="menu-list">
              ${filtered.filter(i => (i.category || 'Carta') === category).map(item => renderDishCard(item, {
                currency: restaurant.currency,
                canOrder,
                qty: state.cart[item.id]?.qty || 0,
                flavorsText: state.cart[item.id]?.flavors || '',
                dataPrefix: 'cart',
              })).join('')}
            </div>
          </section>`).join('')
      : `<div class="empty" style="margin:24px 0">No hay platos que coincidan con los filtros. <button class="button secondary small" type="button" data-action="clear-menu-filters" style="margin-left:8px">Ver toda la carta</button></div>`;

  app.innerHTML = `${mode === 'delivery' && !data.delivery?.enabled ? '<div class="narrow"><div class="notice warn" style="margin-top:20px">Este restaurante todavía no recibe pedidos de delivery.</div></div>' : ''}
    <header class="shell site-nav">
      <a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a>
      <div class="panel-actions">
        ${mode === 'table'
          ? `<span class="status ready">Mesa ${e(data.table)}</span>`
          : `<a class="button secondary small" href="${mode === 'delivery' ? `/menu/${e(slugValue)}` : `/delivery/${e(slugValue)}`}" data-link>${mode === 'delivery' ? 'Ver carta' : 'Pedir delivery'}</a>`}
      </div>
    </header>
    <main class="narrow" style="padding-bottom:44px">
      <section class="restaurant-banner ${cover ? 'has-cover' : ''}">
        ${cover}
        <div class="restaurant-banner-content">
          <div class="restaurant-banner-info">
            ${restaurant.logo_url ? `<img class="restaurant-logo" src="${e(restaurant.logo_url)}" alt="Logo de ${e(restaurant.name)}">` : `<div class="restaurant-logo" aria-hidden="true">${e((restaurant.name || 'P').slice(0, 1).toLowerCase())}</div>`}
            <div>
              <span class="eyebrow">${mode === 'delivery' ? 'Delivery directo' : mode === 'table' ? `Mesa ${e(data.table)}` : 'Menú digital'}</span>
              <h1>${e(restaurant.name || 'Restaurante')}</h1>
              ${restaurant.description ? `<p>${e(restaurant.description)}</p>` : ''}
            </div>
          </div>
          ${items.length ? `<div class="banner-stats">
            <span class="banner-stat">${items.length} opciones</span>
            ${fastCount ? `<span class="banner-stat">${fastCount} listas en ≤10 min</span>` : ''}
            ${lowCount ? `<span class="banner-stat">${lowCount} con poco stock</span>` : ''}
          </div>` : ''}
        </div>
      </section>
      ${onlyTestItem ? `<div class="notice warn" style="margin:0 0 14px">La base conectada todavía tiene solo el producto de prueba. Cargá el catálogo revisado para este restaurante desde Administración o abrí la <a href="/preview/cliente" data-link style="font-weight:700">carta de demostración</a>.</div>` : ''}
      ${mode === 'menu' ? '<div class="notice" style="margin:0 0 14px">Para pedir en mesa, abrí el QR de tu mesa o agregá su token como <code>?table=TOKEN</code> a esta URL.</div>' : ''}
      ${mode === 'delivery' && data.delivery ? `<div class="notice delivery-note">Envío ${cash(data.delivery.fee, restaurant.currency)} · mínimo ${cash(data.delivery.min, restaurant.currency)} · tiempo de viaje aprox. ${e(data.delivery.extra_minutes)} min</div>` : ''}
      ${mode === 'table' && state.latestOrder ? `<div class="notice success" role="status" style="margin:0 0 15px"><strong>Pedido #${e(state.latestOrder.id)} recibido.</strong> Ya se envió a cocina. El pago es en efectivo cuando pidas la cuenta.</div>` : ''}
      ${mode === 'table' && tableDue > 0 ? state.tableCash ? `<div class="notice" style="margin:0 0 15px">Avisamos al camarero. Cuenta ${cash(state.tableCash.total, restaurant.currency)} · vuelto ${cash(state.tableCash.change, restaurant.currency)}.</div>` : `<section class="panel-card" style="margin:0 0 15px"><div class="order-row"><div><strong>Cuenta de la mesa</strong><p class="muted" style="margin:4px 0 0">Pago en efectivo · el camarero lleva el vuelto.</p></div><strong>${cash(tableDue, restaurant.currency)}</strong></div><button class="button secondary small" style="margin-top:11px" data-public-action="table-cash" data-due="${Math.round(tableDue * 100) / 100}">Pedir la cuenta</button></section>` : ''}
      ${mode === 'table' && tableOrders.length ? `<section class="menu-section"><h2>Tu mesa</h2><div class="order-list">${tableOrders.map(o => `<article class="order-card"><div class="order-row"><strong>Pedido #${e(o.id)}</strong><span class="status ${e(o.status)}">${e(statusLabel(o.status))}</span></div><div class="order-items">${(o.items || []).map(i => `<div>${e(i.qty)} × ${e(i.name)}${i.delivered ? ' · listo' : ''}</div>`).join('')}</div><p class="muted" style="margin:0">${o.minutes_left ? `Tiempo estimado: ${e(o.minutes_left)} min` : ''}</p>${o.status === 'new' && !o.paid ? `<button class="button secondary xs" style="margin-top:8px" data-public-action="cancel-table" data-id="${e(o.id)}">Cancelar pedido</button>` : ''}</article>`).join('')}</div></section>` : ''}
      ${items.length > 0 ? renderMenuControls({ categories, search: state.menuSearch, activeCategory: state.menuCategory, fastOnly: state.menuFastOnly, inStockOnly: state.menuInStockOnly }) : ''}
      ${menuSections}
      ${canOrder ? renderCartBar({ items, cart: state.cart, currency: restaurant.currency, mode, delivery: data.delivery }) : ''}
      ${mode === 'table' && targets.length ? `<section class="menu-section"><h2>Califica tu pedido</h2><div class="panel-card"><form data-form="feedback" data-token="${e(token)}">${targets.map((target, index) => `<div class="field" style="margin-bottom:12px"><label>${e(target.dish)}</label><select name="stars-${index}"><option value="">Sin calificación</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n} estrellas</option>`).join('')}</select><input name="comment-${index}" placeholder="Comentario opcional" maxlength="500"></div>`).join('')}<button class="button">Enviar opinión</button></form></div></section>` : ''}
    </main>`;
}

async function publicMenu(slugValue, mode, token) {
  stopRealtime();
  const data = mode === 'table' ? await rpc('get_menu', { p_token: token }) : mode === 'delivery' ? await rpc('get_delivery_menu', { p_slug: slugValue }) : await rpc('get_public_menu', { p_slug: slugValue });
  if (!data) { app.innerHTML = `<main class="narrow"><div class="empty" style="margin-top:50px">No encontramos este menú. Revisa el enlace o el código QR.</div></main>`; return; }
  state.menu = data;
  state.menuContext = { slugValue, mode, token };
  const restaurant = data.restaurant || {};
  const title = restaurant.seo_title || restaurant.name || 'Menú';
  const description = restaurant.seo_description || restaurant.description || `Menú de ${restaurant.name || 'restaurante'} con pedidos por QR y delivery.`;
  seo(`${title}${mode === 'delivery' ? ' · Delivery' : ''}`, description, restaurant.cover_url || restaurant.logo_url);
  const items = data.items || [];
  const categories = [...new Set(items.map(item => item.category || 'Carta'))];
  let tableOrders = [];
  let targets = [];
  if (mode === 'table') {
    try { tableOrders = await rpc('get_table_orders', { p_token: token }) || []; targets = await rpc('get_feedback_targets', { p_token: token }) || []; }
    catch (error) { console.warn('No se pudo cargar el estado de la mesa', error); }
  }
  state.menu.feedbackTargets = targets;
  state.menu.tableOrders = tableOrders;
  renderLoadedPublicMenu(slugValue, mode, token, tableOrders, targets);

  const structured = {
    '@context': 'https://schema.org', '@type': 'Restaurant', name: restaurant.name, description,
    url: `${location.origin}${route()}`, image: [restaurant.cover_url, restaurant.logo_url].filter(Boolean),
    hasMenu: { '@type': 'Menu', hasMenuSection: categories.map(category => ({ '@type': 'MenuSection', name: category, hasMenuItem: items.filter(i => (i.category || 'Carta') === category).map(item => ({ '@type': 'MenuItem', name: item.name, description: item.description || item.ingredients || '', offers: { '@type': 'Offer', price: Number(item.price), priceCurrency: restaurant.currency || 'ARS' } })) })) },
  };
  let jsonLd = document.getElementById('restaurant-jsonld');
  if (!jsonLd) { jsonLd = document.createElement('script'); jsonLd.id = 'restaurant-jsonld'; jsonLd.type = 'application/ld+json'; document.head.append(jsonLd); }
  jsonLd.textContent = JSON.stringify(structured);

  if (mode === 'table') {
    clearInterval(poller);
    let previous = JSON.stringify(tableOrders);
    poller = setInterval(async () => {
      try {
        const latest = await rpc('get_table_orders', { p_token: token }) || [];
        const current = JSON.stringify(latest);
        if (current !== previous) { previous = current; await publicMenu(null, 'table', token); }
      } catch (error) { console.warn('No se pudo actualizar el estado de la mesa', error); }
    }, 10000);
  }
}

function setCart(id, delta) {
  state.latestOrder = null;
  const item = state.menu?.items?.find(i => i.id === id);
  const maxQty = typeof item?.portions === 'number' ? Math.max(0, item.portions) : 50;
  const current = state.cart[id] || { qty: 0, flavors: '' };
  current.qty = Math.max(0, Math.min(maxQty, current.qty + Number(delta)));
  if (!current.qty) delete state.cart[id]; else state.cart[id] = current;
}

async function deliveryCheckout() {
  const data = state.menu;
  if (!data?.restaurant?.slug) throw new Error('No se pudo identificar este restaurante.');
  const items = data.items || [];
  const chosen = Object.entries(state.cart).filter(([, item]) => item.qty > 0);
  if (!chosen.length) throw new Error('Agrega al menos un plato.');
  const selections = chosen.map(([id, item]) => {
    const product = items.find(i => i.id === id);
    const flavors = product?.bowls ? item.flavors.split(',').map(x => x.trim()).filter(Boolean) : [];
    if (product?.bowls && flavors.length !== item.qty) throw new Error(`Completa un sabor por cada unidad de ${product.name}.`);
    return { item_id: id, qty: item.qty, flavors };
  });
  document.querySelector('#checkout')?.remove();
  app.insertAdjacentHTML('beforeend', `<dialog id="checkout"><form method="dialog" class="auth-card" style="margin:0"><button class="button secondary xs" style="float:right" value="close">Cerrar</button><span class="eyebrow">Último paso</span><h1 style="font-size:26px">Datos de entrega</h1><div class="form-grid"><div class="field full"><label>Nombre</label><input name="name" autocomplete="name" required></div><div class="field"><label>Teléfono</label><input name="phone" type="tel" autocomplete="tel" required></div><div class="field"><label>Dirección</label><input name="address" autocomplete="street-address" required></div><div class="field full"><label>Referencia</label><input name="reference"></div><div class="field full"><label for="delivery-pay">Forma de pago</label><select id="delivery-pay" name="pay"><option value="cash">Efectivo al recibir</option><option value="online" disabled>Tarjeta / Mercado Pago · pasarela aún no configurada</option></select></div><div class="field full"><label>¿Con cuánto vas a pagar?</label><input name="cash" type="number" step="0.01" min="0" required></div><p class="field full muted" style="font-size:13px">Supabase calcula el total con envío y valida el stock disponible.</p><button class="button field full" type="button" data-public-action="place-delivery">Confirmar pedido en efectivo</button><div class="field full" id="checkout-error" role="alert"></div></div><input type="hidden" name="items" value="${e(JSON.stringify(selections))}"></form></dialog>`);
  const dlg = document.querySelector('#checkout');
  dlg.showModal();
  dlg.addEventListener('close', () => dlg.remove(), { once: true });
}

async function tableCheckout(token) {
  const items = state.menu?.items || [];
  const chosen = Object.entries(state.cart).filter(([, item]) => item.qty > 0);
  if (!chosen.length) throw new Error('Agrega al menos un plato.');
  const selections = chosen.map(([id, item]) => {
    const product = items.find(i => i.id === id);
    const flavors = product?.bowls ? item.flavors.split(',').map(x => x.trim()).filter(Boolean) : [];
    if (product?.bowls && flavors.length !== item.qty) throw new Error(`Completa un sabor por cada unidad de ${product.name}.`);
    return { item_id: id, qty: item.qty, flavors };
  });
  const subtotal = chosen.reduce((sum, [id, item]) => sum + Number(items.find(x => x.id === id)?.price || 0) * item.qty, 0);
  const details = chosen.map(([id, item]) => {
    const product = items.find(x => x.id === id);
    return `<div>${e(item.qty)} × ${e(product?.name || 'Producto')} · ${cash(Number(product?.price || 0) * item.qty, state.menu.restaurant.currency)}</div>`;
  }).join('');
  document.querySelector('#table-checkout')?.remove();
  app.insertAdjacentHTML('beforeend', `<dialog id="table-checkout"><form method="dialog" class="auth-card" style="margin:0"><button class="button secondary xs" style="float:right" value="close">Cerrar</button><span class="eyebrow">Mesa ${e(state.menu.table)}</span><h1 style="font-size:26px">Confirmar pedido</h1><div class="order-items">${details}</div><div class="order-row"><strong>Subtotal</strong><strong>${cash(subtotal, state.menu.restaurant.currency)}</strong></div><div class="field full" style="margin-top:15px"><label>Forma de pago</label><div class="notice">Efectivo al pedir la cuenta. El camarero registra el cobro al final.</div></div><button class="button field full" style="margin-top:14px" type="button" data-public-action="place-table" data-token="${e(token)}" data-items="${e(JSON.stringify(selections))}">Confirmar pedido</button><div class="field full" id="table-checkout-error" role="alert"></div></form></dialog>`);
  const dlg = document.querySelector('#table-checkout');
  dlg.showModal();
  dlg.addEventListener('close', () => dlg.remove(), { once: true });
}

async function submitTableOrder(button) {
  const dialog = document.querySelector('#table-checkout');
  const errorEl = dialog?.querySelector('#table-checkout-error');
  markBusy(button, true, 'Enviando…');
  let id;
  try {
    id = await rpc('place_order', { p_token: decodeURIComponent(button.dataset.token), p_items: JSON.parse(button.dataset.items) });
  } catch (error) {
    if (errorEl) errorEl.innerHTML = `<div class="notice error">${fmtError(error)}</div>`;
    else throw error;
    markBusy(button, false);
    return;
  }
  state.cart = {};
  state.latestOrder = { id };
  dialog?.close();
  markBusy(button, false);
  try { await publicMenu(null, 'table', decodeURIComponent(button.dataset.token)); }
  catch { app.innerHTML = `<main class="narrow"><div class="notice" style="margin-top:30px">El pedido #${e(id)} se registró. No se pudo actualizar la carta; vuelve a cargar esta página para ver la mesa.</div><button class="button secondary" style="margin-top:12px" data-action="refresh">Volver a cargar</button></main>`; }
}

async function submitDelivery(button) {
  const dialog = document.querySelector('#checkout'); const form = dialog?.querySelector('form');
  if (!form || !form.reportValidity()) return;
  const values = Object.fromEntries(new FormData(form));
  const errorEl = dialog.querySelector('#checkout-error');
  if (values.pay !== 'cash') { errorEl.innerHTML = '<div class="notice error">El pago online todavía no está configurado. Elige efectivo.</div>'; return; }
  if (!values.cash || Number(values.cash) <= 0) { errorEl.innerHTML = '<div class="notice error">Indica cuánto efectivo vas a entregar.</div>'; return; }
  markBusy(button, true, 'Enviando…');
  try {
    const result = await rpc('place_delivery_order', { p_slug: state.menu.restaurant.slug, p_items: JSON.parse(values.items), p_customer: { name: values.name, phone: values.phone, address: values.address, reference: values.reference, pay: 'cash', cash: Number(values.cash) } });
    state.cart = {};
    dialog?.close();
    go(`/seguimiento/${encodeURIComponent(result.tracking_token)}`);
  } catch (error) { errorEl.innerHTML = `<div class="notice error">${fmtError(error)}</div>`; }
  finally { markBusy(button, false); }
}

async function tracking(token) {
  stopRealtime(); seo('Seguimiento del pedido · Paneto', 'Consulta el estado de tu pedido de delivery.');
  const refresh = async () => {
    try {
      const data = await rpc('get_delivery_order', { p_token: token });
      if (!data) { app.innerHTML = '<main class="narrow"><div class="empty" style="margin-top:40px">El enlace de seguimiento no es válido.</div></main>'; return; }
      const steps = ['new', 'preparing', 'ready', 'on_the_way', 'delivered'];
      const ix = steps.indexOf(data.status);
      app.innerHTML = `<header class="shell site-nav"><a class="brand" href="/" data-link><span class="brand-mark">p</span>paneto</a></header><main class="narrow"><div class="page-head"><span class="eyebrow">Pedido #${e(data.id)}</span><h1>Seguimiento</h1><p>El estado se actualiza automáticamente.</p></div>${data.status === 'awaiting_payment' ? '<div class="notice warn">Este pedido espera un pago online. El restaurante aún debe configurar su proveedor para completar el cobro.</div>' : ''}<section class="panel-card"><div class="order-row"><h2>${e(statusLabel(data.status))}</h2><span class="status ${e(data.status)}">${e(statusLabel(data.status))}</span></div>${data.minutes_left ? `<p>Tiempo estimado restante: <strong>${e(data.minutes_left)} min</strong></p>` : ''}<div class="tl" style="display:flex;gap:5px;margin:20px 0">${steps.map((step, i) => `<span style="flex:1;text-align:center;border-top:3px solid ${i <= ix ? '#356b4f' : '#dfe1d7'};padding-top:7px;font-size:11px">${e(statusLabel(step))}</span>`).join('')}</div><div class="order-items">${itemLines(data.items)}</div><p><strong>Total:</strong> ${cash(data.total, data.currency)} · envío ${cash(data.fee, data.currency)}</p>${data.pay_method === 'cash' ? `<div class="notice warn">Pago en efectivo · vuelto ${cash(data.change_due, data.currency)}</div>` : '<div class="notice">Pago online</div>'}${data.status === 'new' ? `<button class="button secondary small" style="margin-top:12px" data-public-action="cancel-delivery" data-token="${e(token)}">Cancelar pedido</button>` : ''}</section></main>`;
    } catch (error) { app.innerHTML = `<main class="narrow"><div class="notice error">${fmtError(error)}</div></main>`; }
  };
  await refresh(); clearInterval(poller); poller = setInterval(refresh, 10000);
}

async function renderRoute() {
  clearInterval(poller); stopRealtime();
  const path = route();
  if (path !== activePath) {
    state.cart = {}; state.tableCash = null; state.menuSearch = ''; state.menuCategory = 'all'; state.menuFastOnly = false; state.menuInStockOnly = false;
    activePath = path;
  }
  try {
    if (path === '/') return marketing();
    const preview = path.match(/^\/preview\/(cliente|delivery|admin|cocina|salon|reparto)$/);
    if (preview) {
      seo(`${preview[1]} · Demo interactiva Paneto`, 'Demostración interactiva de Paneto con datos de ejemplo locales.');
      const query = new URLSearchParams(location.search);
      app.innerHTML = await renderPreview(preview[1], query.get('role') || '', query.get('tab') || '');
      return;
    }
    if (['/admin', '/cocina', '/salon', '/reparto'].includes(path)) loading('Verificando sesión y permisos…');
    else if (/^\/(menu|m|delivery|seguimiento)\//.test(path)) loading('Cargando información…');
    if (path === '/login') {
      if (supabase) { const { user, memberships } = await getSignedInStaff(); if (user && memberships.length) { go(roleRoute(memberships[0].role), true); return; } }
      return loginPage();
    }
    const match = path.match(/^\/menu\/([^/]+)$/);
    if (match) {
      const tableToken = new URLSearchParams(location.search).get('table');
      return await publicMenu(decodeURIComponent(match[1]), tableToken ? 'table' : 'menu', tableToken || undefined);
    }
    const delivery = path.match(/^\/delivery\/([^/]+)$/); if (delivery) return await publicMenu(decodeURIComponent(delivery[1]), 'delivery');
    const table = path.match(/^\/m\/([^/]+)$/); if (table) return await publicMenu(null, 'table', decodeURIComponent(table[1]));
    const track = path.match(/^\/seguimiento\/([^/]+)$/); if (track) return await tracking(decodeURIComponent(track[1]));
    if (['/admin', '/cocina', '/salon', '/reparto'].includes(path)) return await privatePanel(path);
    app.innerHTML = `<main class="narrow"><div class="empty" style="margin-top:50px">Esta página no existe. <a href="/" data-link>Volver al inicio</a></div></main>`;
  } catch (error) {
    app.innerHTML = `<main class="narrow"><div class="notice error" style="margin-top:30px">${fmtError(error)}</div><button class="button secondary" style="margin-top:12px" data-action="refresh">Volver a cargar</button></main>`;
  }
}

function formValues(form) { return Object.fromEntries(new FormData(form)); }
function currentTableToken() {
  if (route().startsWith('/m/')) return decodeURIComponent(route().split('/')[2]);
  return new URLSearchParams(location.search).get('table') || '';
}
const refresh = () => renderRoute();

function rerenderRealMenu() {
  const ctx = state.menuContext;
  if (ctx && state.menu) renderLoadedPublicMenu(ctx.slugValue, ctx.mode, ctx.token, state.menu.tableOrders || [], state.menu.feedbackTargets || []);
}

app.addEventListener('click', async event => {
  const link = event.target.closest('[data-link]');
  if (link) { event.preventDefault(); go(link.getAttribute('href')); return; }

  if (handlePreviewClick(event, refresh)) return;

  const panelTab = event.target.closest('[data-panel-tab]');
  if (panelTab) { event.preventDefault(); state.panelTab = panelTab.dataset.panelTab; go(`${route()}?tab=${state.panelTab}`); return; }

  const closeModal = event.target.closest('[data-close-modal]');
  if (closeModal) { closeModal.closest('dialog')?.close(); return; }

  const openDish = event.target.closest('[data-open-dish]');
  if (openDish && state.menu) {
    const id = openDish.dataset.openDish;
    const item = state.menu.items?.find(i => i.id === id);
    if (!item) return;
    document.querySelector('#dish-detail-dialog')?.remove();
    const cartEntry = state.cart[id] || { qty: 0, flavors: '' };
    const canOrder = state.menuContext?.mode === 'table' || (state.menuContext?.mode === 'delivery' && state.menu.delivery?.enabled);
    document.body.insertAdjacentHTML('beforeend', renderDishDetailDialog(item, {
      currency: state.menu.restaurant?.currency,
      canOrder,
      qty: cartEntry.qty,
      flavors: state.menu.flavors || [],
      flavorsText: cartEntry.flavors,
      addAttr: 'data-modal-add',
    }));
    const dlg = document.querySelector('#dish-detail-dialog');
    dlg.showModal();
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    return;
  }

  const menuCat = event.target.closest('[data-menu-category]');
  if (menuCat) { state.menuCategory = menuCat.dataset.menuCategory; rerenderRealMenu(); return; }

  const menuFilter = event.target.closest('[data-menu-filter]');
  if (menuFilter) {
    if (menuFilter.dataset.menuFilter === 'fast') state.menuFastOnly = !state.menuFastOnly;
    if (menuFilter.dataset.menuFilter === 'instock') state.menuInStockOnly = !state.menuInStockOnly;
    rerenderRealMenu();
    return;
  }

  const stockFilter = event.target.closest('[data-stock-filter]');
  if (stockFilter) { state.stockFilter = stockFilter.dataset.stockFilter; await privatePanel(route()); return; }

  const button = event.target.closest('button');
  if (!button) return;
  try {
    if (button.dataset.action === 'logout') { await signOutStaff(); sessionStorage.removeItem('paneto_restaurant'); go('/login', true); }
    else if (button.dataset.action === 'refresh' || button.dataset.orderAction === 'reload') refresh();
    else if (button.dataset.action === 'clear-menu-filters') { state.menuSearch = ''; state.menuCategory = 'all'; state.menuFastOnly = false; state.menuInStockOnly = false; rerenderRealMenu(); }
    else if (button.dataset.cart) { setCart(button.dataset.cart, button.dataset.delta); rerenderRealMenu(); }
    else if (button.dataset.publicAction === 'checkout') {
      const token = currentTableToken();
      if (token) await tableCheckout(token); else await deliveryCheckout();
    }
    else if (button.dataset.publicAction === 'place-table') await submitTableOrder(button);
    else if (button.dataset.publicAction === 'place-delivery') await submitDelivery(button);
    else if (button.dataset.publicAction === 'cancel-table') {
      if (!confirm('¿Cancelar este pedido?')) return;
      const token = currentTableToken();
      await rpc('cancel_table_order', { p_token: token, p_order: Number(button.dataset.id) });
      await publicMenu(null, 'table', token);
    }
    else if (button.dataset.publicAction === 'table-cash') {
      markBusy(button, true, 'Avisando…');
      const token = currentTableToken();
      const result = await rpc('request_cash', { p_token: token, p_cash: Number(button.dataset.due), p_tip: 0 });
      state.tableCash = result;
      await publicMenu(null, 'table', token);
    }
    else if (button.dataset.publicAction === 'cancel-delivery') {
      if (!confirm('¿Cancelar este pedido?')) return;
      await rpc('cancel_delivery_order', { p_token: button.dataset.token });
      await tracking(button.dataset.token);
    }
    else if (button.dataset.orderAction) {
      const action = button.dataset.orderAction; const id = Number(button.dataset.id);
      markBusy(button, true, 'Guardando…');
      if (action === 'status') await rpc('set_order_status', { p_order: id, p_status: button.dataset.status });
      else if (action === 'done') await rpc('mark_item_done', { p_item: id });
      else if (action === 'delay') await rpc('add_item_delay', { p_item: id, p_minutes: 5 });
      else if (action === 'undelay') await rpc('add_item_delay', { p_item: id, p_minutes: -5 });
      else if (action === 'auto') await rpc('auto_assign', { p_rest: state.profile.restaurant_id });
      else if (action === 'cancel') { if (!confirm('¿Cancelar este pedido?')) { markBusy(button, false); return; } await rpc('cancel_order', { p_order: id }); }
      else if (action === 'cash') await rpc('close_cash_request', { p_request: button.dataset.id });
      else if (action === 'take') await rpc('driver_take', { p_order: id });
      else if (action === 'deliver') await rpc('driver_deliver', { p_order: id });
      await privatePanel(route());
    }
  } catch (error) {
    const dialogError = document.querySelector('#checkout-error');
    if (dialogError) dialogError.innerHTML = `<div class="notice error">${fmtError(error)}</div>`;
    else app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error" role="alert" style="margin-top:12px">${fmtError(error)}</div>`);
    if (button) markBusy(button, false);
  }
});

// Delegated clicks on body for <dialog> modals rendered directly in document.body
document.body.addEventListener('click', async event => {
  if (location.pathname.startsWith('/preview/')) {
    if (event.target.closest('[data-close-modal], [data-pick-flavor], [data-demo-modal-add]')) {
      handlePreviewClick(event, refresh);
    }
    return;
  }
  const closeModal = event.target.closest('[data-close-modal]');
  if (closeModal) { closeModal.closest('dialog')?.close(); return; }

  const pickFlavor = event.target.closest('[data-pick-flavor]');
  if (pickFlavor) {
    const input = document.querySelector('[data-modal-flavors]');
    const bowls = Number(pickFlavor.closest('[data-bowls]')?.dataset.bowls || 2);
    if (input) {
      const current = input.value.split(/\s*\+\s*/).map(s => s.trim()).filter(Boolean);
      const val = pickFlavor.dataset.pickFlavor;
      if (current.length < bowls) current.push(val); else current[current.length - 1] = val;
      input.value = current.join(' + ');
      pickFlavor.classList.add('selected');
    }
    return;
  }

  const modalAdd = event.target.closest('[data-modal-add]');
  if (modalAdd && state.menu) {
    const id = modalAdd.dataset.modalAdd;
    const item = state.menu.items?.find(i => i.id === id);
    if (!item) return;
    const entry = state.cart[id] || { qty: 0, flavors: '' };
    const maxQty = typeof item.portions === 'number' ? item.portions : 50;
    if (entry.qty >= maxQty) return;
    if (item.bowls) {
      const flavorInput = document.querySelector('[data-modal-flavors]');
      const val = flavorInput?.value?.trim();
      if (!val) return;
      entry.flavors = entry.flavors ? `${entry.flavors}, ${val}` : val;
    }
    entry.qty += 1;
    state.cart[id] = entry;
    state.latestOrder = null;
    document.querySelector('#dish-detail-dialog')?.close();
    rerenderRealMenu();
  }
});

app.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    const card = event.target.closest('[data-open-dish]');
    if (card) { event.preventDefault(); card.click(); }
  }
});

app.addEventListener('input', event => {
  if (handlePreviewInput(event, refresh)) return;
  if (event.target.matches('[data-menu-search]')) {
    state.menuSearch = event.target.value;
    rerenderRealMenu();
    const input = document.querySelector('[data-menu-search]');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    return;
  }
  const id = event.target.dataset.cartFlavors;
  if (id && state.cart[id]) state.cart[id].flavors = event.target.value;
});

app.addEventListener('change', async event => {
  if (handlePreviewChange(event, refresh)) return;
  const select = event.target;
  try {
    if (select.dataset.restaurant) {
      sessionStorage.setItem('paneto_restaurant', select.value); await renderRoute();
    } else if (select.dataset.assignItem) {
      await rpc('assign_item', { p_item: Number(select.dataset.assignItem), p_user: select.value || null }); await privatePanel(route());
    } else if (select.dataset.staffRole) {
      if (select.dataset.staffRole === state.profile.user_id && select.value !== 'owner') throw new Error('Conserva al menos una cuenta de dueño activa para este restaurante.');
      const { error } = await supabase.from('staff').update({ role: select.value }).eq('user_id', select.dataset.staffRole).eq('restaurant_id', state.profile.restaurant_id);
      if (error) throw error; await privatePanel(route());
    }
  } catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
});

document.body.addEventListener('submit', async event => {
  if (event.target.closest('form[data-demo-form]')) {
    handlePreviewSubmit(event, refresh);
    return;
  }
  const form = event.target.closest('form[data-form]'); if (!form) return;
  event.preventDefault(); const values = formValues(form); const submit = form.querySelector('[type="submit"],button:not([value="close"])'); markBusy(submit, true);
  try {
    const kind = form.dataset.form;
    if (kind === 'login') {
      const { error } = await signInStaff(values.email, values.password); if (error) throw error;
      const { memberships } = await getSignedInStaff(); if (!memberships.length) throw new Error('La cuenta inició sesión, pero todavía no está asignada a un restaurante.');
      go(roleRoute(memberships[0].role), true);
    } else if (kind === 'feedback') {
      const entries = [...form.querySelectorAll('select[name^="stars-"]')].map((select, index) => ({ dish: state.menu.feedbackTargets?.[index]?.dish, stars: select.value ? Number(select.value) : null, comment: form.elements[`comment-${index}`]?.value || '', reasons: [] })).filter(x => x.dish);
      if (!entries.length) throw new Error('No hay platos disponibles para calificar.');
      await rpc('submit_feedback', { p_token: form.dataset.token, p_entries: entries }); await publicMenu(null, 'table', form.dataset.token);
    } else if (kind === 'menu-add') {
      const row = { restaurant_id: state.profile.restaurant_id, name: values.name.trim(), category: values.category.trim(), price: Number(values.price), prep_minutes: Number(values.prep_minutes), batch_size: Number(values.batch_size || 4), description: values.description.trim() || null, image_url: values.image_url.trim() || null, ingredients: values.ingredients.trim() || null, allergens: values.allergens.trim() || null, available: true };
      const { error } = await supabase.from('menu_items').insert(row); if (error) throw error; await privatePanel(route());
    } else if (kind === 'menu-edit') {
      const row = { name: values.name.trim(), category: values.category.trim(), price: Number(values.price), prep_minutes: Number(values.prep_minutes), batch_size: Number(values.batch_size || 4), description: values.description.trim() || null, image_url: values.image_url.trim() || null, ingredients: values.ingredients.trim() || null, allergens: values.allergens.trim() || null };
      const { error } = await supabase.from('menu_items').update(row).eq('id', form.dataset.id).eq('restaurant_id', state.profile.restaurant_id); if (error) throw error; form.closest('dialog')?.close(); await privatePanel(route());
    } else if (kind === 'flavor-add') {
      const { error } = await supabase.from('flavors').insert({ restaurant_id: state.profile.restaurant_id, name: values.name.trim() }); if (error) throw error; await privatePanel(route());
    } else if (kind === 'recipe-add') {
      const { error } = await supabase.from('recipes').upsert({ menu_item_id: values.menu_item_id, stock_item_id: values.stock_item_id, qty: Number(values.qty) }, { onConflict: 'menu_item_id,stock_item_id' }); if (error) throw error; await privatePanel(route());
    } else if (kind === 'staff-add') {
      const { error } = await supabase.from('staff').insert({ user_id: values.user_id.trim(), restaurant_id: state.profile.restaurant_id, role: values.role, display_name: values.display_name.trim() }); if (error) throw error; await privatePanel(route());
    } else if (kind === 'restaurant') {
      const { error } = await supabase.from('restaurants').update({ name: values.name.trim(), slug: slug(values.slug), description: values.description.trim() || null, cover_url: values.cover_url.trim() || null, logo_url: values.logo_url.trim() || null, seo_title: values.seo_title.trim() || null, seo_description: values.seo_description.trim() || null, currency: values.currency.trim().toUpperCase() }).eq('id', state.profile.restaurant_id); if (error) throw error; await renderRoute();
    } else if (kind === 'delivery-settings') {
      const { error } = await supabase.from('restaurants').update({ delivery_enabled: form.elements.delivery_enabled.checked, delivery_fee: Number(values.delivery_fee), delivery_min: Number(values.delivery_min), delivery_extra_minutes: Number(values.delivery_extra_minutes) }).eq('id', state.profile.restaurant_id); if (error) throw error; await renderRoute();
    } else if (kind === 'stock-add') {
      const { error } = await supabase.from('stock_items').insert({ restaurant_id: state.profile.restaurant_id, name: values.name.trim(), unit: values.unit, qty: Number(values.qty), min_qty: Number(values.min_qty) }); if (error) throw error; await privatePanel(route());
    } else if (kind === 'stock-edit') {
      const { error } = await supabase.from('stock_items').update({ qty: Math.max(0, Number(values.qty)), min_qty: Math.max(0, Number(values.min_qty)) }).eq('id', form.dataset.id).eq('restaurant_id', state.profile.restaurant_id); if (error) throw error; form.closest('dialog')?.close(); await privatePanel(route());
    } else if (kind === 'table-add') {
      const { error } = await supabase.from('dining_tables').insert({ restaurant_id: state.profile.restaurant_id, number: Number(values.number) }); if (error) throw error; await privatePanel(route());
    }
  } catch (error) {
    const message = `<div class="notice error" role="alert">${fmtError(error)}</div>`;
    if (form.closest('dialog')) { const target = form.querySelector('#checkout-error'); if (target) target.innerHTML = message; else form.insertAdjacentHTML('beforeend', message); }
    else form.insertAdjacentHTML('beforeend', message);
    markBusy(submit, false);
  }
});

app.addEventListener('click', async event => {
  if (location.pathname.startsWith('/preview/')) return;
  const edit = event.target.closest('[data-menu-edit]');
  if (edit) {
    try {
      const { data, error } = await supabase.from('menu_items').select('*').eq('id', edit.dataset.menuEdit).eq('restaurant_id', state.profile.restaurant_id).single(); if (error) throw error;
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<form method="dialog" class="modal-card" data-form="menu-edit" data-id="${e(data.id)}" style="padding:24px"><button class="modal-close" type="button" data-close-modal aria-label="Cerrar">×</button><span class="eyebrow">Carta</span><h2 style="margin:4px 0 14px">Editar plato</h2><div class="form-grid"><div class="field"><label>Nombre</label><input name="name" value="${e(data.name)}" required></div><div class="field"><label>Categoría</label><input name="category" value="${e(data.category)}" required></div><div class="field"><label>Precio</label><input name="price" type="number" min="0" step="0.01" value="${e(data.price)}" required></div><div class="field"><label>Preparación (min)</label><input name="prep_minutes" type="number" min="1" value="${e(data.prep_minutes)}" required></div><div class="field"><label>Tanda simultánea</label><input name="batch_size" type="number" min="1" value="${e(data.batch_size || 4)}" required></div><div class="field"><label>Alérgenos</label><input name="allergens" value="${e(data.allergens || '')}"></div><div class="field full"><label>Ingredientes</label><input name="ingredients" value="${e(data.ingredients || '')}"></div><div class="field full"><label>Descripción</label><textarea name="description">${e(data.description || '')}</textarea></div><div class="field full"><label>Imagen</label><input name="image_url" type="url" value="${e(data.image_url || '')}"></div><button class="button field full" type="submit">Guardar cambios</button></div></form>`;
      document.body.append(dialog);
      dialog.showModal();
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
    } catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const stockEdit = event.target.closest('[data-stock-edit]');
  if (stockEdit) {
    try {
      const { data, error } = await supabase.from('stock_items').select('*').eq('id', stockEdit.dataset.stockEdit).eq('restaurant_id', state.profile.restaurant_id).single(); if (error) throw error;
      const dialog = document.createElement('dialog');
      dialog.innerHTML = `<form method="dialog" class="modal-card" data-form="stock-edit" data-id="${e(data.id)}" style="padding:24px"><button class="modal-close" type="button" data-close-modal aria-label="Cerrar">×</button><span class="eyebrow">Ajuste de stock</span><h2 style="margin:4px 0 14px">${e(data.name)}</h2><div class="form-grid"><div class="field"><label>Cantidad actual (${e(data.unit)})</label><input name="qty" type="number" min="0" step="0.001" value="${e(data.qty)}" required></div><div class="field"><label>Alerta bajo mínimo (${e(data.unit)})</label><input name="min_qty" type="number" min="0" step="0.001" value="${e(data.min_qty)}" required></div><button class="button field full" type="submit">Guardar stock</button></div></form>`;
      document.body.append(dialog);
      dialog.showModal();
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
    } catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const toggle = event.target.closest('[data-menu-toggle]');
  if (toggle) {
    try { const { error } = await supabase.from('menu_items').update({ available: toggle.dataset.available !== 'true' }).eq('id', toggle.dataset.menuToggle).eq('restaurant_id', state.profile.restaurant_id); if (error) throw error; await privatePanel(route()); }
    catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const flavor = event.target.closest('[data-flavor-toggle]');
  if (flavor) {
    try { const { error } = await supabase.from('flavors').update({ available: flavor.dataset.available !== 'true' }).eq('id', flavor.dataset.flavorToggle).eq('restaurant_id', state.profile.restaurant_id); if (error) throw error; await privatePanel(route()); }
    catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const menuDelete = event.target.closest('[data-menu-delete]');
  if (menuDelete && confirm('¿Eliminar este plato del menú?')) {
    try { const { error } = await supabase.from('menu_items').delete().eq('id', menuDelete.dataset.menuDelete).eq('restaurant_id', state.profile.restaurant_id); if (error) throw error; await privatePanel(route()); }
    catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const recipeDelete = event.target.closest('[data-recipe-delete]');
  if (recipeDelete) {
    try { const { error } = await supabase.from('recipes').delete().eq('menu_item_id', recipeDelete.dataset.recipeDelete).eq('stock_item_id', recipeDelete.dataset.stockId); if (error) throw error; await privatePanel(route()); }
    catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const stock = event.target.closest('[data-stock-delta]');
  if (stock) {
    try { await rpc('adjust_stock', { p_stock: stock.dataset.stockDelta, p_delta: Number(stock.dataset.delta) }); await privatePanel(route()); }
    catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
  const remove = event.target.closest('[data-staff-delete]');
  if (remove && confirm('¿Quitar a esta persona del restaurante?')) {
    try { const { error } = await supabase.from('staff').delete().eq('user_id', remove.dataset.staffDelete).eq('restaurant_id', state.profile.restaurant_id); if (error) throw error; await privatePanel(route()); }
    catch (error) { app.insertAdjacentHTML('afterbegin', `<div class="narrow notice error">${fmtError(error)}</div>`); }
  }
});

window.addEventListener('popstate', renderRoute);
if (supabase) supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') { state.profile = null; if (['/admin', '/cocina', '/salon', '/reparto'].includes(route())) go('/login', true); }
});
renderRoute();
