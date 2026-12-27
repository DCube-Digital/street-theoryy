import { doc, getDoc, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { STORE_INFO } from '../config/store';
import { formatSequentialCustomerId } from '../utils/customerId';
import { createAuthError } from '../utils/firebaseErrors';
import { COLLECTIONS, ROLES } from '../utils/roles';
import {
  normalizeIndianMobile,
  normalizeIndianPincode,
  validateDeliveryAddressForm,
} from '../utils/validation';

const DEFAULT_USER_DEPS = {
  db,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  runTransaction,
  serverTimestamp,
};

export function normalizeStoredAddress(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const fullName = typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
  const mobileNumber = String(raw.mobileNumber ?? raw.phone ?? '').trim();
  const houseAddress = String(raw.houseAddress ?? raw.address ?? raw.line1 ?? '').trim();
  const area = String(raw.area || '').trim();
  const city = String(raw.city || '').trim();
  const state = String(raw.state || '').trim();
  const pincode = String(raw.pincode ?? raw.postalCode ?? '').trim();

  if (!fullName && !houseAddress && !city && !pincode) {
    return null;
  }

  return {
    fullName,
    mobileNumber,
    phone: mobileNumber,
    houseAddress,
    line1: houseAddress,
    area,
    city,
    state,
    pincode,
    country: String(raw.country || STORE_INFO.DEFAULT_COUNTRY).trim() || STORE_INFO.DEFAULT_COUNTRY,
  };
}

export function buildProfileSnapshot(uid, data, authoritativeRole) {
  const mobile = String(data.mobileNumber ?? data.phone ?? '').trim();
  return {
    uid,
    name: data.name || '',
    email: data.email || '',
    phone: mobile,
    mobileNumber: mobile,
    role: authoritativeRole,
    customerId: data.customerId || '',
    photoURL: data.photoURL || '',
    defaultAddress: normalizeStoredAddress(data.defaultAddress),
    isActive: data.isActive !== false,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
  };
}

/**
 * Retrieves an existing user document or provisions a new profile in `users/{uid}`
 * with a transactionally generated sequential Customer ID (`ST-CUS-000001`).
 * Never overwrites existing customer data or regenerates an existing customer's ID.
 */
export async function syncOrCreateUserProfile(firebaseUser, trustedAdmin, deps = DEFAULT_USER_DEPS) {
  if (!deps.db) {
    throw createAuthError('Firestore is not configured.', 'firebase/not-configured');
  }

  if (trustedAdmin?.isInactiveAdmin) {
    throw createAuthError(
      'This administrator account is currently inactive. Contact an administrator.',
      'auth/admin-inactive',
    );
  }

  const userRef = deps.doc(deps.db, COLLECTIONS.USERS, firebaseUser.uid);
  const existingSnap = await deps.getDoc(userRef);

  const authoritativeRole = trustedAdmin?.isVerifiedAdmin ? ROLES.ADMIN : ROLES.CUSTOMER;

  if (existingSnap.exists()) {
    const existingData = existingSnap.data();

    if (existingData.isActive === false) {
      throw createAuthError(
        'This account has been deactivated. Contact support for assistance.',
        'auth/account-inactive',
      );
    }

    if (trustedAdmin?.isVerifiedAdmin && existingData.role !== ROLES.ADMIN) {
      await deps.updateDoc(userRef, {
        role: ROLES.ADMIN,
        updatedAt: deps.serverTimestamp(),
      });
    }

    // Backfill customerId once only if an existing customer record has an empty customerId.
    let resolvedData = existingData;
    if (authoritativeRole === ROLES.CUSTOMER && !existingData.customerId) {
      resolvedData = await deps.runTransaction(deps.db, async (tx) => {
        const freshSnap = await tx.get(userRef);
        const freshData = freshSnap.exists() ? freshSnap.data() : existingData;
        if (freshData.customerId) {
          return freshData;
        }
        const counterRef = deps.doc(deps.db, COLLECTIONS.COUNTERS, 'customers');
        const counterSnap = await tx.get(counterRef);
        const currentCount = counterSnap.exists() ? Math.max(0, Number(counterSnap.data().count) || 0) : 0;
        const nextCount = currentCount + 1;
        const customerId = formatSequentialCustomerId(nextCount);
        const ts = deps.serverTimestamp();
        tx.set(counterRef, { count: nextCount, updatedAt: ts });
        tx.update(userRef, { customerId, updatedAt: ts });
        return { ...freshData, customerId };
      });
    }

    const effectiveRole = trustedAdmin?.isVerifiedAdmin ? ROLES.ADMIN : ROLES.CUSTOMER;
    return buildProfileSnapshot(firebaseUser.uid, resolvedData, effectiveRole);
  }

  const rawName =
    firebaseUser.displayName?.trim() ||
    (authoritativeRole === ROLES.ADMIN ? 'Administrator' : 'Member');
  const rawMobile = (firebaseUser.phoneNumber || '').slice(0, 30);

  if (authoritativeRole === ROLES.ADMIN) {
    const adminProfile = {
      uid: firebaseUser.uid,
      name: rawName.slice(0, 100),
      email: (firebaseUser.email || '').slice(0, 254),
      phone: rawMobile,
      mobileNumber: rawMobile,
      role: ROLES.ADMIN,
      customerId: '',
      photoURL: (firebaseUser.photoURL || '').slice(0, 2048),
      defaultAddress: null,
      isActive: true,
      createdAt: deps.serverTimestamp(),
      updatedAt: deps.serverTimestamp(),
    };
    await deps.setDoc(userRef, adminProfile);
    const createdSnap = await deps.getDoc(userRef);
    const createdData = createdSnap.exists() ? createdSnap.data() : adminProfile;
    return buildProfileSnapshot(firebaseUser.uid, createdData, authoritativeRole);
  }

  // Concurrent-safe sequential Customer ID creation via Firestore transaction
  const createdData = await deps.runTransaction(deps.db, async (tx) => {
    const concurrentSnap = await tx.get(userRef);
    if (concurrentSnap.exists()) {
      return concurrentSnap.data();
    }

    const counterRef = deps.doc(deps.db, COLLECTIONS.COUNTERS, 'customers');
    const counterSnap = await tx.get(counterRef);
    const currentCount = counterSnap.exists() ? Math.max(0, Number(counterSnap.data().count) || 0) : 0;
    const nextCount = currentCount + 1;
    const customerId = formatSequentialCustomerId(nextCount);
    const ts = deps.serverTimestamp();

    const newProfile = {
      uid: firebaseUser.uid,
      name: rawName.slice(0, 100),
      email: (firebaseUser.email || '').slice(0, 254),
      phone: rawMobile,
      mobileNumber: rawMobile,
      role: ROLES.CUSTOMER,
      customerId,
      photoURL: (firebaseUser.photoURL || '').slice(0, 2048),
      defaultAddress: null,
      isActive: true,
      createdAt: ts,
      updatedAt: ts,
    };

    tx.set(counterRef, { count: nextCount, updatedAt: ts });
    tx.set(userRef, newProfile);
    return newProfile;
  });

  return buildProfileSnapshot(firebaseUser.uid, createdData, authoritativeRole);
}

/**
 * Fetches an existing profile for a verified admin without automatically creating a customer record.
 */
export async function ensureAdminUserProfile(firebaseUser, deps = DEFAULT_USER_DEPS) {
  return syncOrCreateUserProfile(
    firebaseUser,
    { isVerifiedAdmin: true, isInactiveAdmin: false },
    deps,
  );
}

/**
 * Validates and saves the customer's default delivery address and mobileNumber under `users/{uid}`.
 */
export async function saveCustomerDefaultAddress(uid, addressValues, deps = DEFAULT_USER_DEPS) {
  if (!deps.db) {
    throw createAuthError('Firestore is not configured.', 'firebase/not-configured');
  }
  if (!uid) {
    throw createAuthError('You must be signed in to save a delivery address.', 'auth/not-signed-in');
  }

  const errors = validateDeliveryAddressForm(addressValues);
  const firstError = Object.values(errors)[0];
  if (firstError) {
    const err = createAuthError(firstError, 'validation/invalid-address');
    err.fieldErrors = errors;
    throw err;
  }

  const normalizedMobile = normalizeIndianMobile(addressValues.mobileNumber ?? addressValues.phone);
  const normalizedPincode = normalizeIndianPincode(addressValues.pincode);
  const houseAddress = String(
    addressValues.houseAddress ?? addressValues.address ?? addressValues.line1 ?? '',
  )
    .trim()
    .slice(0, 200);

  const sanitizedAddress = {
    fullName: String(addressValues.fullName || '').trim().slice(0, 100),
    mobileNumber: normalizedMobile,
    phone: normalizedMobile,
    houseAddress,
    line1: houseAddress,
    area: String(addressValues.area || '').trim().slice(0, 120),
    city: String(addressValues.city || '').trim().slice(0, 100),
    state: String(addressValues.state || '').trim().slice(0, 100),
    pincode: normalizedPincode,
    country: STORE_INFO.DEFAULT_COUNTRY,
  };

  const userRef = deps.doc(deps.db, COLLECTIONS.USERS, uid);
  await deps.updateDoc(userRef, {
    defaultAddress: sanitizedAddress,
    mobileNumber: normalizedMobile,
    phone: normalizedMobile,
    updatedAt: deps.serverTimestamp(),
  });

  const updatedSnap = await deps.getDoc(userRef);
  return updatedSnap.exists() ? updatedSnap.data() : { defaultAddress: sanitizedAddress, mobileNumber: normalizedMobile, phone: normalizedMobile };
}

/**
 * Updates customer-permitted profile fields (`name`, `phone`, `mobileNumber`, `updatedAt`).
 * Role, customerId, uid, email, and isActive remain strictly locked.
 */
export async function updatePermittedUserProfile(uid, { name, phone, mobileNumber }, deps = DEFAULT_USER_DEPS) {
  if (!deps.db) {
    throw createAuthError('Firestore is not configured.', 'firebase/not-configured');
  }

  const sanitizedName = typeof name === 'string' ? name.trim() : '';
  const rawMobile = mobileNumber !== undefined ? mobileNumber : phone;
  const sanitizedPhone = typeof rawMobile === 'string' ? rawMobile.trim() : '';

  if (!sanitizedName || sanitizedName.length > 80) {
    throw createAuthError('Name must be between 1 and 80 characters.', 'validation/invalid-name');
  }

  if (sanitizedPhone.length > 24) {
    throw createAuthError('Mobile number must be 24 characters or fewer.', 'validation/invalid-phone');
  }

  const userRef = deps.doc(deps.db, COLLECTIONS.USERS, uid);
  await deps.updateDoc(userRef, {
    name: sanitizedName,
    phone: sanitizedPhone,
    mobileNumber: sanitizedPhone,
    updatedAt: deps.serverTimestamp(),
  });

  const updatedSnap = await deps.getDoc(userRef);
  return updatedSnap.exists() ? updatedSnap.data() : null;
}
