// Catálogo de permisos del panel. Los roles guardan una lista de estas claves ("*" = todo).

export const PERMISSIONS: Record<string, { label: string; group: string }> = {
  'dashboard.view': { label: 'Ver resumen y estadísticas', group: 'General' },
  'finance.manage': { label: 'Ver ganancias y gestionar costos, gastos y metas', group: 'General' },
  'products.manage': { label: 'Crear y editar productos', group: 'Catálogo' },
  'categories.manage': { label: 'Gestionar categorías', group: 'Catálogo' },
  'collections.manage': { label: 'Gestionar colecciones', group: 'Catálogo' },
  'filters.manage': { label: 'Gestionar filtros del catálogo', group: 'Catálogo' },
  'inventory.manage': { label: 'Ver y ajustar inventario', group: 'Inventario' },
  'orders.view': { label: 'Ver pedidos', group: 'Ventas' },
  'orders.manage': { label: 'Cambiar estado de pedidos y despachos', group: 'Ventas' },
  'support.manage': { label: 'Atender el soporte por WhatsApp', group: 'Ventas' },
  'coupons.manage': { label: 'Gestionar cupones', group: 'Marketing' },
  'promotions.manage': { label: 'Gestionar promociones automáticas', group: 'Marketing' },
  'campaigns.manage': { label: 'Gestionar campañas y correos', group: 'Marketing' },
  'subscribers.manage': { label: 'Ver suscriptores del boletín', group: 'Marketing' },
  'banners.manage': { label: 'Gestionar banners', group: 'Marketing' },
  'shipping.manage': { label: 'Gestionar zonas de domicilio', group: 'Operación' },
  'settings.manage': { label: 'Configuración de la tienda y pagos', group: 'Operación' },
  'users.manage': { label: 'Gestionar usuarios', group: 'Administración' },
  'roles.manage': { label: 'Gestionar roles y permisos', group: 'Administración' },
  'audit.view': { label: 'Ver registro de actividad', group: 'Administración' },
};

export const ALL_PERMISSION_KEYS = Object.keys(PERMISSIONS);

export const DEFAULT_ROLES: { name: string; description: string; permissions: string[] }[] = [
  { name: 'Administrador', description: 'Acceso total a la tienda', permissions: ['*'] },
  {
    name: 'Gerente',
    description: 'Ventas, catálogo y marketing sin administrar usuarios',
    permissions: ALL_PERMISSION_KEYS.filter((p) => !['users.manage', 'roles.manage', 'settings.manage'].includes(p)),
  },
  {
    name: 'Inventario',
    description: 'Catálogo e inventario',
    permissions: ['dashboard.view', 'products.manage', 'categories.manage', 'collections.manage', 'inventory.manage', 'orders.view'],
  },
  {
    name: 'Despachos',
    description: 'Ver y despachar pedidos',
    permissions: ['dashboard.view', 'orders.view', 'orders.manage', 'inventory.manage', 'support.manage'],
  },
  {
    name: 'Marketing',
    description: 'Campañas, cupones, promociones y banners',
    permissions: [
      'dashboard.view',
      'coupons.manage',
      'promotions.manage',
      'campaigns.manage',
      'subscribers.manage',
      'banners.manage',
      'collections.manage',
      'filters.manage',
    ],
  },
];

export function hasPermission(perms: string[], needed: string): boolean {
  return perms.includes('*') || perms.includes(needed);
}
