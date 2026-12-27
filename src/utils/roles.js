export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  ADMIN: 'admin',
});

export const COLLECTIONS = Object.freeze({
  USERS: 'users',
  ADMINS: 'admins',
  CATEGORIES: 'categories',
  PRODUCTS: 'products',
  PRODUCT_COLORS: 'productColors',
  PRODUCT_VARIANTS: 'productVariants',
  SKU_LOCKS: 'skuLocks',
  PRODUCT_CODE_LOCKS: 'productCodeLocks',
  INVENTORY_LOGS: 'inventoryLogs',
  CARTS: 'carts',
  ORDERS: 'orders',
  ORDER_UPDATES: 'order_updates',
  ORDER_IDEMPOTENCY_LOCKS: 'orderIdempotencyLocks',
  COUNTERS: 'counters',
  WISHLISTS: 'wishlists',
});

export const STORAGE_PATHS = Object.freeze({
  PRODUCTS: 'products',
  CATEGORIES: 'categories',
});

export function normalizeRole(value) {
  if (typeof value !== 'string') return null;
  const lowered = value.trim().toLowerCase();
  if (lowered === ROLES.ADMIN) return ROLES.ADMIN;
  if (lowered === ROLES.CUSTOMER) return ROLES.CUSTOMER;
  return null;
}
