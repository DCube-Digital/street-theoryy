import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  DELIVERY_CONFIG,
  STORE_INFO,
  WHATSAPP_ADMIN_PHONE,
  calculateDeliveryCharge,
} from '../config/store';
import { formatSequentialOrderId } from '../utils/customerId';
import { formatCurrency, getTimestampMillis } from '../utils/formatters';
import { COLLECTIONS } from '../utils/roles';
import {
  normalizeIndianMobile,
  normalizeIndianPincode,
  validateDeliveryAddressForm,
} from '../utils/validation';
import { getCartItemUnitPrice } from './cartService';

const DEFAULT_ORDER_DEPS = {
  db,
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
};

export const ORDER_STATUSES = Object.freeze([
  'placed',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);

export const PAYMENT_STATUSES = Object.freeze([
  'pending',
  'paid',
  'failed',
  'refunded',
]);

export const ADMIN_ORDER_STATUSES = Object.freeze([
  'Placed',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
]);

export const ADMIN_PAYMENT_STATUSES = Object.freeze([
  'pending',
  'paid',
  'failed',
  'refunded',
]);

const RAW_TO_CANONICAL_ORDER_STATUS = {
  placed: 'placed',
  pending: 'placed',
  new: 'placed',
  confirmed: 'confirmed',
  processing: 'processing',
  packed: 'processing',
  shipped: 'shipped',
  out_for_delivery: 'shipped',
  delivered: 'delivered',
  cancelled: 'cancelled',
  returned: 'cancelled',
  refunded: 'cancelled',
};

const CANONICAL_TO_LABEL_STATUS = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const LABEL_TO_RAW_STATUS = {
  Placed: 'placed',
  New: 'placed',
  Pending: 'placed',
  Confirmed: 'confirmed',
  Processing: 'processing',
  Shipped: 'shipped',
  Delivered: 'delivered',
  Cancelled: 'cancelled',
};

const ALLOWED_ORDER_STATUS_TRANSITIONS = Object.freeze({
  placed: ['confirmed', 'processing', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
});

const ALLOWED_PAYMENT_STATUS_TRANSITIONS = Object.freeze({
  pending: ['paid', 'failed', 'refunded'],
  failed: ['pending', 'paid'],
  paid: ['refunded'],
  refunded: [],
});

const STOCK_DEDUCTING_STATUSES = new Set([
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
]);

export function normalizeCanonicalOrderStatus(rawStatus) {
  const key = String(rawStatus || 'placed').trim().toLowerCase();
  return RAW_TO_CANONICAL_ORDER_STATUS[key] || 'placed';
}

export function normalizeOrderStatusLabel(rawStatus) {
  const canonical = normalizeCanonicalOrderStatus(rawStatus);
  return CANONICAL_TO_LABEL_STATUS[canonical] || 'Placed';
}

export function toFirestoreOrderStatus(input) {
  if (typeof input !== 'string') return 'placed';
  const trimmed = input.trim();
  if (LABEL_TO_RAW_STATUS[trimmed]) {
    return LABEL_TO_RAW_STATUS[trimmed];
  }
  const lowered = trimmed.toLowerCase();
  return RAW_TO_CANONICAL_ORDER_STATUS[lowered] || lowered;
}

export function normalizePaymentStatus(rawStatus) {
  const key = String(rawStatus || 'pending').trim().toLowerCase();
  return PAYMENT_STATUSES.includes(key) ? key : 'pending';
}

export function getAllowedNextOrderStatuses(currentRawStatus) {
  const canonical = normalizeCanonicalOrderStatus(currentRawStatus);
  return ALLOWED_ORDER_STATUS_TRANSITIONS[canonical] || [];
}

export function getAllowedNextPaymentStatuses(currentRawPayment) {
  const canonical = normalizePaymentStatus(currentRawPayment);
  return ALLOWED_PAYMENT_STATUS_TRANSITIONS[canonical] || [];
}

function normalizeSafeHttpUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 2048);
  return /^https?:\/\/.+/i.test(trimmed)
    ? trimmed.replace(/^https?:\/\//i, (m) => m.toLowerCase())
    : '';
}

function roundCurrency(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100) / 100;
}

function createHistoryTimestamp(deps) {
  if (typeof deps?.createHistoryTimestamp === 'function') {
    return deps.createHistoryTimestamp();
  }
  if (typeof deps?.Timestamp?.now === 'function') {
    return deps.Timestamp.now();
  }
  return new Date();
}

function sanitizeIdempotencyKey(rawKey) {
  const cleaned = String(rawKey || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned.length >= 8) {
    return cleaned.slice(0, 64);
  }
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function readActiveCatalogDocOrThrowUnavailable(tx, ref, unavailableMessage) {
  try {
    return await tx.get(ref);
  } catch (err) {
    if (err?.code === 'permission-denied') {
      throw new Error(unavailableMessage);
    }
    throw err;
  }
}

function resolveColorPrimaryImageUrl(colorData) {
  const imgs = Array.isArray(colorData?.images) ? colorData.images : [];
  if (imgs.length === 0) return '';
  const primary = imgs.find((img) => img?.isPrimary) || imgs[0];
  return normalizeSafeHttpUrl(primary?.imageUrl || primary?.imageURL || '');
}

function buildProductSnapshots(rawItems) {
  return rawItems.slice(0, STORE_INFO.MAX_CART_ITEMS).map((item) => {
    const unitPrice = roundCurrency(
      Math.min(1000000, Math.max(1, Number(item.unitPrice ?? getCartItemUnitPrice(item)) || 1)),
    );
    const qty = Math.min(STORE_INFO.MAX_ITEM_QUANTITY, Math.max(1, Math.floor(item.quantity || 1)));
    const itemSubtotal = roundCurrency(unitPrice * qty);

    return {
      productId: String(item.productId || '').trim().slice(0, 64),
      colorId: String(item.colorId || '').trim().slice(0, 64),
      variantId: String(item.variantId || '').trim().slice(0, 64),
      sku: String(item.sku || '').trim().slice(0, 64),
      productName: String(item.productName || item.name || 'Garment').trim().slice(0, 150) || 'Garment',
      productImage: normalizeSafeHttpUrl(item.productImage || item.imageUrl),
      size: String(item.size || '').trim().slice(0, 20),
      color: String(item.color || '').trim().slice(0, 40),
      quantity: qty,
      unitPrice,
      subtotal: itemSubtotal,
    };
  });
}

export function buildWhatsAppOrderMessage({
  orderId,
  customerId,
  fullName,
  phone,
  mobileNumber,
  houseAddress,
  address,
  area = '',
  city,
  state,
  pincode,
  products,
  items,
  subtotal,
  deliveryCharge = 0,
  totalAmount,
}) {
  const safeMobile = String(mobileNumber ?? phone ?? '').trim();
  const safeStreet = String(houseAddress ?? address ?? '').trim();
  const safeArea = String(area || '').trim();
  const orderLines = Array.isArray(products) && products.length > 0 ? products : Array.isArray(items) ? items : [];

  const lines = [
    'STREET THEORY – NEW ORDER',
    '',
    `Order ID: ${orderId}`,
    '',
    `Customer ID: ${customerId || '—'}`,
    '',
    `Customer Name: ${fullName}`,
    '',
    `Mobile: ${safeMobile}`,
    '',
    'PRODUCT DETAILS:',
  ];

  orderLines.forEach((item, index) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unit = Number(item.unitPrice ?? getCartItemUnitPrice(item)) || 0;
    const linePrice = Number(item.subtotal ?? item.itemSubtotal ?? unit * qty) || 0;
    const name = item.productName || item.name || 'Garment';

    if (orderLines.length > 1) {
      lines.push(`${index + 1}. Product Name: ${name}`);
    } else {
      lines.push(`Product Name: ${name}`);
    }
    lines.push(`Size: ${item.size || '—'}`);
    lines.push(`Color: ${item.color || '—'}`);
    lines.push(`Quantity: ${qty}`);
    if (item.sku) {
      lines.push(`SKU: ${item.sku}`);
    }
    lines.push(`Price: ${formatCurrency(linePrice)}`);
    if (index < orderLines.length - 1) {
      lines.push('');
    }
  });

  lines.push(
    '',
    `Subtotal: ${formatCurrency(subtotal)}`,
    `Delivery Charge: ${formatCurrency(deliveryCharge)}`,
    `Total Amount: ${formatCurrency(totalAmount)}`,
    '',
    'DELIVERY ADDRESS:',
    `Full Name: ${fullName}`,
    `Mobile: ${safeMobile}`,
    `Street Address: ${safeStreet}`,
    `Area: ${safeArea || '—'}`,
    `City: ${city}`,
    `State: ${state}`,
    `Pincode: ${pincode}`,
    '',
    'Thank you for shopping with Street Theory!',
  );

  return lines.join('\n');
}

export function buildWhatsAppOrderUrl(message) {
  const encoded = encodeURIComponent(message);
  if (WHATSAPP_ADMIN_PHONE) {
    return `https://wa.me/${WHATSAPP_ADMIN_PHONE}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

/**
 * Initializes sequential counters for customers and orders if they don't exist.
 * Safe to call multiple times. For development/staging setup only.
 * 
 * @param {object} deps - Dependency injection object (optional)
 * @returns {Promise<Array>} Array of initialization results for each counter
 * 
 * @example
 * // In a development setup script:
 * import { initializeSequentialCounters } from './services/orderService';
/**
 * Normalizes any order document (both Section 7 `products` orders and legacy `items` orders)
 * for display across Customer My Orders and Admin Order Management.
 */
export function normalizeOrderRecord(id, data = {}) {
  const addr = data.deliveryAddress || {};
  const customerDetails = data.customerDetails || {};
  const resolvedCustomerId = data.customerId || customerDetails.customerId || '';
  const fullName =
    customerDetails.name || data.customerName || addr.fullName || addr.name || 'Customer';
  const mobileNumber = String(
    customerDetails.mobileNumber ??
      data.phone ??
      addr.mobileNumber ??
      addr.phone ??
      '',
  ).trim();
  const email = String(customerDetails.email ?? data.customerEmail ?? '').trim();

  const street = String(addr.houseAddress || addr.line1 || addr.addressLine1 || addr.street || '').trim();
  const area = String(addr.area || '').trim();
  const city = String(addr.city || '').trim();
  const state = String(addr.state || '').trim();
  const pincode = String(addr.pincode || addr.postalCode || '').trim();

  const formattedAddress =
    typeof data.address === 'string' && data.address.trim()
      ? data.address.trim()
      : [street, area, city, state, pincode].filter(Boolean).join(', ');

  const rawLineItems =
    Array.isArray(data.products) && data.products.length > 0
      ? data.products
      : Array.isArray(data.items)
        ? data.items
        : [];

  const normalizedProducts = rawLineItems.map((item) => {
    const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitPrice = Number(item.unitPrice ?? getCartItemUnitPrice(item)) || 0;
    const itemSubtotal = Number(item.subtotal ?? item.itemSubtotal ?? unitPrice * quantity) || 0;
    return {
      productId: item.productId || '',
      colorId: item.colorId || '',
      variantId: item.variantId || '',
      sku: item.sku || '',
      productName: item.productName || item.name || 'Garment',
      productImage: item.productImage || item.imageUrl || '',
      size: item.size || '',
      color: item.color || '',
      quantity,
      unitPrice,
      subtotal: itemSubtotal,
      itemSubtotal,
    };
  });

  const totalQuantity = normalizedProducts.reduce((sum, item) => sum + item.quantity, 0);
  const canonicalOrderStatus = normalizeCanonicalOrderStatus(data.orderStatus);
  const paymentStatus = normalizePaymentStatus(data.paymentStatus);

  const normalizedHistory = Array.isArray(data.statusHistory)
    ? data.statusHistory.map((entry) => ({
        type: entry?.type || 'order',
        previousStatus: entry?.previousStatus ?? null,
        newStatus: entry?.newStatus || canonicalOrderStatus,
        updatedBy: entry?.updatedBy || '',
        timestamp: entry?.timestamp ?? null,
        timestampMs: getTimestampMillis(entry?.timestamp),
        note: entry?.note || '',
      }))
    : [];

  return {
    ...data,
    orderId: data.orderId || id,
    userId: data.userId || '',
    customerId: resolvedCustomerId,
    customerDetails: {
      customerId: resolvedCustomerId,
      name: fullName,
      email,
      mobileNumber,
    },
    customerName: fullName,
    customerEmail: email,
    phone: mobileNumber,
    mobileNumber,
    address: formattedAddress,
    deliveryAddress: {
      fullName,
      mobileNumber,
      phone: mobileNumber,
      houseAddress: street,
      line1: street,
      area,
      city,
      state,
      pincode,
      country: addr.country || STORE_INFO.DEFAULT_COUNTRY,
    },
    products: normalizedProducts,
    items: normalizedProducts,
    totalQuantity,
    subtotal: Number(data.subtotal ?? data.totalAmount ?? 0),
    deliveryCharge: Number(data.deliveryCharge ?? 0),
    totalAmount: Number(data.totalAmount ?? data.subtotal ?? 0),
    paymentMethod: data.paymentMethod || DELIVERY_CONFIG.PAYMENT_METHOD,
    paymentStatus,
    verifiedBy: data.verifiedBy || '',
    verifiedAt: data.verifiedAt || null,
    orderStatus: canonicalOrderStatus,
    rawOrderStatus: data.orderStatus || canonicalOrderStatus,
    statusLabel: normalizeOrderStatusLabel(canonicalOrderStatus),
    statusHistory: normalizedHistory,
    orderSource: data.orderSource || 'WhatsApp',
    inventoryDeducted: Boolean(data.inventoryDeducted),
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    createdAtMs: getTimestampMillis(data.createdAt),
    updatedAtMs: getTimestampMillis(data.updatedAt),
  };
}

export const normalizeOrderForAdmin = normalizeOrderRecord;

/**
 * Creates a new sequential WhatsApp order (`ST-ORD-000001`) atomically inside a Firestore transaction:
 * - Prevents duplicate orders via `orderIdempotencyLocks/{uid}_{idempotencyKey}`
 * - Revalidates product status, color availability, variant availability, stock sufficiency,
 *   and authoritative Firestore variant pricing (never trusts frontend prices)
 * - Allocates sequential `orderId` using `counters/orders`
 * - Saves immutable snapshots of customer details, delivery address, and products
 * - Leaves `paymentStatus: 'pending'`, `orderStatus: 'placed'`, and `inventoryDeducted: false`
 */
export async function createWhatsAppOrder(
  {
    uid,
    customerId = '',
    customerEmail = '',
    customerInfo,
    items,
    idempotencyKey = '',
    deliveryConfig = undefined,
  },
  deps = DEFAULT_ORDER_DEPS,
) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }
  if (!uid) {
    throw new Error('You must be signed in to place an order.');
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const normalizedAddressInput = {
    fullName: customerInfo?.fullName || '',
    mobileNumber: customerInfo?.mobileNumber ?? customerInfo?.phone ?? '',
    houseAddress: customerInfo?.houseAddress ?? customerInfo?.address ?? customerInfo?.line1 ?? '',
    area: customerInfo?.area || '',
    city: customerInfo?.city || '',
    state: customerInfo?.state || '',
    pincode: customerInfo?.pincode || '',
  };

  const addrErrors = validateDeliveryAddressForm(normalizedAddressInput);
  const firstAddrError = Object.values(addrErrors)[0];
  if (firstAddrError) {
    const err = new Error(firstAddrError);
    err.code = 'validation/invalid-address';
    err.fieldErrors = addrErrors;
    throw err;
  }

  const fullName = normalizedAddressInput.fullName.trim().slice(0, 100);
  const mobileNumber = normalizeIndianMobile(normalizedAddressInput.mobileNumber);
  const houseAddress = normalizedAddressInput.houseAddress.trim().slice(0, 200);
  const area = normalizedAddressInput.area.trim().slice(0, 120);
  const city = normalizedAddressInput.city.trim().slice(0, 100);
  const state = normalizedAddressInput.state.trim().slice(0, 100);
  const pincode = normalizeIndianPincode(normalizedAddressInput.pincode);

  const cleanKey = sanitizeIdempotencyKey(idempotencyKey);
  const lockId = `${uid}_${cleanKey}`.slice(0, 128);
  const limitedItems = items.slice(0, STORE_INFO.MAX_CART_ITEMS);
  let txPhase = 'init';
  let candidateOrderId = formatSequentialOrderId(1);
  let diagnosticSummary = null;

  // Retry configuration for transient Firestore failures
  const MAX_RETRIES = 3;
  const RETRY_DELAY_MS = 500;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const txResult = await deps.runTransaction(deps.db, async (tx) => {
        // Phase 1: Idempotency check (all reads MUST execute before any writes)
        txPhase = `read:orderIdempotencyLocks/${lockId}`;
        const lockRef = deps.doc(deps.db, COLLECTIONS.ORDER_IDEMPOTENCY_LOCKS, lockId);
        const lockSnap = await tx.get(lockRef);

        if (lockSnap.exists()) {
          const existingOrderId = lockSnap.data()?.orderId;
          if (existingOrderId) {
            txPhase = `read:existing_order/${existingOrderId}`;
            const existingOrderRef = deps.doc(deps.db, COLLECTIONS.ORDERS, existingOrderId);
            const existingOrderSnap = await tx.get(existingOrderRef);
            if (existingOrderSnap.exists()) {
              const normalizedExisting = normalizeOrderRecord(
                existingOrderSnap.id,
                existingOrderSnap.data(),
              );
              return {
                orderId: normalizedExisting.orderId,
                order: normalizedExisting,
                deduplicated: true,
              };
            }
          }
        }

        // Phase 2: Counter allocation (read and allocate ID early)
        txPhase = 'read:counters/orders';
        const counterRef = deps.doc(deps.db, COLLECTIONS.COUNTERS, 'orders');
        const counterSnap = await tx.get(counterRef);
        
        let currentSeq;
        let isCreatingCounter = false;

        if (!counterSnap.exists()) {
          currentSeq = 0;
          isCreatingCounter = true;
          txPhase = 'create:counters/orders';
        } else {
          const counterData = counterSnap.data();
          currentSeq = Math.max(0, Number(counterData?.count) || 0);
          txPhase = 'update:counters/orders';
        }

        const nextSeq = currentSeq + 1;
        const orderId = formatSequentialOrderId(nextSeq);
        candidateOrderId = orderId;
        
        txPhase = `read:orders/${orderId}`;
        const orderRef = deps.doc(deps.db, COLLECTIONS.ORDERS, orderId);
        const existingOrderAtId = await tx.get(orderRef);
        if (existingOrderAtId.exists()) {
          throw new Error('Order sequence collision detected. Please try again.');
        }

        // Phase 3: User validation
        txPhase = `read:users/${uid}`;
        const userRef = deps.doc(deps.db, COLLECTIONS.USERS, uid);
        const userSnap = await tx.get(userRef);
        const userData = userSnap.exists() ? userSnap.data() : {};
        if (userData?.isActive === false) {
          throw new Error('Your account has been deactivated. Contact support for assistance.');
        }

        // Phase 4: Catalog validation - read and revalidate every product, color & variant document atomically (deduplicated per ID)
        txPhase = 'read:catalog';
      const productSnapCache = new Map();
      const colorSnapCache = new Map();
      const variantSnapCache = new Map();
      const revalidatedLines = [];
      for (const item of limitedItems) {
        const qty = Math.min(STORE_INFO.MAX_ITEM_QUANTITY, Math.max(1, Math.floor(item.quantity || 1)));
        let prodSnap = productSnapCache.get(item.productId);
        if (!prodSnap) {
          const prodRef = deps.doc(deps.db, COLLECTIONS.PRODUCTS, item.productId);
          prodSnap = await readActiveCatalogDocOrThrowUnavailable(
            tx,
            prodRef,
            `"${item.name || item.productName || item.productId}" is no longer available. Please remove it from your cart.`,
          );
          productSnapCache.set(item.productId, prodSnap);
        }

        if (!prodSnap.exists()) {
          throw new Error(`"${item.name || item.productName || item.productId}" is no longer available.`);
        }

        const prodData = prodSnap.data();
        const status = String(prodData.status || '').toLowerCase();
        if (prodData.deletedAt || (status && status !== 'active') || (!status && prodData.isActive === false)) {
          throw new Error(`"${prodData.productName || item.name || item.productName}" is currently inactive or unavailable.`);
        }

        const productName = prodData.productName || prodData.name || item.productName || item.name || 'Garment';

        if (item.variantId && !String(item.variantId).includes('_legacy_')) {
          let fallbackImage = '';
          if (item.colorId) {
            let colorSnap = colorSnapCache.get(item.colorId);
            if (!colorSnap) {
              const colorRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_COLORS, item.colorId);
              colorSnap = await readActiveCatalogDocOrThrowUnavailable(
                tx,
                colorRef,
                `"${productName}" (${item.color || 'selected color'}) is no longer available. Please remove it from your cart.`,
              );
              colorSnapCache.set(item.colorId, colorSnap);
            }
            if (!colorSnap.exists() || colorSnap.data().isActive === false) {
              throw new Error(
                `"${productName}" (${item.color || 'selected color'}) is no longer available.`,
              );
            }
            fallbackImage = resolveColorPrimaryImageUrl(colorSnap.data());
          }

          let varSnap = variantSnapCache.get(item.variantId);
          if (!varSnap) {
            const varRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_VARIANTS, item.variantId);
            varSnap = await readActiveCatalogDocOrThrowUnavailable(
              tx,
              varRef,
              `"${productName}" (${item.size || 'selected size'}) is no longer available. Please remove it from your cart.`,
            );
            variantSnapCache.set(item.variantId, varSnap);
          }
          if (!varSnap.exists() || varSnap.data().isActive === false) {
            throw new Error(
              `"${productName}" (${item.size || 'selected size'}) is no longer available.`,
            );
          }

          const varData = varSnap.data();
          const availableStock = Math.max(0, Math.floor(Number(varData.stockQuantity) || 0));
          if (availableStock < qty) {
            throw new Error(
              availableStock === 0
                ? `"${productName}" (${item.color || '—'} / ${varData.size || item.size}) is out of stock.`
                : `Only ${availableStock} unit(s) remaining for "${productName}" (${item.color || '—'} / ${varData.size || item.size}).`,
            );
          }

          const origPrice = Number(varData.originalPrice) || Number(item.price) || 1;
          const sellPrice = Number(varData.sellingPrice) || origPrice;
          const authoritativeUnitPrice = Math.min(origPrice, sellPrice > 0 ? sellPrice : origPrice);

          revalidatedLines.push({
            productId: item.productId,
            colorId: item.colorId || varData.colorId || '',
            variantId: item.variantId,
            sku: varData.sku || item.sku || '',
            productName,
            productImage: normalizeSafeHttpUrl(item.imageUrl || item.productImage || fallbackImage),
            size: varData.size || item.size || '',
            color: item.color || '',
            quantity: qty,
            unitPrice: authoritativeUnitPrice,
          });
        } else {
          const origPrice = Number(prodData.price ?? item.price) || 1;
          const discPrice =
            prodData.discountPrice != null && Number(prodData.discountPrice) > 0
              ? Number(prodData.discountPrice)
              : origPrice;
          const legacyStock =
            prodData.stockQuantity !== undefined || prodData.stock !== undefined
              ? Math.max(0, Math.floor(Number(prodData.stockQuantity ?? prodData.stock) || 0))
              : null;
          if (legacyStock !== null && legacyStock < qty) {
            throw new Error(
              legacyStock === 0
                ? `"${productName}" is out of stock.`
                : `Only ${legacyStock} unit(s) remaining for "${productName}".`,
            );
          }
          const unitPrice = Math.min(origPrice, discPrice > 0 ? discPrice : origPrice);

          revalidatedLines.push({
            productId: item.productId,
            colorId: item.colorId || '',
            variantId: item.variantId || '',
            sku: item.sku || '',
            productName,
            productImage: normalizeSafeHttpUrl(
              item.imageUrl || item.productImage || prodData.imageUrls?.[0] || '',
            ),
            size: item.size || '',
            color: item.color || '',
            quantity: qty,
            unitPrice,
          });
        }
      }

      const sanitizedProducts = buildProductSnapshots(revalidatedLines);
      const safeSubtotal = roundCurrency(
        Math.min(
          10000000,
          Math.max(
            1,
            sanitizedProducts.reduce((sum, prod) => sum + prod.subtotal, 0),
          ),
        ),
      );
      const safeDeliveryCharge = roundCurrency(calculateDeliveryCharge(safeSubtotal, deliveryConfig));
      const safeTotal = roundCurrency(Math.min(10000000, safeSubtotal + safeDeliveryCharge));

      const resolvedCustomerId = String(userData?.customerId || customerId || '').trim().slice(0, 32);
      const resolvedEmail = String(userData?.email || customerEmail || '').trim().slice(0, 254);

      const ts = deps.serverTimestamp();
      const historyTs = createHistoryTimestamp(deps);

      const orderPayload = {
        orderId,
        userId: uid,
        customerId: resolvedCustomerId,
        customerDetails: {
          customerId: resolvedCustomerId,
          name: fullName,
          email: resolvedEmail,
          mobileNumber,
        },
        products: sanitizedProducts,
        deliveryAddress: {
          fullName,
          mobileNumber,
          phone: mobileNumber,
          houseAddress,
          line1: houseAddress,
          area,
          city,
          state,
          pincode,
          country: STORE_INFO.DEFAULT_COUNTRY,
        },
        subtotal: safeSubtotal,
        deliveryCharge: safeDeliveryCharge,
        totalAmount: safeTotal,
        paymentMethod: DELIVERY_CONFIG.PAYMENT_METHOD,
        paymentStatus: 'pending',
        orderStatus: 'placed',
        orderSource: 'WhatsApp',
        inventoryDeducted: false,
        stockDeductedAt: null,
        expectedDeliveryDate: null,
        verifiedBy: '',
        verifiedAt: null,
        statusHistory: [
          {
            type: 'order',
            previousStatus: null,
            newStatus: 'placed',
            updatedBy: uid,
            timestamp: historyTs,
            note: 'Order placed via WhatsApp checkout.',
          },
        ],
        idempotencyKey: cleanKey,
        createdAt: ts,
        updatedAt: ts,
      };

      // Phase 2: Atomic writes (advance counter, claim idempotency lock, create order)
      const firstProd = sanitizedProducts[0] || {};
      const firstHist = orderPayload.statusHistory?.[0] || {};
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      const auditIssues = [];
      if (!Number.isInteger(nextSeq) || nextSeq < 1) auditIssues.push(`badSeq:${nextSeq}`);
      if (lockId.length < 1 || lockId.length > 128) auditIssues.push(`badLockIdLen:${lockId.length}`);
      if (!/^ST-ORD-[0-9]{6}$/.test(orderId)) auditIssues.push(`badOrderId:${orderId}`);
      if (resolvedEmail && !emailRegex.test(resolvedEmail)) auditIssues.push(`badEmailFormat`);
      if (orderPayload.products.length < 1 || orderPayload.products.length > 50) {
        auditIssues.push(`badProductCount:${orderPayload.products.length}`);
      }
      sanitizedProducts.forEach((prod, idx) => {
        if (!prod.productId) auditIssues.push(`p${idx}:emptyPid`);
        if (!prod.productName) auditIssues.push(`p${idx}:emptyName`);
        if (prod.productImage && !/^https?:\/\/.*/.test(prod.productImage)) {
          auditIssues.push(`p${idx}:badImg:${prod.productImage.slice(0, 24)}`);
        }
        if (!Number.isInteger(prod.quantity) || prod.quantity < 1 || prod.quantity > 99) {
          auditIssues.push(`p${idx}:badQty:${prod.quantity}`);
        }
        if (!(prod.unitPrice > 0) || !(prod.subtotal > 0)) {
          auditIssues.push(`p${idx}:badPrice:${prod.unitPrice}/${prod.subtotal}`);
        }
      });

      const addr = orderPayload.deliveryAddress || {};
      if (!addr.fullName || addr.fullName.length > 100) auditIssues.push(`badAddrFullName`);
      if (!addr.mobileNumber || addr.mobileNumber.length > 24) auditIssues.push(`badAddrMob`);
      if (!addr.houseAddress || addr.houseAddress.length > 200) auditIssues.push(`badAddrHouse`);
      if (!addr.city || addr.city.length > 100) auditIssues.push(`badAddrCity`);
      if (!addr.state || addr.state.length > 100) auditIssues.push(`badAddrState`);
      if (!addr.pincode || addr.pincode.length < 3 || addr.pincode.length > 20) auditIssues.push(`badAddrPin:${addr.pincode}`);
      if (!(safeSubtotal > 0 && safeSubtotal <= 10000000)) auditIssues.push(`badSub:${safeSubtotal}`);
      if (!(safeDeliveryCharge >= 0 && safeDeliveryCharge <= 100000)) auditIssues.push(`badDel:${safeDeliveryCharge}`);
      if (!(safeTotal > 0 && safeTotal <= 10000000)) auditIssues.push(`badTot:${safeTotal}`);
      if (resolvedCustomerId.length > 32) auditIssues.push(`badCustIdLen:${resolvedCustomerId.length}`);
      if (!firstHist.updatedBy || firstHist.updatedBy.length > 128) auditIssues.push(`badHistBy`);
      if (!firstHist.timestamp) auditIssues.push(`missingHistTs`);

      diagnosticSummary = {
        uid,
        orderId,
        lockIdLen: lockId.length,
        nextSeq,
        counterExisted: counterSnap.exists(),
        customerId: resolvedCustomerId,
        emailOk: !resolvedEmail || emailRegex.test(resolvedEmail),
        productCount: sanitizedProducts.length,
        prod0: {
          pidLen: String(firstProd.productId || '').length,
          cidLen: String(firstProd.colorId || '').length,
          vidLen: String(firstProd.variantId || '').length,
          skuLen: String(firstProd.sku || '').length,
          nameLen: String(firstProd.productName || '').length,
          imgOk: !firstProd.productImage || /^https?:\/\/.*/.test(firstProd.productImage),
          qty: firstProd.quantity,
          unitPrice: firstProd.unitPrice,
          subtotal: firstProd.subtotal,
        },
        addrKeysLen: Object.keys(orderPayload.deliveryAddress).length,
        orderKeysLen: Object.keys(orderPayload).length,
        subtotal: safeSubtotal,
        deliveryCharge: safeDeliveryCharge,
        totalAmount: safeTotal,
        hist0TsType: firstHist.timestamp?.constructor?.name || typeof firstHist.timestamp,
        auditIssues,
      };
      
      // Phase 5: Atomic writes (counter, lock, order)
      txPhase = `commit:counters/orders+${lockId}+orders/${orderId}`;
      
      // Write counter - always use set with merge to include all fields
      tx.set(counterRef, { count: nextSeq, updatedAt: ts });
      
      // Write idempotency lock
      tx.set(lockRef, {
        lockId,
        orderId,
        userId: uid,
        createdAt: ts,
      });
      
      // Write order document
      tx.set(orderRef, orderPayload);

      return {
        orderId,
        order: normalizeOrderRecord(orderId, orderPayload),
        deduplicated: false,
      };
    });

      // Transaction succeeded - build WhatsApp message and return
      const whatsappMessage = buildWhatsAppOrderMessage({
        orderId: txResult.orderId,
        customerId: txResult.order.customerId,
        fullName: txResult.order.customerDetails.name,
        mobileNumber: txResult.order.customerDetails.mobileNumber,
        houseAddress: txResult.order.deliveryAddress.houseAddress,
        area: txResult.order.deliveryAddress.area,
        city: txResult.order.deliveryAddress.city,
        state: txResult.order.deliveryAddress.state,
        pincode: txResult.order.deliveryAddress.pincode,
        products: txResult.order.products,
        subtotal: txResult.order.subtotal,
        deliveryCharge: txResult.order.deliveryCharge,
        totalAmount: txResult.order.totalAmount,
      });

      return {
        orderId: txResult.orderId,
        order: txResult.order,
        deduplicated: txResult.deduplicated,
        whatsappMessage,
        whatsappUrl: buildWhatsAppOrderUrl(whatsappMessage),
      };

    } catch (err) {
      lastError = err;
      
      // Retry logic for transient failures
      if (attempt < MAX_RETRIES && err?.code === 'aborted') {
        const delay = RETRY_DELAY_MS * attempt;
        await new Promise(resolve => setTimeout(resolve, delay));
        continue; // Retry the transaction
      }
      
      // Final attempt or non-retryable error - break and handle below
      break;
    }
  }

  // If we get here, all retries failed or we got a non-retryable error
  // Enhance error with diagnostics
  if (lastError?.code === 'permission-denied') {
    const err = lastError;
    const probeResults = {};
    if (typeof deps.getDoc === 'function') {
      for (const [label, col, docId] of [
        ['counterRead', COLLECTIONS.COUNTERS, 'orders'],
        ['lockRead', COLLECTIONS.ORDER_IDEMPOTENCY_LOCKS, lockId],
        ['orderRead', COLLECTIONS.ORDERS, candidateOrderId],
      ]) {
        try {
          const snap = await deps.getDoc(deps.doc(deps.db, col, docId));
          probeResults[label] = snap.exists() ? 'exists' : 'ok-empty';
        } catch (probeErr) {
          probeResults[label] = probeErr?.code || 'error';
        }
      }
    }

    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[STREET THEORY Order Permission Diagnostic]', {
        txPhase,
        probeResults,
        diagnosticSummary,
      });
    }

    const projectId = deps.db?.app?.options?.projectId || 'your Firebase project';
    const issuesText =
      Array.isArray(diagnosticSummary?.auditIssues) && diagnosticSummary.auditIssues.length > 0
        ? '; auditIssues=' + JSON.stringify(diagnosticSummary.auditIssues)
        : '';

    let reasonHint = 'Order creation was denied at step "' + txPhase + '" (project=' + projectId + ', uid=' + uid + issuesText + ').';
    
    if (probeResults.counterRead === 'permission-denied') {
      reasonHint = 'Order creation failed: Firestore counter document permissions are not configured. This usually means:\n' +
        '1. Firestore rules need to be deployed: "npx -y firebase-tools@latest deploy --only firestore:rules --project ' + projectId + '"\n' +
        '2. OR the counters/orders document doesn\'t exist yet. Create it manually in Firebase Console with {count: 0, updatedAt: timestamp} or run initializeSequentialCounters() in your setup script.';
    } else if (probeResults.lockRead === 'permission-denied') {
      reasonHint = 'Firestore rejected "' + txPhase + '" on project "' + projectId + '" because the latest firestore.rules (orderIdempotencyLocks) are not active (' + JSON.stringify(probeResults) + ').';
    } else if (probeResults.orderRead === 'permission-denied') {
      reasonHint = 'Firestore denied reading "orders/' + candidateOrderId + '" on project "' + projectId + '" during sequence check (' + JSON.stringify(probeResults) + '). Publish the latest firestore.rules or check for an existing conflicting document.';
    } else if (txPhase.includes('create:counters/orders')) {
      reasonHint = 'Order creation failed while creating the counters/orders document. This is the first order on this system. ' +
        'The counter document should be created automatically, but Firestore rejected it. ' +
        'Please manually create the document "counters/orders" in Firebase Console with fields: {count: 0, updatedAt: <current timestamp>} ' +
        'or run initializeSequentialCounters() helper function. (probes=' + JSON.stringify(probeResults) + ')';
    } else {
      reasonHint = 'Order creation write commit was denied by Firestore security rules on project "' + projectId + '" at "' + txPhase + '" (uid=' + uid + '; probes=' + JSON.stringify(probeResults) + issuesText + '). ' +
        'Publish the updated firestore.rules in Firebase Console (Firestore Database -> Rules -> Publish) or via "npx -y firebase-tools@latest deploy --only firestore:rules --project ' + projectId + '" and try again.';
    }

    const wrapped = new Error(reasonHint);
    wrapped.code = 'permission-denied';
    wrapped.isAppError = true;
    throw wrapped;
  }
  
  throw lastError || new Error('Order creation failed after maximum retries.');
}

function mapCustomerOrdersSnapshot(snapshot) {
  const orders = snapshot.docs.map((docSnap) => normalizeOrderRecord(docSnap.id, docSnap.data()));
  orders.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return orders;
}

export async function fetchCustomerOrders(uid, deps = DEFAULT_ORDER_DEPS) {
  if (!deps.db || !uid) return [];

  const q = deps.query(
    deps.collection(deps.db, COLLECTIONS.ORDERS),
    deps.where('userId', '==', uid),
  );
  const snapshot = await deps.getDocs(q);
  return mapCustomerOrdersSnapshot(snapshot);
}

export function subscribeToCustomerOrders(uid, onData, onError, deps = DEFAULT_ORDER_DEPS) {
  if (!deps.db || !uid) {
    onData?.([]);
    return () => {};
  }

  const q = deps.query(
    deps.collection(deps.db, COLLECTIONS.ORDERS),
    deps.where('userId', '==', uid),
  );

  return deps.onSnapshot(
    q,
    (snapshot) => {
      onData?.(mapCustomerOrdersSnapshot(snapshot));
    },
    (err) => {
      onError?.(err);
    },
  );
}

// ============================================================================
// Admin Order Management, Separate Payment Verification & Atomic Inventory
// ============================================================================

function mapAdminOrdersSnapshot(snapshot) {
  const orders = snapshot.docs.map((docSnap) => normalizeOrderRecord(docSnap.id, docSnap.data()));
  orders.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return orders;
}

export async function fetchAllOrdersAdmin(deps = DEFAULT_ORDER_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const snapshot = await deps.getDocs(deps.collection(deps.db, COLLECTIONS.ORDERS));
  return mapAdminOrdersSnapshot(snapshot);
}

export function subscribeToAllOrdersAdmin(onData, onError, deps = DEFAULT_ORDER_DEPS) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => {};
  }

  return deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.ORDERS),
    (snapshot) => {
      onData?.(mapAdminOrdersSnapshot(snapshot));
    },
    (err) => {
      onError?.(err);
    },
  );
}

/**
 * Updates fulfillment `orderStatus` independently of `paymentStatus`.
 * Enforces valid status transitions, atomically deducts variant stock on confirmation/fulfillment,
 * restores stock on cancellation when deducted, appends to `statusHistory`,
 * and records `inventoryLogs` + `order_updates` audit logs.
 */
export async function updateOrderStatusAdmin(
  orderId,
  statusInput,
  { adminUid = 'admin', note = '', deps = DEFAULT_ORDER_DEPS } = {},
) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const nextStatus = toFirestoreOrderStatus(statusInput);
  const nextLabel = normalizeOrderStatusLabel(nextStatus);

  return deps.runTransaction(deps.db, async (tx) => {
    const orderRef = deps.doc(deps.db, COLLECTIONS.ORDERS, orderId);
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists()) {
      throw new Error(`Order #${orderId} was not found.`);
    }

    const orderData = orderSnap.data();
    const currentStatus = normalizeCanonicalOrderStatus(orderData.orderStatus);
    if (currentStatus === nextStatus) {
      throw new Error(`Order #${orderId} is already marked ${nextLabel}.`);
    }

    const allowedNext = getAllowedNextOrderStatuses(currentStatus);
    if (!allowedNext.includes(nextStatus)) {
      throw new Error(
        `Invalid order status transition: cannot move from "${normalizeOrderStatusLabel(currentStatus)}" to "${nextLabel}".`,
      );
    }

    const alreadyDeducted = Boolean(orderData.inventoryDeducted);
    const shouldDeduct = !alreadyDeducted && STOCK_DEDUCTING_STATUSES.has(nextStatus);
    const shouldRestore = alreadyDeducted && nextStatus === 'cancelled';

    const items =
      Array.isArray(orderData.products) && orderData.products.length > 0
        ? orderData.products
        : Array.isArray(orderData.items)
          ? orderData.items
          : [];

    const variantItems = items.filter(
      (item) => item.variantId && !String(item.variantId).includes('_legacy_'),
    );

    const aggregatedByVariant = new Map();
    for (const item of variantItems) {
      const existing = aggregatedByVariant.get(item.variantId) || {
        variantId: item.variantId,
        productId: item.productId || '',
        colorId: item.colorId || '',
        sku: item.sku || '',
        name: item.productName || item.name || 'Item',
        size: item.size || '',
        color: item.color || '',
        quantity: 0,
      };
      existing.quantity += Math.max(1, Math.floor(Number(item.quantity) || 1));
      aggregatedByVariant.set(item.variantId, existing);
    }

    // Phase 1: Read all affected variants before writes
    const variantSnapshots = new Map();
    if (shouldDeduct || shouldRestore) {
      for (const entry of aggregatedByVariant.values()) {
        const varRef = deps.doc(deps.db, COLLECTIONS.PRODUCT_VARIANTS, entry.variantId);
        const varSnap = await tx.get(varRef);
        variantSnapshots.set(entry.variantId, { varRef, varSnap, entry });
      }
    }

    // Phase 2: Validate stock sufficiency before writing
    if (shouldDeduct) {
      for (const { varSnap, entry } of variantSnapshots.values()) {
        if (!varSnap.exists()) {
          throw new Error(
            `Cannot confirm order: variant "${entry.sku || entry.variantId}" (${entry.name}) no longer exists.`,
          );
        }
        const varData = varSnap.data();
        const available = Math.max(0, Math.floor(Number(varData.stockQuantity) || 0));
        if (available < entry.quantity) {
          throw new Error(
            `Insufficient stock for "${entry.name}" (${entry.sku || `${entry.color} ${entry.size}`}). Requested ${entry.quantity}, available ${available}.`,
          );
        }
      }
    }

    const ts = deps.serverTimestamp();
    const historyTs = createHistoryTimestamp(deps);

    // Phase 3: Apply atomic stock updates & write inventoryLogs
    if (shouldDeduct) {
      for (const { varRef, varSnap, entry } of variantSnapshots.values()) {
        const varData = varSnap.data();
        const prevStock = Math.max(0, Math.floor(Number(varData.stockQuantity) || 0));
        const newStock = prevStock - entry.quantity;

        tx.update(varRef, {
          stockQuantity: newStock,
          updatedAt: ts,
        });

        const logRef = deps.doc(deps.collection(deps.db, COLLECTIONS.INVENTORY_LOGS));
        tx.set(logRef, {
          logId: logRef.id,
          orderId,
          productId: varData.productId || entry.productId,
          colorId: varData.colorId || entry.colorId,
          variantId: entry.variantId,
          sku: varData.sku || entry.sku,
          action: 'order_confirmed',
          delta: -entry.quantity,
          previousStock: prevStock,
          newStock,
          performedBy: adminUid || 'admin',
          createdAt: ts,
        });
      }
    } else if (shouldRestore) {
      for (const { varRef, varSnap, entry } of variantSnapshots.values()) {
        if (!varSnap.exists()) continue;
        const varData = varSnap.data();
        const prevStock = Math.max(0, Math.floor(Number(varData.stockQuantity) || 0));
        const newStock = prevStock + entry.quantity;

        tx.update(varRef, {
          stockQuantity: newStock,
          updatedAt: ts,
        });

        const logRef = deps.doc(deps.collection(deps.db, COLLECTIONS.INVENTORY_LOGS));
        tx.set(logRef, {
          logId: logRef.id,
          orderId,
          productId: varData.productId || entry.productId,
          colorId: varData.colorId || entry.colorId,
          variantId: entry.variantId,
          sku: varData.sku || entry.sku,
          action: 'order_cancelled',
          delta: entry.quantity,
          previousStock: prevStock,
          newStock,
          performedBy: adminUid || 'admin',
          createdAt: ts,
        });
      }
    }

    const defaultMessage = shouldDeduct
      ? `Order marked ${nextLabel} and variant inventory deducted.`
      : shouldRestore
        ? `Order cancelled and reserved variant inventory restored.`
        : `Order status updated to ${nextLabel}.`;

    const existingHistory = Array.isArray(orderData.statusHistory) ? orderData.statusHistory : [];
    const nextHistory = [
      ...existingHistory.slice(-49),
      {
        type: 'order',
        previousStatus: currentStatus,
        newStatus: nextStatus,
        updatedBy: adminUid || 'admin',
        timestamp: historyTs,
        note: String(note || '').trim().slice(0, 300) || defaultMessage,
      },
    ];

    const orderUpdates = {
      orderStatus: nextStatus,
      statusHistory: nextHistory,
      updatedAt: ts,
    };
    if (shouldDeduct) {
      orderUpdates.inventoryDeducted = true;
      orderUpdates.stockDeductedAt = ts;
    } else if (shouldRestore) {
      orderUpdates.inventoryDeducted = false;
    }

    tx.update(orderRef, orderUpdates);

    const updateLogRef = deps.doc(deps.collection(deps.db, COLLECTIONS.ORDER_UPDATES));
    tx.set(updateLogRef, {
      orderId,
      status: nextStatus,
      message: String(note || '').trim().slice(0, 500) || defaultMessage,
      expectedDeliveryDate: orderData.expectedDeliveryDate ?? null,
      updatedBy: adminUid || 'admin',
      updatedAt: ts,
    });

    return {
      orderId,
      orderStatus: nextStatus,
      statusLabel: nextLabel,
      inventoryDeducted: shouldDeduct ? true : shouldRestore ? false : alreadyDeducted,
      statusHistory: nextHistory,
    };
  });
}

/**
 * Updates `paymentStatus` independently of `orderStatus` for Manual UPI Verification.
 * Records `verifiedBy`, `verifiedAt`, and an entry in `statusHistory`.
 */
export async function updatePaymentStatusAdmin(
  orderId,
  paymentInput,
  { adminUid = 'admin', note = '', deps = DEFAULT_ORDER_DEPS } = {},
) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const nextPaymentStatus = normalizePaymentStatus(paymentInput);

  return deps.runTransaction(deps.db, async (tx) => {
    const orderRef = deps.doc(deps.db, COLLECTIONS.ORDERS, orderId);
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists()) {
      throw new Error(`Order #${orderId} was not found.`);
    }

    const orderData = orderSnap.data();
    const currentPayment = normalizePaymentStatus(orderData.paymentStatus);
    if (currentPayment === nextPaymentStatus) {
      throw new Error(`Payment for order #${orderId} is already marked ${nextPaymentStatus}.`);
    }

    const allowedNext = getAllowedNextPaymentStatuses(currentPayment);
    if (!allowedNext.includes(nextPaymentStatus)) {
      throw new Error(
        `Invalid payment status transition: cannot move from "${currentPayment}" to "${nextPaymentStatus}".`,
      );
    }

    const ts = deps.serverTimestamp();
    const historyTs = createHistoryTimestamp(deps);
    const defaultNote =
      nextPaymentStatus === 'paid'
        ? 'Manual UPI payment verified and marked paid.'
        : nextPaymentStatus === 'failed'
          ? 'Manual UPI payment marked failed.'
          : nextPaymentStatus === 'refunded'
            ? 'Payment marked refunded.'
            : 'Payment reset to pending verification.';

    const existingHistory = Array.isArray(orderData.statusHistory) ? orderData.statusHistory : [];
    const nextHistory = [
      ...existingHistory.slice(-49),
      {
        type: 'payment',
        previousStatus: currentPayment,
        newStatus: nextPaymentStatus,
        updatedBy: adminUid || 'admin',
        timestamp: historyTs,
        note: String(note || '').trim().slice(0, 300) || defaultNote,
      },
    ];

    const paymentUpdates = {
      paymentStatus: nextPaymentStatus,
      verifiedBy: adminUid || 'admin',
      verifiedAt: ts,
      statusHistory: nextHistory,
      updatedAt: ts,
    };

    tx.update(orderRef, paymentUpdates);

    return {
      orderId,
      paymentStatus: nextPaymentStatus,
      verifiedBy: adminUid || 'admin',
      statusHistory: nextHistory,
    };
  });
}

/**
 * Initialize sequential counter documents for customers and orders.
 * This should be run once during system setup or when deploying to a new Firebase project.
 * 
 * @param {Object} deps - Dependency injection object (optional, uses defaults if not provided)
 * @returns {Promise<{initialized: string[], skipped: string[], errors: Array}>} Initialization result
 * 
 * @example
 * import { initializeSequentialCounters } from './services/orderService';
 * 
 * // During app initialization or admin setup
 * const result = await initializeSequentialCounters();
 * console.log('Initialized:', result.initialized);
 * console.log('Skipped:', result.skipped);
 */
export async function initializeSequentialCounters(deps = DEFAULT_ORDER_DEPS) {
  const result = {
    initialized: [],
    skipped: [],
    errors: [],
  };
  
  const counters = ['customers', 'orders'];
  
  for (const counterId of counters) {
    try {
      const counterRef = deps.doc(deps.db, COLLECTIONS.COUNTERS, counterId);
      const counterSnap = await deps.getDoc(counterRef);
      
      if (counterSnap.exists()) {
        result.skipped.push(counterId);
      } else {
        // Create counter with initial count of 0
        await deps.setDoc(counterRef, {
          count: 0,
          updatedAt: deps.serverTimestamp(),
        });
        result.initialized.push(counterId);
      }
    } catch (error) {
      result.errors.push({
        counterId,
        error: error.message,
        code: error.code,
      });
    }
  }
  
  return result;
}

