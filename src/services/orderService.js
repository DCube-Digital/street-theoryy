/**
 * Order Service
 * Handles order creation, normalization, real-time customer/admin listeners,
 * and admin payment/fulfillment status updates with statusHistory tracking.
 */

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  STORE_INFO,
  WHATSAPP_ADMIN_PHONE,
  calculateDeliveryCharge,
} from '../config/store';
import { formatSequentialCustomerId, isFriendlyCustomerId } from '../utils/customerId';
import { formatCurrency, getTimestampMillis } from '../utils/formatters';
import { COLLECTIONS, ROLES } from '../utils/roles';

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

function formatOrderId(counter) {
  const paddedNum = String(counter).padStart(6, '0');
  return `ST-ORD-${paddedNum}`;
}

function calculateOrderTotals(cartItems) {
  const subtotal = cartItems.reduce((sum, item) => {
    const price = Number(item.sellingPrice ?? item.price) || 0;
    const qty = Number(item.quantity) || 0;
    return sum + price * qty;
  }, 0);

  const deliveryCharge = calculateDeliveryCharge(subtotal);
  const total = subtotal + deliveryCharge;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    deliveryCharge: Math.round(deliveryCharge * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}

function validateOrderData(cartItems, deliveryAddress, userProfile) {
  const errors = [];

  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    errors.push('Cart is empty');
  } else {
    cartItems.forEach((item, idx) => {
      if (!item.productId) errors.push(`Item ${idx + 1}: Missing product ID`);
      if (!item.name) errors.push(`Item ${idx + 1}: Missing product name`);
      const itemPrice = Number(item.sellingPrice ?? item.price);
      if (!Number.isFinite(itemPrice) || itemPrice <= 0) {
        errors.push(`Item ${idx + 1}: Invalid price`);
      }
      if (!item.quantity || item.quantity <= 0) errors.push(`Item ${idx + 1}: Invalid quantity`);
    });
  }

  if (!deliveryAddress) {
    errors.push('Delivery address is required');
  } else {
    if (!deliveryAddress.fullName?.trim()) errors.push('Full name is required');
    if (!deliveryAddress.mobileNumber?.trim()) errors.push('Mobile number is required');
    if (!deliveryAddress.houseAddress?.trim()) errors.push('House address is required');
    if (!deliveryAddress.city?.trim()) errors.push('City is required');
    if (!deliveryAddress.state?.trim()) errors.push('State is required');
    if (!deliveryAddress.pincode?.trim()) errors.push('Pincode is required');
  }

  if (!userProfile?.uid) {
    errors.push('User not authenticated');
  }

  return errors;
}

/**
 * Normalizes any order document (both legacy `products` and rebuilt `items` shapes)
 * so Customer My Orders, Tracking Timeline, and Admin Orders read consistent fields.
 */
export function normalizeOrderRecord(id, data = {}) {
  const addr = data.deliveryAddress || {};
  const customerDetails = data.customerDetails || {};
  const resolvedUid = data.userId || data.customerUid || '';
  const resolvedCustomerId = data.customerId || customerDetails.customerId || '';
  const fullName =
    customerDetails.name || data.customerName || addr.fullName || addr.name || 'Customer';
  const mobileNumber = String(
    customerDetails.mobileNumber ??
      data.customerPhone ??
      data.mobileNumber ??
      data.phone ??
      addr.mobileNumber ??
      addr.phone ??
      '',
  ).trim();
  const email = String(customerDetails.email ?? data.customerEmail ?? '').trim();

  const street = String(
    addr.houseAddress || addr.line1 || addr.addressLine1 || addr.street || '',
  ).trim();
  const area = String(addr.area || '').trim();
  const city = String(addr.city || '').trim();
  const state = String(addr.state || '').trim();
  const pincode = String(addr.pincode || addr.postalCode || '').trim();

  const rawLineItems =
    Array.isArray(data.products) && data.products.length > 0
      ? data.products
      : Array.isArray(data.items)
        ? data.items
        : [];

  const normalizedProducts = rawLineItems.map((item) => {
    const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
    const unitPrice = Number(item.unitPrice ?? item.sellingPrice ?? item.price ?? item.originalPrice) || 0;
    const originalPrice = Number(item.originalPrice ?? unitPrice) || unitPrice;
    const itemSubtotal =
      Number(item.subtotal ?? item.itemSubtotal ?? unitPrice * quantity) || 0;
    const productName = item.productName || item.name || 'Garment';
    const productImage = item.productImage || item.imageUrl || '';

    return {
      productId: item.productId || '',
      colorId: item.colorId || '',
      variantId: item.variantId || '',
      sku: item.sku || '',
      name: productName,
      productName,
      imageUrl: productImage,
      productImage,
      size: item.size || '',
      color: item.color || '',
      quantity,
      price: unitPrice,
      unitPrice,
      originalPrice,
      sellingPrice: unitPrice,
      subtotal: Math.round(itemSubtotal * 100) / 100,
      itemSubtotal: Math.round(itemSubtotal * 100) / 100,
    };
  });

  const computedQty = normalizedProducts.reduce((sum, item) => sum + item.quantity, 0);
  const totalQuantity = Number(data.totalQuantity) || computedQty;
  const canonicalOrderStatus = normalizeCanonicalOrderStatus(data.orderStatus);
  const paymentStatus = normalizePaymentStatus(data.paymentStatus);

  const normalizedHistory = Array.isArray(data.statusHistory) && data.statusHistory.length > 0
    ? data.statusHistory.map((entry) => ({
        type: entry?.type || 'order',
        previousStatus: entry?.previousStatus ?? null,
        newStatus: entry?.newStatus || canonicalOrderStatus,
        updatedBy: entry?.updatedBy || '',
        timestamp: entry?.timestamp ?? null,
        timestampMs: getTimestampMillis(entry?.timestamp),
        note: entry?.note || '',
      }))
    : [
        {
          type: 'order',
          previousStatus: null,
          newStatus: 'placed',
          updatedBy: resolvedUid,
          timestamp: data.createdAt ?? null,
          timestampMs: getTimestampMillis(data.createdAt),
          note: 'Order placed via WhatsApp checkout.',
        },
      ];

  const rawPaymentMethod = String(data.paymentMethod || '').trim();
  const formattedPaymentMethod =
    !rawPaymentMethod || rawPaymentMethod.toLowerCase() === 'cod'
      ? 'MANUAL UPI / WHATSAPP'
      : rawPaymentMethod;

  return {
    ...data,
    id: data.id || id,
    orderId: data.orderId || id,
    orderNumber: data.orderNumber || 0,
    userId: resolvedUid,
    customerUid: resolvedUid,
    customerId: resolvedCustomerId,
    customerDetails: {
      customerId: resolvedCustomerId,
      name: fullName,
      email,
      mobileNumber,
    },
    customerName: fullName,
    customerEmail: email,
    customerPhone: mobileNumber,
    phone: mobileNumber,
    mobileNumber,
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
    itemCount: data.itemCount || normalizedProducts.length,
    totalQuantity,
    subtotal: Number(data.subtotal ?? data.totalAmount ?? 0),
    deliveryCharge: Number(data.deliveryCharge ?? 0),
    totalAmount: Number(data.totalAmount ?? data.subtotal ?? 0),
    currency: data.currency || 'INR',
    paymentMethod: formattedPaymentMethod,
    paymentStatus,
    verifiedBy: data.verifiedBy || '',
    verifiedAt: data.verifiedAt || null,
    orderStatus: canonicalOrderStatus,
    rawOrderStatus: data.orderStatus || canonicalOrderStatus,
    statusLabel: normalizeOrderStatusLabel(canonicalOrderStatus),
    statusHistory: normalizedHistory,
    source: data.source || data.orderSource || 'web',
    orderSource: data.orderSource || data.source || 'WhatsApp',
    inventoryDeducted: Boolean(data.inventoryDeducted),
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
    createdAtMs: getTimestampMillis(data.createdAt),
    updatedAtMs: getTimestampMillis(data.updatedAt),
  };
}

export const normalizeOrderForAdmin = normalizeOrderRecord;

/**
 * Create order with transaction.
 * Writes both `userId` and `customerUid` plus initial `statusHistory`.
 */
export async function createOrder(cartItems, deliveryAddress, userProfile) {
  try {
    const validationErrors = validateOrderData(cartItems, deliveryAddress, userProfile);
    if (validationErrors.length > 0) {
      throw new Error(`Validation failed: ${validationErrors.join(', ')}`);
    }

    const userId = userProfile.uid;
    const now = new Date();
    const createdTimestamp = Timestamp.fromDate(now);

    const { subtotal, deliveryCharge, total } = calculateOrderTotals(cartItems);

    const result = await runTransaction(db, async (transaction) => {
      const counterRef = doc(db, COLLECTIONS.COUNTERS, 'orders');
      const userRef = doc(db, COLLECTIONS.USERS, userId);

      // Perform all Firestore reads before any writes in the transaction
      const [counterSnap, userSnap] = await Promise.all([
        transaction.get(counterRef),
        transaction.get(userRef),
      ]);

      let nextCounter = 1;
      if (counterSnap.exists()) {
        nextCounter = (counterSnap.data().count || 0) + 1;
      }

      const orderId = formatOrderId(nextCounter);
      const orderRef = doc(db, COLLECTIONS.ORDERS, orderId);
      const existingOrder = await transaction.get(orderRef);

      if (existingOrder.exists()) {
        throw new Error(`Order ${orderId} already exists. Please refresh and try again.`);
      }

      const userData = userSnap.exists() ? userSnap.data() : null;
      const isCustomerAccount = !userData || userData.role !== ROLES.ADMIN;

      let resolvedCustomerId = String(
        (isFriendlyCustomerId(userData?.customerId) ? userData.customerId : '') ||
          (isFriendlyCustomerId(userProfile.customerId) ? userProfile.customerId : ''),
      ).trim();

      let shouldBackfillCustomerId = false;
      let customerCounterRef = null;
      let nextCustomerCount = 0;

      if (isCustomerAccount && !resolvedCustomerId) {
        customerCounterRef = doc(db, COLLECTIONS.COUNTERS, 'customers');
        const customerCounterSnap = await transaction.get(customerCounterRef);
        const currentCustCount = customerCounterSnap.exists()
          ? Math.max(0, Number(customerCounterSnap.data().count) || 0)
          : 0;
        nextCustomerCount = currentCustCount + 1;
        resolvedCustomerId = formatSequentialCustomerId(nextCustomerCount);
        shouldBackfillCustomerId = true;
      }

      const items = cartItems.map((item) => {
        const unitPrice = Number(item.sellingPrice ?? item.price ?? item.originalPrice) || 0;
        const origPrice = Number(item.originalPrice ?? unitPrice) || unitPrice;
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        return {
          productId: item.productId,
          colorId: item.colorId || '',
          variantId: item.variantId || '',
          sku: item.sku || '',
          name: item.name || item.productName || 'Garment',
          size: item.size || '',
          color: item.color || '',
          quantity: qty,
          price: unitPrice,
          originalPrice: origPrice,
          sellingPrice: unitPrice,
          subtotal: Math.round(unitPrice * qty * 100) / 100,
          imageUrl: item.imageUrl || item.productImage || '',
        };
      });

      const resolvedName = userProfile.name || userData?.name || deliveryAddress.fullName.trim();
      const resolvedEmail = userProfile.email || userData?.email || '';
      const resolvedPhone = deliveryAddress.mobileNumber.trim();

      const orderData = {
        orderId,
        orderNumber: nextCounter,
        userId,
        customerUid: userId,
        customerId: resolvedCustomerId,
        customerDetails: {
          customerId: resolvedCustomerId,
          name: resolvedName,
          email: resolvedEmail,
          mobileNumber: resolvedPhone,
        },
        customerName: resolvedName,
        customerEmail: resolvedEmail,
        customerPhone: resolvedPhone,
        items,
        itemCount: items.length,
        totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
        subtotal,
        deliveryCharge,
        totalAmount: total,
        currency: 'INR',
        deliveryAddress: {
          fullName: deliveryAddress.fullName.trim(),
          mobileNumber: deliveryAddress.mobileNumber.trim(),
          houseAddress: deliveryAddress.houseAddress.trim(),
          area: deliveryAddress.area?.trim() || '',
          city: deliveryAddress.city.trim(),
          state: deliveryAddress.state.trim(),
          pincode: deliveryAddress.pincode.trim(),
        },
        orderStatus: 'placed',
        paymentStatus: 'pending',
        paymentMethod: 'MANUAL UPI PAYMENT',
        verifiedBy: '',
        verifiedAt: null,
        statusHistory: [
          {
            type: 'order',
            previousStatus: null,
            newStatus: 'placed',
            updatedBy: userId,
            timestamp: createdTimestamp,
            note: 'Order placed via WhatsApp checkout.',
          },
        ],
        createdAt: createdTimestamp,
        updatedAt: createdTimestamp,
        source: 'web',
        orderSource: 'WhatsApp',
        notes: '',
      };

      if (shouldBackfillCustomerId && customerCounterRef) {
        transaction.set(
          customerCounterRef,
          { count: nextCustomerCount, updatedAt: createdTimestamp },
          { merge: true },
        );
        if (userSnap.exists()) {
          transaction.update(userRef, {
            customerId: resolvedCustomerId,
            updatedAt: createdTimestamp,
          });
        }
      }

      transaction.set(
        counterRef,
        {
          count: nextCounter,
          lastOrderId: orderId,
          updatedAt: createdTimestamp,
        },
        { merge: true },
      );

      transaction.set(orderRef, orderData);

      return { orderId, orderData };
    });

    return {
      orderId: result.orderId,
      order: normalizeOrderRecord(result.orderId, result.orderData),
    };
  } catch (error) {
    console.error('Order creation failed:', error);
    throw new Error(error.message || 'Failed to create order. Please try again.');
  }
}

function generateOrderWhatsAppMessage(order) {
  const lines = [];

  lines.push('🛍️ *STREET THEORY - New Order*');
  lines.push('');
  lines.push(`📋 *Order ID:* ${order.orderId}`);
  const createdMs = getTimestampMillis(order.createdAt) || Date.now();
  lines.push(`📅 *Date:* ${new Date(createdMs).toLocaleString('en-IN')}`);
  lines.push('');

  lines.push('👤 *Customer Details*');
  lines.push(`Name: ${order.customerName}`);
  lines.push(`Phone: ${order.customerPhone}`);
  if (order.customerEmail) {
    lines.push(`Email: ${order.customerEmail}`);
  }
  lines.push('');

  lines.push('📦 *Order Items*');
  lines.push('');

  let totalOriginalPrice = 0;
  let totalSellingPrice = 0;

  (order.items || []).forEach((item, idx) => {
    const originalPrice = Number(item.originalPrice) || Number(item.price) || 0;
    const sellingPrice = Number(item.sellingPrice) || Number(item.price) || originalPrice;
    const quantity = Number(item.quantity) || 1;

    const itemOriginalTotal = originalPrice * quantity;
    const itemSellingTotal = sellingPrice * quantity;
    const hasDiscount = originalPrice > sellingPrice;

    totalOriginalPrice += itemOriginalTotal;
    totalSellingPrice += itemSellingTotal;

    lines.push(`*${idx + 1}. ${item.name}*`);

    const details = [];
    if (item.size) details.push(`Size: ${item.size}`);
    if (item.color) details.push(`Color: ${item.color}`);
    if (details.length > 0) {
      lines.push(`   ${details.join(' | ')}`);
    }

    lines.push(`   Quantity: ${quantity}`);

    if (hasDiscount) {
      lines.push(`   Original Price: ₹${originalPrice.toFixed(2)}`);
      lines.push(`   Discount Price: ₹${sellingPrice.toFixed(2)}`);
    } else {
      lines.push(`   Price: ₹${sellingPrice.toFixed(2)} each`);
    }

    lines.push(`   Subtotal: ₹${itemSellingTotal.toFixed(2)}`);

    if (idx < order.items.length - 1) {
      lines.push('');
    }
  });

  lines.push('');
  lines.push('═'.repeat(30));
  lines.push('💰 *Payment Summary*');
  lines.push('');

  const totalDiscount = totalOriginalPrice - totalSellingPrice;
  if (totalDiscount > 0) {
    lines.push(`Original Items Total: ₹${totalOriginalPrice.toFixed(2)}`);
    lines.push(`Discount: -₹${totalDiscount.toFixed(2)}`);
    lines.push(`Items Subtotal: ₹${totalSellingPrice.toFixed(2)}`);
  } else {
    lines.push(`Items Subtotal: ₹${totalSellingPrice.toFixed(2)}`);
  }

  lines.push(
    `Delivery Charge: ${order.deliveryCharge === 0 ? 'FREE' : '₹' + order.deliveryCharge.toFixed(2)}`,
  );
  lines.push('');
  lines.push(`*TOTAL AMOUNT: ₹${order.totalAmount.toFixed(2)}*`);
  lines.push(`Payment Method: ${String(order.paymentMethod || 'MANUAL UPI PAYMENT').toUpperCase()}`);
  lines.push('');

  lines.push('═'.repeat(30));
  lines.push('📍 *Delivery Address*');
  lines.push('');
  const addr = order.deliveryAddress || {};
  lines.push(`${addr.fullName || order.customerName}`);
  lines.push(`${addr.mobileNumber || order.customerPhone}`);
  lines.push(`${addr.houseAddress || ''}`);
  if (addr.area) lines.push(`${addr.area}`);
  lines.push(`${addr.city || ''}, ${addr.state || ''}`);
  lines.push(`PIN: ${addr.pincode || ''}`);
  lines.push('');
  lines.push('Thank you for shopping with Street Theory! 🙏');

  return encodeURIComponent(lines.join('\n'));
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
  const safeMobile = String(mobileNumber || phone || '').trim();
  const safeStreet = String(houseAddress || address || '').trim();
  const safeArea = String(area || '').trim();
  const orderLines =
    Array.isArray(products) && products.length > 0
      ? products
      : Array.isArray(items)
        ? items
        : [];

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
    const unit = Number(item.unitPrice ?? item.sellingPrice ?? item.price) || 0;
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

export function buildWhatsAppOrderUrl(input) {
  const message = typeof input === 'string' ? input : buildWhatsAppOrderMessage(input);
  const phoneNumber = WHATSAPP_ADMIN_PHONE.replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  return phoneNumber ? `https://wa.me/${phoneNumber}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function createWhatsAppOrder(cartItems, deliveryAddress, userProfile) {
  try {
    const { orderId, order } = await createOrder(cartItems, deliveryAddress, userProfile);

    const message = generateOrderWhatsAppMessage(order);
    const phoneNumber = WHATSAPP_ADMIN_PHONE.replace(/\D/g, '');
    const whatsappUrl = phoneNumber
      ? `https://wa.me/${phoneNumber}?text=${message}`
      : `https://wa.me/?text=${message}`;

    return {
      success: true,
      orderId,
      order,
      whatsappUrl,
    };
  } catch (error) {
    console.error('WhatsApp order creation failed:', error);
    return {
      success: false,
      error: error.message || 'Failed to create order',
    };
  }
}

export async function getUserOrders(userId) {
  if (!db || !userId) return [];

  const ordersRef = collection(db, 'orders');
  const [byCustomerUid, byUserId] = await Promise.allSettled([
    getDocs(query(ordersRef, where('customerUid', '==', userId))),
    getDocs(query(ordersRef, where('userId', '==', userId))),
  ]);

  const merged = new Map();
  for (const res of [byCustomerUid, byUserId]) {
    if (res.status === 'fulfilled') {
      res.value.docs.forEach((docSnap) => {
        merged.set(docSnap.id, normalizeOrderRecord(docSnap.id, docSnap.data()));
      });
    }
  }

  if (byCustomerUid.status === 'rejected' && byUserId.status === 'rejected') {
    throw byCustomerUid.reason;
  }

  const orders = Array.from(merged.values());
  orders.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return orders;
}

export async function getOrder(orderId) {
  const orderRef = doc(db, 'orders', orderId);
  const orderSnap = await getDoc(orderRef);

  if (!orderSnap.exists()) {
    throw new Error('Order not found');
  }

  return normalizeOrderRecord(orderSnap.id, orderSnap.data());
}

/**
 * Subscribe to a customer's orders in real time (`customerUid` + `userId` queries without
 * composite index requirements, sorted newest-first in JS and normalized for UI consumption).
 */
export function subscribeToUserOrders(userId, onData, onError) {
  if (!db || !userId) {
    onData?.([]);
    return () => {};
  }

  const ordersRef = collection(db, 'orders');
  const buckets = {
    customerUid: new Map(),
    userId: new Map(),
    customerId: new Map(),
  };
  const settled = {
    customerUid: false,
    userId: false,
    customerId: false,
  };
  const errors = {
    customerUid: null,
    userId: null,
    customerId: null,
  };

  const emitMerged = () => {
    if (!settled.customerUid && !settled.userId) return;

    const merged = new Map();
    [buckets.customerUid, buckets.userId, buckets.customerId].forEach((bucket) => {
      bucket.forEach((order, id) => {
        merged.set(id, order);
      });
    });

    const list = Array.from(merged.values());
    list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData?.(list);
  };

  const handleQueryError = (key) => (err) => {
    settled[key] = true;
    errors[key] = err;

    if (errors.customerUid && errors.userId) {
      onError?.(err);
      return;
    }
    emitMerged();
  };

  const handleQuerySnapshot = (key) => (snapshot) => {
    const nextBucket = new Map();
    snapshot.docs.forEach((docSnap) => {
      nextBucket.set(docSnap.id, normalizeOrderRecord(docSnap.id, docSnap.data()));
    });
    buckets[key] = nextBucket;
    errors[key] = null;
    settled[key] = true;
    emitMerged();
  };

  const unsubCustomerUid = onSnapshot(
    query(ordersRef, where('customerUid', '==', userId)),
    handleQuerySnapshot('customerUid'),
    handleQueryError('customerUid'),
  );

  const unsubUserId = onSnapshot(
    query(ordersRef, where('userId', '==', userId)),
    handleQuerySnapshot('userId'),
    handleQueryError('userId'),
  );

  const unsubCustomerId = onSnapshot(
    query(ordersRef, where('customerId', '==', userId)),
    handleQuerySnapshot('customerId'),
    () => {
      settled.customerId = true;
    },
  );

  return () => {
    unsubCustomerUid();
    unsubUserId();
    unsubCustomerId();
  };
}

export const subscribeToCustomerOrders = subscribeToUserOrders;

export function subscribeToOrder(orderId, callback, onError) {
  if (!db || !orderId) {
    callback?.(null);
    return () => {};
  }

  const orderRef = doc(db, 'orders', orderId);

  return onSnapshot(
    orderRef,
    (docSnap) => {
      if (docSnap.exists()) {
        callback?.(normalizeOrderRecord(docSnap.id, docSnap.data()));
      } else {
        callback?.(null);
      }
    },
    (error) => {
      console.error('Order subscription error:', error);
      onError?.(error);
      if (!onError) callback?.(null);
    },
  );
}

export function subscribeToAllOrdersAdmin(onData, onError) {
  if (!db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => {};
  }

  return onSnapshot(
    collection(db, 'orders'),
    (snapshot) => {
      const orders = snapshot.docs.map((docSnap) =>
        normalizeOrderRecord(docSnap.id, docSnap.data()),
      );
      orders.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData?.(orders);
    },
    (error) => {
      console.error('Orders subscription error:', error);
      onError?.(error);
      if (!onError) onData?.([]);
    },
  );
}

/**
 * Updates `orderStatus` transactionally and appends a timestamped entry to `statusHistory`
 * so the customer's `/my-orders` timeline and badges update live.
 */
export async function updateOrderStatusAdmin(
  orderId,
  statusInput,
  { adminUid = 'admin', note = '' } = {},
) {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  const nextStatus = toFirestoreOrderStatus(statusInput);
  const nextLabel = normalizeOrderStatusLabel(nextStatus);

  return runTransaction(db, async (transaction) => {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnap = await transaction.get(orderRef);

    if (!orderSnap.exists()) {
      throw new Error(`Order ${orderId} not found.`);
    }

    const orderData = orderSnap.data();
    const currentStatus = normalizeCanonicalOrderStatus(orderData.orderStatus);
    if (currentStatus === nextStatus) {
      return {
        orderId,
        orderStatus: nextStatus,
        statusLabel: nextLabel,
      };
    }

    const nowTs = Timestamp.fromDate(new Date());
    const existingHistory = Array.isArray(orderData.statusHistory)
      ? orderData.statusHistory
      : [
          {
            type: 'order',
            previousStatus: null,
            newStatus: currentStatus,
            updatedBy: orderData.userId || orderData.customerUid || 'system',
            timestamp: orderData.createdAt || nowTs,
            note: 'Order placed via WhatsApp checkout.',
          },
        ];

    const nextHistory = [
      ...existingHistory.slice(-49),
      {
        type: 'order',
        previousStatus: currentStatus,
        newStatus: nextStatus,
        updatedBy: adminUid || 'admin',
        timestamp: nowTs,
        note: String(note || '').trim().slice(0, 300) || `Order status updated to ${nextLabel}.`,
      },
    ];

    transaction.update(orderRef, {
      orderStatus: nextStatus,
      statusHistory: nextHistory,
      updatedAt: nowTs,
    });

    return {
      orderId,
      orderStatus: nextStatus,
      statusLabel: nextLabel,
      statusHistory: nextHistory,
    };
  });
}

/**
 * Updates `paymentStatus` transactionally, logs `verifiedBy`/`verifiedAt`,
 * and appends an entry to `statusHistory` so `/my-orders` updates in real time.
 */
export async function updatePaymentStatusAdmin(
  orderId,
  paymentInput,
  { adminUid = 'admin', note = '' } = {},
) {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  const nextPaymentStatus = normalizePaymentStatus(paymentInput);

  return runTransaction(db, async (transaction) => {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnap = await transaction.get(orderRef);

    if (!orderSnap.exists()) {
      throw new Error(`Order ${orderId} not found.`);
    }

    const orderData = orderSnap.data();
    const currentPayment = normalizePaymentStatus(orderData.paymentStatus);
    if (currentPayment === nextPaymentStatus) {
      return {
        orderId,
        paymentStatus: nextPaymentStatus,
      };
    }

    const nowTs = Timestamp.fromDate(new Date());
    const defaultNote =
      nextPaymentStatus === 'paid'
        ? 'Manual UPI payment verified and marked paid.'
        : nextPaymentStatus === 'failed'
          ? 'Payment marked failed.'
          : nextPaymentStatus === 'refunded'
            ? 'Payment marked refunded.'
            : 'Payment status reset to pending.';

    const existingHistory = Array.isArray(orderData.statusHistory)
      ? orderData.statusHistory
      : [
          {
            type: 'order',
            previousStatus: null,
            newStatus: normalizeCanonicalOrderStatus(orderData.orderStatus),
            updatedBy: orderData.userId || orderData.customerUid || 'system',
            timestamp: orderData.createdAt || nowTs,
            note: 'Order placed via WhatsApp checkout.',
          },
        ];

    const nextHistory = [
      ...existingHistory.slice(-49),
      {
        type: 'payment',
        previousStatus: currentPayment,
        newStatus: nextPaymentStatus,
        updatedBy: adminUid || 'admin',
        timestamp: nowTs,
        note: String(note || '').trim().slice(0, 300) || defaultNote,
      },
    ];

    transaction.update(orderRef, {
      paymentStatus: nextPaymentStatus,
      verifiedBy: adminUid || 'admin',
      verifiedAt: nowTs,
      statusHistory: nextHistory,
      updatedAt: nowTs,
    });

    return {
      orderId,
      paymentStatus: nextPaymentStatus,
      verifiedBy: adminUid || 'admin',
      statusHistory: nextHistory,
    };
  });
}

export async function syncMissingOrderCustomerIdsAdmin({ orders = null, users = null } = {}) {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }

  let resolvedOrders = orders;
  let resolvedUsers = users;

  if (!Array.isArray(resolvedUsers) || !Array.isArray(resolvedOrders)) {
    const [ordersSnap, usersSnap] = await Promise.all([
      Array.isArray(resolvedOrders) ? null : getDocs(collection(db, COLLECTIONS.ORDERS)),
      Array.isArray(resolvedUsers) ? null : getDocs(collection(db, COLLECTIONS.USERS)),
    ]);

    if (ordersSnap) {
      resolvedOrders = ordersSnap.docs.map((d) => normalizeOrderRecord(d.id, d.data()));
    }
    if (usersSnap) {
      resolvedUsers = usersSnap.docs.map((d) => {
        const data = d.data();
        return {
          uid: data.uid || d.id,
          role: data.role || ROLES.CUSTOMER,
          email: data.email || '',
          customerId: data.customerId || '',
        };
      });
    }
  }

  const userByUid = new Map();
  const userByEmail = new Map();

  for (const user of resolvedUsers || []) {
    if (user?.uid) {
      userByUid.set(user.uid, user);
    }
    const cleanEmail = String(user?.email || '').trim().toLowerCase();
    if (cleanEmail && !userByEmail.has(cleanEmail)) {
      userByEmail.set(cleanEmail, user);
    }
  }

  const nowTs = Timestamp.fromDate(new Date());
  const updates = [];

  for (const order of resolvedOrders || []) {
    const docId = order.id || order.orderId;
    if (!docId) continue;

    const existingId = String(order.customerId || '').trim();
    const rawEmail = String(order.customerEmail || order.customerDetails?.email || '')
      .trim()
      .toLowerCase();
    const lookupUid =
      order.userId ||
      order.customerUid ||
      (existingId && !isFriendlyCustomerId(existingId) ? existingId : '');

    const matchedUser =
      (lookupUid ? userByUid.get(lookupUid) : null) ||
      (rawEmail ? userByEmail.get(rawEmail) : null);

    const friendlyFromUser = String(matchedUser?.customerId || '').trim();
    if (!isFriendlyCustomerId(friendlyFromUser)) {
      continue;
    }

    const nestedCustomerId = String(order.customerDetails?.customerId || '').trim();
    if (existingId === friendlyFromUser && nestedCustomerId === friendlyFromUser) {
      continue;
    }

    updates.push({
      docId,
      customerId: friendlyFromUser,
      customerUid: lookupUid || matchedUser.uid || '',
    });
  }

  const syncedOrders = [];
  for (let i = 0; i < updates.length; i += 400) {
    const chunk = updates.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((entry) => {
      const orderRef = doc(db, COLLECTIONS.ORDERS, entry.docId);
      const payload = {
        customerId: entry.customerId,
        'customerDetails.customerId': entry.customerId,
        updatedAt: nowTs,
      };
      if (entry.customerUid) {
        payload.customerUid = entry.customerUid;
      }
      batch.update(orderRef, payload);
      syncedOrders.push({ orderId: entry.docId, customerId: entry.customerId });
    });
    await batch.commit();
  }

  return {
    updatedCount: syncedOrders.length,
    syncedOrders,
  };
}

export async function initializeSequentialCounters() {
  try {
    const now = Timestamp.fromDate(new Date());
    const counters = ['orders', 'customers'];
    const results = [];

    for (const counterId of counters) {
      const counterRef = doc(db, 'counters', counterId);
      const counterSnap = await getDoc(counterRef);

      if (!counterSnap.exists()) {
        await setDoc(counterRef, {
          count: 0,
          createdAt: now,
          updatedAt: now,
        });
        results.push({ counterId, action: 'created', count: 0 });
      } else {
        results.push({
          counterId,
          action: 'exists',
          count: counterSnap.data().count,
        });
      }
    }

    return {
      success: true,
      counters: results,
    };
  } catch (error) {
    console.error('Failed to initialize counters:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

export default {
  createOrder,
  createWhatsAppOrder,
  getUserOrders,
  getOrder,
  subscribeToUserOrders,
  subscribeToCustomerOrders,
  subscribeToOrder,
  subscribeToAllOrdersAdmin,
  updateOrderStatusAdmin,
  updatePaymentStatusAdmin,
  syncMissingOrderCustomerIdsAdmin,
  normalizeOrderRecord,
  normalizeOrderForAdmin,
  normalizeCanonicalOrderStatus,
  normalizeOrderStatusLabel,
  normalizePaymentStatus,
  getAllowedNextOrderStatuses,
  getAllowedNextPaymentStatuses,
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  initializeSequentialCounters,
  toFirestoreOrderStatus,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  ADMIN_ORDER_STATUSES,
  ADMIN_PAYMENT_STATUSES,
};
