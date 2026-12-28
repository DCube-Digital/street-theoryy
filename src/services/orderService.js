/**
 * Order Service - Clean Rebuild
 * Simple, reliable order creation with WhatsApp integration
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
  serverTimestamp,
  setDoc,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  DELIVERY_CONFIG,
  STORE_INFO,
  WHATSAPP_ADMIN_PHONE,
  calculateDeliveryCharge,
} from '../config/store';
import { formatCurrency } from '../utils/formatters';

// Order statuses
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

const LABEL_TO_RAW_STATUS = {
  Placed: 'placed',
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

/**
 * Normalize order status to canonical form
 */
export function normalizeCanonicalOrderStatus(rawStatus) {
  const key = String(rawStatus || 'placed').trim().toLowerCase();
  return ORDER_STATUSES.includes(key) ? key : 'placed';
}

/**
 * Normalize order status to display label
 */
export function normalizeOrderStatusLabel(rawStatus) {
  const canonical = normalizeCanonicalOrderStatus(rawStatus);
  const labels = {
    placed: 'Placed',
    confirmed: 'Confirmed',
    processing: 'Processing',
    shipped: 'Shipped',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  return labels[canonical] || 'Placed';
}

/**
 * Convert admin label to Firestore status
 */
export function toFirestoreOrderStatus(input) {
  if (typeof input !== 'string') return 'placed';
  const trimmed = input.trim();
  return LABEL_TO_RAW_STATUS[trimmed] || input.toLowerCase();
}

/**
 * Get allowed next order statuses for transitions
 */
export function getAllowedNextOrderStatuses(currentRawStatus) {
  const canonical = normalizeCanonicalOrderStatus(currentRawStatus);
  return ALLOWED_ORDER_STATUS_TRANSITIONS[canonical] || [];
}

/**
 * Get allowed next payment statuses for transitions
 */
export function getAllowedNextPaymentStatuses(currentRawPayment) {
  const key = String(currentRawPayment || 'pending').trim().toLowerCase();
  const canonical = PAYMENT_STATUSES.includes(key) ? key : 'pending';
  return ALLOWED_PAYMENT_STATUS_TRANSITIONS[canonical] || [];
}

/**
 * Generate order ID from counter
 */
function formatOrderId(counter) {
  const paddedNum = String(counter).padStart(6, '0');
  return `ST-ORD-${paddedNum}`;
}

/**
 * Calculate order totals
 */
function calculateOrderTotals(cartItems) {
  const subtotal = cartItems.reduce((sum, item) => {
    const price = Number(item.price) || 0;
    const qty = Number(item.quantity) || 0;
    return sum + (price * qty);
  }, 0);

  const deliveryCharge = calculateDeliveryCharge(subtotal);
  const total = subtotal + deliveryCharge;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    deliveryCharge: Math.round(deliveryCharge * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}

/**
 * Validate order data
 */
function validateOrderData(cartItems, deliveryAddress, userProfile) {
  const errors = [];

  // Validate cart
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    errors.push('Cart is empty');
  }

  // Validate cart items
  cartItems.forEach((item, idx) => {
    if (!item.productId) errors.push(`Item ${idx + 1}: Missing product ID`);
    if (!item.name) errors.push(`Item ${idx + 1}: Missing product name`);
    if (!item.price || item.price <= 0) errors.push(`Item ${idx + 1}: Invalid price`);
    if (!item.quantity || item.quantity <= 0) errors.push(`Item ${idx + 1}: Invalid quantity`);
  });

  // Validate delivery address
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

  // Validate user
  if (!userProfile?.uid) {
    errors.push('User not authenticated');
  }

  return errors;
}

/**
 * Create order with transaction
 * Returns: { orderId, order }
 */
export async function createOrder(cartItems, deliveryAddress, userProfile) {
  try {
    // Validate input
    const validationErrors = validateOrderData(cartItems, deliveryAddress, userProfile);
    if (validationErrors.length > 0) {
      throw new Error(`Validation failed: ${validationErrors.join(', ')}`);
    }

    const userId = userProfile.uid;
    const now = new Date();
    
    // Calculate totals
    const { subtotal, deliveryCharge, total } = calculateOrderTotals(cartItems);

    // Run transaction
    const result = await runTransaction(db, async (transaction) => {
      // Get and increment counter
      const counterRef = doc(db, 'counters', 'orders');
      const counterSnap = await transaction.get(counterRef);
      
      let nextCounter = 1;
      if (counterSnap.exists()) {
        nextCounter = (counterSnap.data().count || 0) + 1;
      }

      // Generate order ID
      const orderId = formatOrderId(nextCounter);
      const orderRef = doc(db, 'orders', orderId);

      // Check if order already exists (idempotency)
      const existingOrder = await transaction.get(orderRef);
      if (existingOrder.exists()) {
        throw new Error(`Order ${orderId} already exists. Please refresh and try again.`);
      }

      // Prepare order items
      const items = cartItems.map(item => ({
        productId: item.productId,
        variantId: item.variantId || null,
        name: item.name,
        size: item.size || null,
        color: item.color || null,
        quantity: item.quantity,
        price: item.price || item.originalPrice, // Selling price (what customer pays)
        originalPrice: item.originalPrice || item.price, // Original price (before discount)
        sellingPrice: item.sellingPrice || item.price, // Actual selling price
        imageUrl: item.imageUrl || null,
      }));

      // Prepare order document
      const orderData = {
        // Order identification
        orderId,
        orderNumber: nextCounter,
        
        // Customer info
        customerId: userProfile.customerId || `TEMP-${userId.slice(0, 8)}`, // Use friendly ID or temp
        customerUid: userId, // Store Firebase UID for queries
        customerName: userProfile.name || deliveryAddress.fullName,
        customerEmail: userProfile.email || null,
        customerPhone: deliveryAddress.mobileNumber,
        
        // Order items
        items,
        itemCount: cartItems.length,
        totalQuantity: cartItems.reduce((sum, item) => sum + item.quantity, 0),
        
        // Pricing
        subtotal,
        deliveryCharge,
        totalAmount: total,
        currency: 'INR',
        
        // Delivery address
        deliveryAddress: {
          fullName: deliveryAddress.fullName.trim(),
          mobileNumber: deliveryAddress.mobileNumber.trim(),
          houseAddress: deliveryAddress.houseAddress.trim(),
          area: deliveryAddress.area?.trim() || '',
          city: deliveryAddress.city.trim(),
          state: deliveryAddress.state.trim(),
          pincode: deliveryAddress.pincode.trim(),
        },
        
        // Status
        orderStatus: 'placed',
        paymentStatus: 'pending',
        paymentMethod: 'cod',
        
        // Timestamps
        createdAt: Timestamp.fromDate(now),
        updatedAt: Timestamp.fromDate(now),
        
        // Metadata
        source: 'web',
        notes: '',
      };

      // Write operations
      
      // 1. Update counter
      transaction.set(counterRef, {
        count: nextCounter,
        lastOrderId: orderId,
        updatedAt: Timestamp.fromDate(now),
      }, { merge: true });

      // 2. Create order
      transaction.set(orderRef, orderData);

      return { orderId, orderData };
    });

    return {
      orderId: result.orderId,
      order: result.orderData,
    };

  } catch (error) {
    console.error('Order creation failed:', error);
    throw new Error(error.message || 'Failed to create order. Please try again.');
  }
}

/**
 * Generate WhatsApp message for order
 */
function generateOrderWhatsAppMessage(order) {
  const lines = [];
  
  lines.push('🛍️ *STREET THEORY - New Order*');
  lines.push('');
  lines.push(`📋 *Order ID:* ${order.orderId}`);
  lines.push(`📅 *Date:* ${new Date(order.createdAt.seconds * 1000).toLocaleString('en-IN')}`);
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
  
  order.items.forEach((item, idx) => {
    const originalPrice = Number(item.originalPrice) || Number(item.price) || 0;
    const sellingPrice = Number(item.sellingPrice) || Number(item.price) || originalPrice;
    const quantity = Number(item.quantity) || 1;
    
    const itemOriginalTotal = originalPrice * quantity;
    const itemSellingTotal = sellingPrice * quantity;
    const hasDiscount = originalPrice > sellingPrice;
    
    totalOriginalPrice += itemOriginalTotal;
    totalSellingPrice += itemSellingTotal;
    
    lines.push(`*${idx + 1}. ${item.name}*`);
    
    // Size and Color
    const details = [];
    if (item.size) details.push(`Size: ${item.size}`);
    if (item.color) details.push(`Color: ${item.color}`);
    if (details.length > 0) {
      lines.push(`   ${details.join(' | ')}`);
    }
    
    // Quantity
    lines.push(`   Quantity: ${quantity}`);
    
    // Pricing
    if (hasDiscount) {
      lines.push(`   Original Price: ₹${originalPrice.toFixed(2)}`);
      lines.push(`   Discount Price: ₹${sellingPrice.toFixed(2)}`);
    } else {
      lines.push(`   Price: ₹${sellingPrice.toFixed(2)} each`);
    }
    
    // Line subtotal
    lines.push(`   Subtotal: ₹${itemSellingTotal.toFixed(2)}`);
    
    if (idx < order.items.length - 1) {
      lines.push('');
    }
  });
  
  lines.push('');
  lines.push('═'.repeat(30));
  lines.push('💰 *Payment Summary*');
  lines.push('');
  
  // Calculate total discount
  const totalDiscount = totalOriginalPrice - totalSellingPrice;
  
  // Show original total if there's a discount
  if (totalDiscount > 0) {
    lines.push(`Original Items Total: ₹${totalOriginalPrice.toFixed(2)}`);
    lines.push(`Discount: -₹${totalDiscount.toFixed(2)}`);
    lines.push(`Items Subtotal: ₹${totalSellingPrice.toFixed(2)}`);
  } else {
    lines.push(`Items Subtotal: ₹${totalSellingPrice.toFixed(2)}`);
  }
  
  lines.push(`Delivery Charge: ${order.deliveryCharge === 0 ? 'FREE' : '₹' + order.deliveryCharge.toFixed(2)}`);
  lines.push('');
  lines.push(`*TOTAL AMOUNT: ₹${order.totalAmount.toFixed(2)}*`);
  lines.push(`Payment Method: ${order.paymentMethod.toUpperCase()}`);
  lines.push('');
  
  lines.push('═'.repeat(30));
  lines.push('📍 *Delivery Address*');
  lines.push('');
  const addr = order.deliveryAddress;
  lines.push(`${addr.fullName}`);
  lines.push(`${addr.mobileNumber}`);
  lines.push(`${addr.houseAddress}`);
  if (addr.area) lines.push(`${addr.area}`);
  lines.push(`${addr.city}, ${addr.state}`);
  lines.push(`PIN: ${addr.pincode}`);
  lines.push('');
  lines.push('Thank you for shopping with Street Theory! 🙏');
  
  return lines.join('%0A');
}

/**
 * Build WhatsApp message (legacy format for compatibility)
 */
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
    const unit = Number(item.unitPrice || item.price) || 0;
    const linePrice = Number(item.subtotal || item.itemSubtotal || (unit * qty)) || 0;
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

/**
 * Build WhatsApp URL for order
 */
export function buildWhatsAppOrderUrl(orderData) {
  const message = buildWhatsAppOrderMessage(orderData);
  const phoneNumber = WHATSAPP_ADMIN_PHONE.replace(/\D/g, '');
  return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
}

/**
 * Create order and redirect to WhatsApp
 */
export async function createWhatsAppOrder(cartItems, deliveryAddress, userProfile) {
  try {
    // Create order
    const { orderId, order } = await createOrder(cartItems, deliveryAddress, userProfile);
    
    // Generate WhatsApp URL
    const message = generateOrderWhatsAppMessage(order);
    const phoneNumber = WHATSAPP_ADMIN_PHONE.replace(/\D/g, ''); // Remove non-digits
    const whatsappUrl = `https://wa.me/${phoneNumber}?text=${message}`;
    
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

/**
 * Fetch user orders
 */
export async function getUserOrders(userId) {
  try {
    const ordersRef = collection(db, 'orders');
    
    // Try new field first (customerUid), fallback to old field (customerId with UID)
    let q = query(
      ordersRef,
      where('customerUid', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    
    let snapshot = await getDocs(q);
    
    // If no results with customerUid, try old customerId field
    if (snapshot.empty) {
      q = query(
        ordersRef,
        where('customerId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      snapshot = await getDocs(q);
    }
    
    const orders = [];
    
    snapshot.forEach(doc => {
      orders.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    
    return orders;
  } catch (error) {
    console.error('Failed to fetch orders:', error);
    throw error;
  }
}

/**
 * Fetch single order
 */
export async function getOrder(orderId) {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const orderSnap = await getDoc(orderRef);
    
    if (!orderSnap.exists()) {
      throw new Error('Order not found');
    }
    
    return {
      id: orderSnap.id,
      ...orderSnap.data(),
    };
  } catch (error) {
    console.error('Failed to fetch order:', error);
    throw error;
  }
}

/**
 * Subscribe to user orders (real-time)
 */
export function subscribeToUserOrders(userId, callback) {
  const ordersRef = collection(db, 'orders');
  
  // Try new field first (customerUid)
  let q = query(
    ordersRef,
    where('customerUid', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  
  let unsubscribe = onSnapshot(q, (snapshot) => {
    const orders = [];
    snapshot.forEach(doc => {
      orders.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    
    // If no results, try old field (customerId with UID)
    if (orders.length === 0) {
      unsubscribe();
      q = query(
        ordersRef,
        where('customerId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      unsubscribe = onSnapshot(q, (snapshot2) => {
        const orders2 = [];
        snapshot2.forEach(doc => {
          orders2.push({
            id: doc.id,
            ...doc.data(),
          });
        });
        callback(orders2);
      }, (error) => {
        console.error('Orders subscription error:', error);
        callback([]);
      });
    } else {
      callback(orders);
    }
  }, (error) => {
    console.error('Orders subscription error:', error);
    // Fallback to old field
    q = query(
      ordersRef,
      where('customerId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    unsubscribe = onSnapshot(q, (snapshot) => {
      const orders = [];
      snapshot.forEach(doc => {
        orders.push({
          id: doc.id,
          ...doc.data(),
        });
      });
      callback(orders);
    });
  });
  
  return unsubscribe;
}

// Alias for compatibility
export const subscribeToCustomerOrders = subscribeToUserOrders;

/**
 * Subscribe to single order (real-time)
 */
export function subscribeToOrder(orderId, callback) {
  const orderRef = doc(db, 'orders', orderId);
  
  return onSnapshot(orderRef, (doc) => {
    if (doc.exists()) {
      callback({
        id: doc.id,
        ...doc.data(),
      });
    } else {
      callback(null);
    }
  }, (error) => {
    console.error('Order subscription error:', error);
    callback(null);
  });
}

/**
 * Subscribe to all orders (admin)
 */
export function subscribeToAllOrdersAdmin(callback) {
  const ordersRef = collection(db, 'orders');
  const q = query(
    ordersRef,
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  
  return onSnapshot(q, (snapshot) => {
    const orders = [];
    snapshot.forEach(doc => {
      orders.push({
        id: doc.id,
        ...doc.data(),
      });
    });
    callback(orders);
  }, (error) => {
    console.error('Orders subscription error:', error);
    callback([]);
  });
}

/**
 * Update order status (admin only)
 */
export async function updateOrderStatusAdmin(orderId, newStatus) {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const now = Timestamp.fromDate(new Date());
    
    await runTransaction(db, async (transaction) => {
      const orderSnap = await transaction.get(orderRef);
      
      if (!orderSnap.exists()) {
        throw new Error('Order not found');
      }
      
      transaction.update(orderRef, {
        orderStatus: newStatus,
        updatedAt: now,
      });
    });
    
    return true;
  } catch (error) {
    console.error('Failed to update order status:', error);
    throw error;
  }
}

/**
 * Update payment status (admin only)
 */
export async function updatePaymentStatusAdmin(orderId, newStatus) {
  try {
    const orderRef = doc(db, 'orders', orderId);
    const now = Timestamp.fromDate(new Date());
    
    await runTransaction(db, async (transaction) => {
      const orderSnap = await transaction.get(orderRef);
      
      if (!orderSnap.exists()) {
        throw new Error('Order not found');
      }
      
      transaction.update(orderRef, {
        paymentStatus: newStatus,
        updatedAt: now,
      });
    });
    
    return true;
  } catch (error) {
    console.error('Failed to update payment status:', error);
    throw error;
  }
}

/**
 * Normalize order for admin view
 */
export function normalizeOrderForAdmin(orderId, orderData) {
  return {
    id: orderId,
    orderId: orderData.orderId || orderId,
    orderNumber: orderData.orderNumber || 0,
    customerId: orderData.customerId || '',
    customerName: orderData.customerName || '',
    customerEmail: orderData.customerEmail || '',
    customerPhone: orderData.customerPhone || '',
    items: orderData.items || [],
    itemCount: orderData.itemCount || 0,
    totalQuantity: orderData.totalQuantity || 0,
    subtotal: orderData.subtotal || 0,
    deliveryCharge: orderData.deliveryCharge || 0,
    totalAmount: orderData.totalAmount || 0,
    currency: orderData.currency || 'INR',
    deliveryAddress: orderData.deliveryAddress || {},
    orderStatus: orderData.orderStatus || 'placed',
    paymentStatus: orderData.paymentStatus || 'pending',
    paymentMethod: orderData.paymentMethod || 'cod',
    createdAt: orderData.createdAt,
    updatedAt: orderData.updatedAt,
    source: orderData.source || 'web',
    notes: orderData.notes || '',
  };
}

/**
 * Initialize sequential counters (admin setup)
 */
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
          count: counterSnap.data().count 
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
  normalizeOrderForAdmin,
  normalizeCanonicalOrderStatus,
  normalizeOrderStatusLabel,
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
