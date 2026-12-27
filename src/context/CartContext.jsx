import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STORE_INFO } from '../config/store';
import {
  buildCartItemKey,
  computeCartTotals,
  saveUserCart,
  subscribeToUserCart,
} from '../services/cartService';
import { saveUserWishlist, subscribeToUserWishlist } from '../services/wishlistService';
import { getReadableFirebaseError } from '../utils/firebaseErrors';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);

const INITIAL_STORE_STATE = {
  uid: null,
  items: [],
  wishlistIds: [],
  error: '',
  cartSettled: false,
  wishlistSettled: false,
};

export function CartProvider({ children }) {
  const { firebaseUser, isAuthenticated } = useAuth();
  const uid = firebaseUser?.uid || null;

  const [storeState, setStoreState] = useState(INITIAL_STORE_STATE);
  const [syncing, setSyncing] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!isAuthenticated || !uid) {
      return undefined;
    }

    let active = true;

    const unsubCart = subscribeToUserCart(
      uid,
      (nextItems) => {
        if (!active) return;
        setActionError('');
        setStoreState((prev) => ({
          uid,
          items: nextItems,
          wishlistIds: prev.uid === uid ? prev.wishlistIds : [],
          error: '',
          cartSettled: true,
          wishlistSettled: prev.uid === uid ? prev.wishlistSettled : false,
        }));
      },
      (err) => {
        if (!active) return;
        setStoreState((prev) => ({
          uid,
          items: prev.uid === uid ? prev.items : [],
          wishlistIds: prev.uid === uid ? prev.wishlistIds : [],
          error: getReadableFirebaseError(err, 'Unable to load your cart right now.'),
          cartSettled: true,
          wishlistSettled: prev.uid === uid ? prev.wishlistSettled : false,
        }));
      },
    );

    const unsubWishlist = subscribeToUserWishlist(
      uid,
      (nextWishlist) => {
        if (!active) return;
        setStoreState((prev) => ({
          uid,
          items: prev.uid === uid ? prev.items : [],
          wishlistIds: nextWishlist,
          error: prev.uid === uid ? prev.error : '',
          cartSettled: prev.uid === uid ? prev.cartSettled : false,
          wishlistSettled: true,
        }));
      },
      () => {
        if (!active) return;
        setStoreState((prev) => ({
          uid,
          items: prev.uid === uid ? prev.items : [],
          wishlistIds: prev.uid === uid ? prev.wishlistIds : [],
          error: prev.uid === uid ? prev.error : '',
          cartSettled: prev.uid === uid ? prev.cartSettled : false,
          wishlistSettled: true,
        }));
      },
    );

    return () => {
      active = false;
      unsubCart();
      unsubWishlist();
    };
  }, [isAuthenticated, uid]);

  const isSessionReady = Boolean(isAuthenticated && uid);
  const matchesUid = isSessionReady && storeState.uid === uid;
  const items = useMemo(() => (matchesUid ? storeState.items : []), [matchesUid, storeState.items]);
  const wishlistIds = useMemo(
    () => (matchesUid ? storeState.wishlistIds : []),
    [matchesUid, storeState.wishlistIds],
  );
  const loading = Boolean(
    isSessionReady && (!matchesUid || !storeState.cartSettled || !storeState.wishlistSettled),
  );
  const cartError = isSessionReady ? actionError || (matchesUid ? storeState.error : '') : '';

  const persistCart = useCallback(
    async (nextItems) => {
      if (!uid) {
        throw new Error('Please sign in to manage your shopping cart.');
      }
      setSyncing(true);
      setActionError('');
      try {
        const saved = await saveUserCart(uid, nextItems);
        setStoreState((prev) => ({
          uid,
          items: saved,
          wishlistIds: prev.uid === uid ? prev.wishlistIds : [],
          error: '',
          cartSettled: true,
          wishlistSettled: prev.uid === uid ? prev.wishlistSettled : true,
        }));
        return saved;
      } catch (err) {
        const message = getReadableFirebaseError(err, 'Could not update your cart.');
        setActionError(message);
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [uid],
  );

  const addToCart = useCallback(
    async (product, { color = null, variant = null, size = '', quantity = 1 } = {}) => {
      const colorObj = typeof color === 'object' && color !== null ? color : null;
      const colorName = colorObj ? colorObj.colorName : String(color || '');
      const colorId = colorObj ? colorObj.colorId : variant?.colorId || '';
      const colorCode = colorObj ? colorObj.colorCode : '';
      const variantId = variant?.variantId || '';
      const resolvedSize = variant?.size || size || '';
      const sku = variant?.sku || '';

      const origPrice = Number(variant?.originalPrice ?? product.originalPrice ?? product.price) || 0;
      const sellPrice = Number(variant?.sellingPrice ?? product.effectivePrice ?? origPrice) || origPrice;
      const discountPrice = sellPrice > 0 && sellPrice < origPrice ? sellPrice : null;

      const availableStock = Number(variant?.stockQuantity ?? product.stock ?? 0);
      const maxStock =
        availableStock > 0
          ? Math.min(STORE_INFO.MAX_ITEM_QUANTITY, availableStock)
          : STORE_INFO.MAX_ITEM_QUANTITY;

      const targetKey = buildCartItemKey(
        product.productId,
        resolvedSize,
        colorName,
        variantId,
        colorId,
      );
      const requestedQty = Math.max(1, Math.floor(Number(quantity) || 1));

      const existingIndex = items.findIndex(
        (entry) =>
          buildCartItemKey(
            entry.productId,
            entry.size,
            entry.color,
            entry.variantId,
            entry.colorId,
          ) === targetKey,
      );

      let nextItems;
      if (existingIndex >= 0) {
        nextItems = items.map((entry, idx) => {
          if (idx !== existingIndex) return entry;
          return {
            ...entry,
            price: origPrice,
            originalPrice: origPrice,
            sellingPrice: sellPrice,
            discountPrice,
            sku: sku || entry.sku || '',
            imageUrl: colorObj?.primaryImage || product.primaryImage || entry.imageUrl || '',
            quantity: Math.min(maxStock, entry.quantity + requestedQty),
          };
        });
      } else {
        if (items.length >= STORE_INFO.MAX_CART_ITEMS) {
          throw new Error(`Your cart is limited to ${STORE_INFO.MAX_CART_ITEMS} line items.`);
        }
        nextItems = [
          ...items,
          {
            productId: product.productId,
            colorId,
            variantId,
            sku,
            name: product.productName || product.name,
            slug: product.categorySlug || '',
            category: product.categoryLabel || product.category || '',
            price: origPrice,
            originalPrice: origPrice,
            sellingPrice: sellPrice,
            discountPrice,
            size: resolvedSize,
            color: colorName,
            colorCode,
            quantity: Math.min(maxStock, requestedQty),
            imageUrl: colorObj?.primaryImage || product.primaryImage || '',
          },
        ];
      }

      return persistCart(nextItems);
    },
    [items, persistCart],
  );

  const updateItemQuantity = useCallback(
    async (itemKey, nextQuantity) => {
      const qty = Math.floor(Number(nextQuantity) || 0);
      if (qty <= 0) {
        const filtered = items.filter(
          (entry) =>
            buildCartItemKey(
              entry.productId,
              entry.size,
              entry.color,
              entry.variantId,
              entry.colorId,
            ) !== itemKey,
        );
        return persistCart(filtered);
      }

      const capped = Math.min(STORE_INFO.MAX_ITEM_QUANTITY, qty);
      const updated = items.map((entry) =>
        buildCartItemKey(
          entry.productId,
          entry.size,
          entry.color,
          entry.variantId,
          entry.colorId,
        ) === itemKey
          ? { ...entry, quantity: capped }
          : entry,
      );
      return persistCart(updated);
    },
    [items, persistCart],
  );

  const removeFromCart = useCallback(
    async (itemKey) => {
      const filtered = items.filter(
        (entry) =>
          buildCartItemKey(
            entry.productId,
            entry.size,
            entry.color,
            entry.variantId,
            entry.colorId,
          ) !== itemKey,
      );
      return persistCart(filtered);
    },
    [items, persistCart],
  );

  const clearCart = useCallback(async () => {
    return persistCart([]);
  }, [persistCart]);

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!uid) {
        throw new Error('Please sign in to save items to your wishlist.');
      }
      const exists = wishlistIds.includes(productId);
      const nextIds = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [productId, ...wishlistIds];

      const saved = await saveUserWishlist(uid, nextIds);
      setStoreState((prev) => ({
        uid,
        items: prev.uid === uid ? prev.items : [],
        wishlistIds: saved,
        error: prev.uid === uid ? prev.error : '',
        cartSettled: prev.uid === uid ? prev.cartSettled : true,
        wishlistSettled: true,
      }));
      return !exists;
    },
    [uid, wishlistIds],
  );

  const isWishlisted = useCallback(
    (productId) => wishlistIds.includes(productId),
    [wishlistIds],
  );

  const { totalQuantity, subtotal } = useMemo(() => computeCartTotals(items), [items]);

  const value = useMemo(
    () => ({
      items,
      wishlistIds,
      loading,
      syncing,
      cartError,
      totalQuantity,
      subtotal,
      addToCart,
      updateItemQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted,
    }),
    [
      items,
      wishlistIds,
      loading,
      syncing,
      cartError,
      totalQuantity,
      subtotal,
      addToCart,
      updateItemQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      isWishlisted,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside a CartProvider.');
  }
  return ctx;
}
