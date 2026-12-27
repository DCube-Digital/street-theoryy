import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { STORE_INFO } from '../config/store';
import { COLLECTIONS } from '../utils/roles';

const DEFAULT_CART_DEPS = {
  db,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
};

export function buildCartItemKey(productId, size = '', color = '', variantId = '', colorId = '') {
  if (variantId) {
    return `${productId}__${variantId}`;
  }
  return `${productId}__${String(colorId || color || '').trim()}__${String(size || '').trim()}`;
}

function normalizeSafeHttpUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, 2048);
  return /^https?:\/\/.+/i.test(trimmed)
    ? trimmed.replace(/^https?:\/\//i, (m) => m.toLowerCase())
    : '';
}

export function sanitizeCartItems(items) {
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => item && typeof item.productId === 'string' && item.productId.trim())
    .slice(0, STORE_INFO.MAX_CART_ITEMS)
    .map((item) => {
      // Parse original price (base price before discounts)
      const origNum = Number(item.originalPrice ?? item.price);
      const safeOriginalPrice =
        Number.isFinite(origNum) && origNum >= 0 && origNum <= 1000000 ? origNum : 0;

      // Parse selling price (actual price customer pays)
      const rawSelling = item.sellingPrice;
      const sellNum = rawSelling != null ? Number(rawSelling) : safeOriginalPrice;
      const safeSellingPrice =
        Number.isFinite(sellNum) && sellNum > 0 && sellNum <= safeOriginalPrice
          ? sellNum
          : safeOriginalPrice;

      // Discount price is only valid if it's less than original
      const discountNum = item.discountPrice != null ? Number(item.discountPrice) : null;
      const safeDiscount =
        discountNum != null && 
        Number.isFinite(discountNum) && 
        discountNum > 0 && 
        discountNum < safeOriginalPrice
          ? discountNum
          : null;

      // Parse quantity
      const rawQty = Math.floor(Number(item.quantity) || 1);
      const safeQty = Math.min(STORE_INFO.MAX_ITEM_QUANTITY, Math.max(1, rawQty));

      return {
        productId: item.productId.trim().slice(0, 64),
        colorId: String(item.colorId || '').trim().slice(0, 64),
        variantId: String(item.variantId || '').trim().slice(0, 64),
        sku: String(item.sku || '').trim().slice(0, 64),
        name: String(item.name || 'Garment').trim().slice(0, 150),
        slug: String(item.slug || '').trim().slice(0, 80),
        category: String(item.category || '').trim().slice(0, 80),
        price: safeOriginalPrice,
        originalPrice: safeOriginalPrice,
        sellingPrice: safeSellingPrice,
        discountPrice: safeDiscount,
        size: String(item.size || '').trim().slice(0, 20),
        color: String(item.color || '').trim().slice(0, 40),
        colorCode: String(item.colorCode || '').trim().slice(0, 16),
        quantity: safeQty,
        imageUrl: normalizeSafeHttpUrl(item.imageUrl),
      };
    });
}

export function getCartItemUnitPrice(item) {
  const selling = Number(item?.sellingPrice);
  if (Number.isFinite(selling) && selling > 0) {
    return selling;
  }
  const basePrice = Number(item?.originalPrice ?? item?.price) || 0;
  const discountPrice = item?.discountPrice == null ? null : Number(item.discountPrice);
  if (discountPrice !== null && discountPrice > 0 && discountPrice < basePrice) {
    return discountPrice;
  }
  return basePrice;
}

export function computeCartTotals(items) {
  let totalQuantity = 0;
  let subtotal = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitPrice = getCartItemUnitPrice(item);
    totalQuantity += qty;
    subtotal += unitPrice * qty;
  }

  return { totalQuantity, subtotal };
}

export async function fetchUserCart(uid, deps = DEFAULT_CART_DEPS) {
  if (!deps.db || !uid) return [];

  const cartSnap = await deps.getDoc(deps.doc(deps.db, COLLECTIONS.CARTS, uid));
  if (!cartSnap.exists()) return [];

  const data = cartSnap.data();
  return sanitizeCartItems(data?.items || []);
}

export function subscribeToUserCart(uid, onData, onError, deps = DEFAULT_CART_DEPS) {
  if (!deps.db || !uid) {
    onData?.([]);
    return () => {};
  }

  return deps.onSnapshot(
    deps.doc(deps.db, COLLECTIONS.CARTS, uid),
    (cartSnap) => {
      if (!cartSnap.exists()) {
        onData?.([]);
        return;
      }
      const data = cartSnap.data();
      onData?.(sanitizeCartItems(data?.items || []));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function saveUserCart(uid, items) {
  if (!db) {
    throw new Error('Firestore is not configured.');
  }
  if (!uid) {
    throw new Error('Authenticated user ID is required to update cart.');
  }

  const sanitizedItems = sanitizeCartItems(items);
  await setDoc(doc(db, COLLECTIONS.CARTS, uid), {
    userId: uid,
    items: sanitizedItems,
    updatedAt: serverTimestamp(),
  });

  return sanitizedItems;
}
