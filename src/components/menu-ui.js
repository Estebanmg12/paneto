// Componentes visuales compartidos entre la carta real (Supabase) y la demostración interactiva (/preview/*).

export const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export function formatMoney(value, currency = 'ARS') {
  try {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: currency || 'ARS',
      maximumFractionDigits: currency === 'ARS' ? 0 : 2,
    }).format(Number(value || 0));
  } catch {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 0,
    }).format(Number(value || 0));
  }
}

export const iconClock = () => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
export const iconSearch = () => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;
export const iconAlert = () => `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
export const iconBox = () => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`;

const iconSalad = () => `<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 21h10"/><path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/><path d="M11.38 12a2.4 2.4 0 0 1-.4-4.77 2.4 2.4 0 0 1 3.2-2.77 2.4 2.4 0 0 1 3.47-.63 2.4 2.4 0 0 1 3.37 3.37 2.4 2.4 0 0 1-1.1 3.7 2.51 2.51 0 0 1 .03 1.1"/><path d="m13 12 4-4"/></svg>`;
const iconIceCream = () => `<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11"/><path d="M17 7A5 5 0 0 0 7 7"/><path d="M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4"/></svg>`;
const iconPlate = () => `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;

export function dishStockState(item) {
  const hasPortions = typeof item.portions === 'number';
  if (!item.available || (hasPortions && item.portions <= 0)) {
    return { kind: 'out', label: 'Agotado', shortLabel: 'Agotado', maxQty: 0 };
  }
  if (hasPortions && item.portions <= 5) {
    return {
      kind: 'low',
      label: `¡Quedan ${item.portions}!`,
      shortLabel: `Quedan ${item.portions}`,
      maxQty: item.portions,
    };
  }
  if (hasPortions) {
    return {
      kind: 'ok',
      label: `Stock: ${item.portions} disp.`,
      shortLabel: `${item.portions} disp.`,
      maxQty: Math.min(50, item.portions),
    };
  }
  return { kind: 'unlimited', label: 'Disponible', shortLabel: 'Disponible', maxQty: 50 };
}

export function renderDishMedia(item, stock, extraClass = '') {
  const isSweet = Boolean(item.bowls) || /helado|cucurucho|vaso/i.test(item.name || '');
  const isSalad = /ensalada|bowl/i.test(item.category || item.name || '');
  const badge = stock.kind === 'out'
    ? `<span class="dish-badge-float out">Agotado</span>`
    : stock.kind === 'low'
      ? `<span class="dish-badge-float low">Quedan ${h(item.portions)}</span>`
      : '';
  const inner = item.image_url
    ? `<img class="dish-image" src="${h(item.image_url)}" alt="${h(item.name)}" loading="lazy">`
    : `<div class="dish-placeholder ${isSweet ? 'sweet' : ''}" aria-hidden="true">${isSweet ? iconIceCream() : isSalad ? iconSalad() : iconPlate()}</div>`;
  return `<div class="dish-media ${extraClass}">${inner}${badge}</div>`;
}

export function renderDishCard(item, { currency = 'ARS', canOrder = false, qty = 0, flavorsText = '', dataPrefix = 'cart' }) {
  const stock = dishStockState(item);
  const prep = Number(item.prep_minutes || 0);
  const eta = Number(item.eta || prep || 0);
  const hasQueue = eta > prep && prep > 0;
  const ingredients = String(item.ingredients || '').trim();
  const allergens = String(item.allergens || '').trim();
  const atMax = stock.maxQty > 0 && qty >= stock.maxQty;

  const prepPill = prep > 0
    ? `<span class="meta-pill time" title="Tiempo de preparación en cocina">${iconClock()} ${h(prep)} min</span>`
    : '';
  const queuePill = hasQueue
    ? `<span class="meta-pill queue" title="Incluye pedidos actualmente en fila">Espera ~${h(eta)} min</span>`
    : '';
  const stockPill = stock.kind === 'out'
    ? `<span class="meta-pill stock-out">Sin stock</span>`
    : stock.kind === 'low'
      ? `<span class="meta-pill stock-low">${iconBox()} ${h(stock.label)}</span>`
      : stock.kind === 'ok'
        ? `<span class="meta-pill stock-ok">${iconBox()} ${h(stock.shortLabel)}</span>`
        : '';

  const controls = canOrder
    ? stock.kind === 'out'
      ? `<span class="status cancelled">Agotado</span>`
      : qty === 0
        ? `<button class="button small" type="button" data-${dataPrefix}="${h(item.id)}" data-delta="1">Agregar</button>`
        : `<div class="qty">
             <button type="button" aria-label="Quitar ${h(item.name)}" data-${dataPrefix}="${h(item.id)}" data-delta="-1">−</button>
             <span>${h(qty)}</span>
             <button type="button" aria-label="Agregar ${h(item.name)}" data-${dataPrefix}="${h(item.id)}" data-delta="1" ${atMax ? 'disabled title="Sin más stock disponible"' : ''}>+</button>
           </div>`
    : `<span class="status ${stock.kind === 'out' ? 'cancelled' : stock.kind === 'low' ? 'low' : 'ready'}">${h(stock.kind === 'out' ? 'Agotado' : stock.kind === 'low' ? stock.shortLabel : 'Disponible')}</span>`;

  const flavorSummary = item.bowls && qty > 0
    ? `<div class="muted" style="font-size:12px;margin-top:4px">${flavorsText ? `Sabores: ${h(flavorsText)}` : `Toca "Ver detalle" para elegir ${h(item.bowls)} sabores`}</div>`
    : '';

  return `<article class="dish ${stock.kind === 'out' ? 'is-sold-out' : ''}">
    <div class="dish-top" data-open-dish="${h(item.id)}" role="button" tabindex="0" aria-label="Ver detalles de ${h(item.name)}">
      ${renderDishMedia(item, stock)}
      <div class="dish-copy">
        <h3>${h(item.name)}</h3>
        ${item.description ? `<p class="dish-desc">${h(item.description)}</p>` : ''}
        ${ingredients ? `<p class="dish-ingredients"><strong>Ingredientes:</strong> ${h(ingredients)}</p>` : ''}
        <div class="meta-row">${prepPill}${queuePill}${stockPill}${allergens ? `<span class="meta-pill allergen">${h(allergens)}</span>` : ''}</div>
        ${flavorSummary}
      </div>
    </div>
    <div class="dish-footer">
      <div class="dish-price-group">
        <span class="dish-price">${formatMoney(item.price, currency)}</span>
        <button class="dish-detail-link" type="button" data-open-dish="${h(item.id)}">Ver detalle</button>
      </div>
      ${controls}
    </div>
  </article>`;
}

export function renderMenuControls({ categories = [], search = '', activeCategory = 'all', fastOnly = false, inStockOnly = false }) {
  return `<div class="menu-controls">
    <div class="menu-search-row">
      <div class="search-input-wrap">
        ${iconSearch()}
        <input class="search-input" type="search" data-menu-search value="${h(search)}" placeholder="Buscar plato o ingrediente (ej. palta, burrata, masa madre)…" aria-label="Buscar en el menú">
      </div>
      <button type="button" class="filter-chip ${fastOnly ? 'active' : ''}" data-menu-filter="fast">${iconClock()} ≤ 10 min</button>
      <button type="button" class="filter-chip ${inStockOnly ? 'active' : ''}" data-menu-filter="instock">Con stock</button>
    </div>
    <nav class="category-nav" aria-label="Categorías del menú">
      <button type="button" class="filter-chip ${activeCategory === 'all' ? 'active' : ''}" data-menu-category="all">Todo</button>
      ${categories.map(cat => `<button type="button" class="filter-chip ${activeCategory === cat ? 'active' : ''}" data-menu-category="${h(cat)}">${h(cat)}</button>`).join('')}
    </nav>
  </div>`;
}

export function filterMenuItems(items, { search = '', activeCategory = 'all', fastOnly = false, inStockOnly = false }) {
  const q = search.trim().toLowerCase();
  return items.filter(item => {
    if (activeCategory !== 'all' && (item.category || 'Carta') !== activeCategory) return false;
    if (fastOnly && Number(item.prep_minutes || 999) > 10) return false;
    if (inStockOnly && dishStockState(item).kind === 'out') return false;
    if (q) {
      const hay = `${item.name} ${item.category} ${item.description || ''} ${item.ingredients || ''} ${item.allergens || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function renderCartBar({ items, cart, currency = 'ARS', mode = 'table', delivery = null, actionAttr = 'data-public-action="checkout"' }) {
  const entries = Object.entries(cart).filter(([, entry]) => entry.qty > 0);
  if (!entries.length) return '';
  let count = 0;
  let subtotal = 0;
  let maxEta = 0;
  for (const [id, entry] of entries) {
    const product = items.find(i => i.id === id);
    if (!product) continue;
    count += entry.qty;
    subtotal += Number(product.price || 0) * entry.qty;
    maxEta = Math.max(maxEta, Number(product.eta || product.prep_minutes || 0));
  }
  const extraMin = mode === 'delivery' ? Number(delivery?.extra_minutes || 0) : 0;
  const totalEta = maxEta + extraMin;
  const fee = mode === 'delivery' ? Number(delivery?.fee || 0) : 0;
  return `<section class="cart-bar" aria-live="polite">
    <div>
      <strong>${count} ${count === 1 ? 'producto' : 'productos'} · ${formatMoney(subtotal, currency)}${fee ? ` + envío ${formatMoney(fee, currency)}` : ''}</strong>
      <p>${totalEta > 0 ? `Tiempo estimado: ~${totalEta} min${mode === 'delivery' ? ' (incluye envío)' : ' en cocina'}` : 'Listo para confirmar'}</p>
    </div>
    <button class="button" type="button" ${actionAttr}>${mode === 'delivery' ? 'Continuar al delivery' : 'Revisar y confirmar'}</button>
  </section>`;
}

export function renderDishDetailDialog(item, { currency = 'ARS', canOrder = false, qty = 0, flavors = [], flavorsText = '', addAttr = 'data-modal-add' }) {
  const stock = dishStockState(item);
  const prep = Number(item.prep_minutes || 0);
  const eta = Number(item.eta || prep || 0);
  const ingredientList = String(item.ingredients || '')
    .split(/,|;/)
    .map(s => s.trim())
    .filter(Boolean);
  const allergenList = String(item.allergens || '')
    .split(/,|;/)
    .map(s => s.trim())
    .filter(s => s && s.toLowerCase() !== 'ninguno');
  const heroVisual = item.image_url
    ? `<img src="${h(item.image_url)}" alt="${h(item.name)}">`
    : `<div class="dish-placeholder ${item.bowls ? 'sweet' : ''}" style="height:100%">${item.bowls ? iconIceCream() : /ensalada|bowl/i.test(item.category || '') ? iconSalad() : iconPlate()}</div>`;

  const flavorBlock = item.bowls && canOrder && flavors.length
    ? `<div style="margin-top:16px">
         <strong style="font-size:14px">Elegí ${h(item.bowls)} sabores por unidad</strong>
         <p class="muted" style="font-size:12.5px;margin:2px 0 0">Escribí o tocá los sabores. Si pedís más de 1 unidad, separá cada combinación con coma.</p>
         <div class="flavor-chips" data-flavor-picker="${h(item.id)}" data-bowls="${h(item.bowls)}">
           ${flavors.map(f => `<button type="button" class="flavor-chip" data-pick-flavor="${h(f)}">${h(f)}</button>`).join('')}
         </div>
         <div class="field" style="margin-top:10px">
           <label for="modal-flavors-input">Selección actual</label>
           <input id="modal-flavors-input" data-modal-flavors value="${h(flavorsText)}" placeholder="${item.bowls === 2 ? 'Dulce de leche + Chocolate amargo' : 'Dulce de leche + Chocolate amargo + Frutilla a la crema'}">
         </div>
       </div>`
    : '';

  return `<dialog id="dish-detail-dialog" aria-label="${h(item.name)}">
    <div class="modal-card">
      <div class="modal-hero">
        ${heroVisual}
        <button class="modal-close" type="button" data-close-modal aria-label="Cerrar">×</button>
      </div>
      <div class="modal-body">
        <span class="eyebrow">${h(item.category || 'Carta')}</span>
        <h2>${h(item.name)}</h2>
        ${item.description ? `<p style="color:var(--muted);line-height:1.55;margin-bottom:0">${h(item.description)}</p>` : ''}
        <div class="modal-stats">
            <div class="modal-stat"><span>${item.prep_estimated ? 'Preparación estimada' : 'Preparación'}</span><strong>${prep > 0 ? `${h(prep)} min` : 'Sin dato'}</strong></div>
          <div class="modal-stat"><span>Espera actual</span><strong>${eta > 0 ? `~${h(eta)} min` : 'Ahora'}</strong></div>
          <div class="modal-stat"><span>Disponibilidad</span><strong style="color:${stock.kind === 'out' ? 'var(--coral)' : stock.kind === 'low' ? 'var(--amber)' : 'var(--green)'}">${h(stock.kind === 'unlimited' ? 'En carta' : stock.label)}</strong></div>
        </div>
        ${ingredientList.length ? `<div><strong style="font-size:14px">Ingredientes</strong><div class="tag-list">${ingredientList.map(i => `<span class="tag">${h(i)}</span>`).join('')}</div></div>` : ''}
        ${allergenList.length ? `<div style="margin-top:14px"><strong style="font-size:14px">Alérgenos</strong><div class="tag-list">${allergenList.map(a => `<span class="tag allergen">${h(a)}</span>`).join('')}</div></div>` : ''}
        ${flavorBlock}
        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:20px;padding-top:16px;border-top:1px solid var(--line)">
          <div>
            <span class="muted" style="font-size:12px;display:block">Precio</span>
            <strong style="font:800 22px Manrope,sans-serif">${formatMoney(item.price, currency)}</strong>
          </div>
          ${canOrder
            ? stock.kind === 'out'
              ? `<button class="button" type="button" disabled>Sin stock</button>`
              : `<button class="button" type="button" ${addAttr}="${h(item.id)}">${qty > 0 ? `Sumar otro (${qty} en pedido)` : 'Agregar al pedido'}</button>`
            : `<button class="button secondary" type="button" data-close-modal>Cerrar</button>`}
        </div>
      </div>
    </div>
  </dialog>`;
}

export function computeStockSummary(stockItems = []) {
  const total = stockItems.length;
  const outItems = stockItems.filter(s => Number(s.qty) <= 0);
  const lowItems = stockItems.filter(s => Number(s.qty) > 0 && Number(s.qty) <= Number(s.min_qty));
  const okItems = stockItems.filter(s => Number(s.qty) > Number(s.min_qty));
  return {
    total,
    okCount: okItems.length,
    lowCount: lowItems.length,
    outCount: outItems.length,
    alertItems: [...outItems, ...lowItems],
  };
}

export function renderLowStockBanner(stockItems = [], actionHtml = '') {
  const summary = computeStockSummary(stockItems);
  if (!summary.alertItems.length) return '';
  const names = summary.alertItems.slice(0, 4).map(s => `${h(s.name)} (${h(s.qty)} ${h(s.unit)})`).join(' · ');
  const extra = summary.alertItems.length > 4 ? ` y ${summary.alertItems.length - 4} más` : '';
  return `<div class="stock-alert-bar" role="status">
    <div style="display:flex;align-items:center;gap:9px">${iconAlert()}<span><strong>${summary.alertItems.length} insumo(s) para reponer:</strong> ${names}${extra}</span></div>
    ${actionHtml}
  </div>`;
}

export function elapsedMinutes(isoString) {
  if (!isoString) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 60000));
}
