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
        price: item.price,
        imageUrl: item.imageUrl || null,
      }));

      // Prepare order document
      const orderData = {
        // Order identification
        orderId,
        orderNumber: nextCounter,
        
        // Customer info
        customerId: userId,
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
  
  lines.push('🛍️ *New Order*');
  lines.push('');
  lines.push(`*Order ID:* ${order.orderId}`);
  lines.push(`*Date:* ${new Date(order.createdAt.seconds * 1000).toLocaleString('en-IN')}`);
  lines.push('');
  
  lines.push('👤 *Customer Details*');
  lines.push(`Name: ${order.customerName}`);
  lines.push(`Phone: ${order.customerPhone}`);
  if (order.customerEmail) {
    lines.push(`Email: ${order.customerEmail}`);
  }
  lines.push('');
  
  lines.push('📦 *Items*');
  order.items.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.name}`);
    if (item.size) lines.push(`   Size: ${item.size}`);
    if (item.color) lines.push(`   Color: ${item.color}`);
    lines.push(`   Qty: ${item.quantity} × ${formatCurrency(item.price)} = ${formatCurrency(item.quantity * item.price)}`);
  });
  lines.push('');
  
  lines.push('💰 *Payment Summary*');
  lines.push(`Subtotal: ${formatCurrency(order.subtotal)}`);
  lines.push(`Delivery: ${formatCurrency(order.deliveryCharge)}`);
  lines.push(`*Total: ${formatCurrency(order.totalAmount)}*`);
  lines.push(`Payment: ${order.paymentMethod.toUpperCase()}`);
  lines.push('');
  
  lines.push('📍 *Delivery Address*');
  const addr = order.deliveryAddress;
  lines.push(`${addr.fullName}`);
  lines.push(`${addr.mobileNumber}`);
  lines.push(`${addr.houseAddress}`);
  if (addr.area) lines.push(`${addr.area}`);
  lines.push(`${addr.city}, ${addr.state} - ${addr.pincode}`);
  
  return lines.join('%0A');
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
    const q = query(
      ordersRef,
      where('customerId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    
    const snapshot = await getDocs(q);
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
  const q = query(
    ordersRef,
    where('customerId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(50)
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

export default {
  createOrder,
  createWhatsAppOrder,
  getUserOrders,
  getOrder,
  subscribeToUserOrders,
  subscribeToOrder,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
};
