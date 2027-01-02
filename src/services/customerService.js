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

function normalizeUserAdminRecord(docSnap) {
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
}

function mapCustomersSnapshot(snapshot) {
  const customers = snapshot.docs
    .map(normalizeUserAdminRecord)
    .filter((user) => user.role !== ROLES.ADMIN);

  customers.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return customers;
}

export function subscribeToAllUsersAdmin(onData, onError, deps = DEFAULT_CUSTOMER_DEPS) {
  if (!deps.db) {
    onError?.(new Error('Firestore is not configured.'));
    return () => {};
  }

  return deps.onSnapshot(
    deps.collection(deps.db, COLLECTIONS.USERS),
    (snapshot) => {
      const users = snapshot.docs.map(normalizeUserAdminRecord);
      users.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData?.(users);
    },
    (err) => {
      onError?.(err);
    },
  );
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

  const queries = [
    deps.query(deps.collection(deps.db, COLLECTIONS.ORDERS), deps.where('userId', '==', userId)),
    deps.query(
      deps.collection(deps.db, COLLECTIONS.ORDERS),
      deps.where('customerUid', '==', userId),
    ),
  ];

  const settled = await Promise.allSettled(queries.map((q) => deps.getDocs(q)));
  const merged = new Map();
  let hadSuccess = false;
  let firstError = null;

  settled.forEach((result) => {
    if (result.status === 'fulfilled') {
      hadSuccess = true;
      result.value.docs.forEach((docSnap) => {
        if (!merged.has(docSnap.id)) {
          merged.set(docSnap.id, normalizeOrderForAdmin(docSnap.id, docSnap.data()));
        }
      });
    } else if (!firstError) {
      firstError = result.reason;
    }
  });

  if (!hadSuccess && firstError) {
    throw firstError;
  }

  const orders = Array.from(merged.values());
  orders.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return orders;
}
