import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../utils/roles';

const DEFAULT_WISHLIST_DEPS = {
  db,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
};

function sanitizeProductIds(productIds) {
  if (!Array.isArray(productIds)) return [];

  const unique = [];
  const seen = new Set();

  for (const rawId of productIds) {
    if (typeof rawId !== 'string') continue;
    const trimmed = rawId.trim().slice(0, 64);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    unique.push(trimmed);
    if (unique.length >= 100) break;
  }

  return unique;
}

export async function fetchUserWishlist(uid, deps = DEFAULT_WISHLIST_DEPS) {
  if (!deps.db || !uid) return [];

  const snap = await deps.getDoc(deps.doc(deps.db, COLLECTIONS.WISHLISTS, uid));
  if (!snap.exists()) return [];

  return sanitizeProductIds(snap.data()?.productIds || []);
}

export function subscribeToUserWishlist(uid, onData, onError, deps = DEFAULT_WISHLIST_DEPS) {
  if (!deps.db || !uid) {
    onData?.([]);
    return () => {};
  }

  return deps.onSnapshot(
    deps.doc(deps.db, COLLECTIONS.WISHLISTS, uid),
    (snap) => {
      if (!snap.exists()) {
        onData?.([]);
        return;
      }
      onData?.(sanitizeProductIds(snap.data()?.productIds || []));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function saveUserWishlist(uid, productIds, deps = DEFAULT_WISHLIST_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }
  if (!uid) {
    throw new Error('Authenticated user ID is required.');
  }

  const sanitized = sanitizeProductIds(productIds);
  await deps.setDoc(deps.doc(deps.db, COLLECTIONS.WISHLISTS, uid), {
    userId: uid,
    productIds: sanitized,
    updatedAt: deps.serverTimestamp(),
  });

  return sanitized;
}
