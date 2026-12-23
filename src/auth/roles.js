export const routeRoles = Object.freeze({
  '/admin': ['owner'],
  '/cocina': ['chef', 'cook'],
  '/salon': ['waiter'],
  '/reparto': ['driver'],
});

export const roleRoute = role => ({
  owner: '/admin', chef: '/cocina', cook: '/cocina', waiter: '/salon', driver: '/reparto',
}[role] || '/login');

const tabLabels = Object.freeze({
  orders: 'Pedidos', menu: 'Menú y precios', tables: 'Mesas y QR', stock: 'Stock',
  team: 'Equipo', settings: 'Restaurante', reviews: 'Opiniones', stats: 'Estadísticas', cash: 'Cobros',
});

export function panelTabs(path, role) {
  if (!routeRoles[path]?.includes(role)) return [];
  if (path === '/admin') return ['orders', 'menu', 'tables', 'stock', 'team', 'settings', 'reviews', 'stats'];
  if (path === '/cocina') return ['orders', 'stock', 'reviews', ...(role === 'chef' ? ['stats'] : [])];
  if (path === '/salon') return ['orders', 'cash'];
  return ['orders'];
}

export const panelTabLabel = tab => tabLabels[tab] || tabLabels.orders;
