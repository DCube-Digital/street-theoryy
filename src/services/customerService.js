import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getTimestampMillis } from '../utils/formatters';
import { COLLECTIONS, ROLES } from '../utils/roles';
import { normalizeOrderForAdmin } from './orderService';

const DEFAULT_CUSTOMER_DEPS = {
  db,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
};

function mapCustomersSnapshot(snapshot) {
  const customers = snapshot.docs
    .map((docSnap) => {
      const data = docSnap.data();
      const mobile = String(data.mobileNumber ?? data.phone ?? '').trim();
      return {
        uid: data.uid || docSnap.id,
        name: data.name || 'Customer',
        email: data.email || '',
        phone: mobile,
        mobileNumber: mobile,
        role: data.role || ROLES.CUSTOMER,
        customerId: data.customerId || '',
        defaultAddress: data.defaultAddress || null,
        photoURL: data.photoURL || '',
        isActive: data.isActive !== false,
        createdAt: data.createdAt || null,
        updatedAt: data.updatedAt || null,
        createdAtMs: getTimestampMillis(data.createdAt),
      };
    })
    .filter((user) => user.role !== ROLES.ADMIN);

  customers.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return customers;
}

export async function fetchAllCustomersAdmin(deps = DEFAULT_CUSTOMER_DEPS) {
  if (!deps.db) {
    throw new Error('Firestore is not configured.');
  }

  const snapshot = await deps.getDocs(deps.collection(deps.db, COLLECTIONS.USERS));
  return mapCustomersSnapshot(snapshot);
}

export function subscribeToAllCustomersAdmin(onData, onError, deps = DEFAULT_CUSTOMER_DEPS) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => {};
  }

  return deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.USERS),
    (snapshot) => {
      onData?.(mapCustomersSnapshot(snapshot));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function fetchCustomerOrderHistoryAdmin(userId, deps = DEFAULT_CUSTOMER_DEPS) {
  if (!deps.db || !userId) return [];

  const q = deps.query(
    deps.collection(deps.db, COLLECTIONS.ORDERS),
    deps.where('userId', '==', userId),
  );
  const snapshot = await deps.getDocs(q);
  const orders = snapshot.docs.map((docSnap) => normalizeOrderForAdmin(docSnap.id, docSnap.data()));
  orders.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return orders;
}
