// Datos estáticos exclusivos de las vistas /preview/*. No se usan en Auth ni en operaciones.
export const previewRestaurant = { name: 'La Esquina Verde', currency: 'ARS' };

export const previewOrders = [
  { id: 284, channel: 'Mesa 8', status: 'preparing', minutes: 12, items: ['2 × Hamburguesa de la casa', '1 × Papas rústicas'] },
  { id: 283, channel: 'Delivery', status: 'new', minutes: 22, items: ['1 × Ensalada de estación', '1 × Limonada'] },
  { id: 282, channel: 'Mesa 3', status: 'ready', minutes: 0, items: ['3 × Empanadas al horno'] },
];

export const previewStock = [
  { name: 'Pan de campo', qty: '18 unidades', state: 'En stock' },
  { name: 'Tomate', qty: '2,4 kg', state: 'Stock bajo' },
  { name: 'Queso cremoso', qty: '5,1 kg', state: 'En stock' },
];

export const previewTeam = [
  { name: 'Lucía Fernández', role: 'Jefa de cocina' },
  { name: 'Tomás Ríos', role: 'Ayudante de cocina' },
  { name: 'Valentina Paz', role: 'Camarera' },
  { name: 'Nicolás Vera', role: 'Repartidor' },
];

export const previewDeliveries = [
  { id: 281, customer: 'Camila', address: 'Retiro disponible · dirección oculta', minutes: '18 min', status: 'Listo para retirar' },
  { id: 279, customer: 'Mateo', address: 'Av. San Martín 1240 · timbre 2', minutes: 'En curso', status: 'En camino' },
];
