import { signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../config/firebase';
import { createAuthError } from '../utils/firebaseErrors';
import { COLLECTIONS, ROLES } from '../utils/roles';
import { ensureAdminUserProfile, syncOrCreateUserProfile } from './userService';

function ensureFirebaseReady() {
  if (!isFirebaseConfigured || !auth || !db) {
    throw createAuthError(
      'Firebase is not configured. Copy .env.example to .env and add your Firebase Web App credentials.',
      'firebase/not-configured',
    );
  }
}

/**
 * Verifies whether the authenticated Firebase user holds a trusted, active admin role.
 * Checks two non-client-writable sources:
 * 1) Fresh Firebase Auth ID Token custom claims (`admin === true` or `role === 'admin'`).
 * 2) Locked `admins/{uid}` registry document (`role === 'admin'` and `isActive === true`).
 *
 * Never trusts client-writable `users/{uid}` documents alone for elevation.
 */
export async function verifyTrustedAdminRole(
  firebaseUser,
  { forceRefresh = false, deps = null } = {},
) {
  if (!firebaseUser) {
    return { isVerifiedAdmin: false, isInactiveAdmin: false };
  }

  const activeDb = deps?.db ?? db;
  const docFn = deps?.doc ?? doc;
  const getDocFn = deps?.getDoc ?? getDoc;

  if (!deps) {
    ensureFirebaseReady();
  }

  const tokenResult = await firebaseUser.getIdTokenResult(forceRefresh);
  const claims = tokenResult?.claims || {};
  const hasAdminClaim = claims.admin === true || claims.role === ROLES.ADMIN;

  let adminRecord = null;
  try {
    const adminSnap = await getDocFn(docFn(activeDb, COLLECTIONS.ADMINS, firebaseUser.uid));
    if (adminSnap.exists()) {
      adminRecord = adminSnap.data();
    }
  } catch (err) {
    // If admins/{uid} cannot be read due to permission rules, rely strictly on custom claims.
    if (err?.code !== 'permission-denied') {
      throw err;
    }
  }

  if (adminRecord && adminRecord.isActive !== true) {
    return { isVerifiedAdmin: false, isInactiveAdmin: true };
  }

  const hasActiveAdminRecord = Boolean(
    adminRecord && adminRecord.role === ROLES.ADMIN && adminRecord.isActive === true,
  );

  const isVerifiedAdmin = Boolean(hasAdminClaim || hasActiveAdminRecord);

  return {
    isVerifiedAdmin,
    isInactiveAdmin: false,
  };
}

/**
 * Resolves the full authenticated session (role + Firestore profile) for a signed-in user.
 * Signs out immediately if the account is inactive.
 */
export async function resolveUserSession(firebaseUser) {
  if (!firebaseUser) return null;

  ensureFirebaseReady();

  const trustedAdmin = await verifyTrustedAdminRole(firebaseUser);

  try {
    const userProfile = await syncOrCreateUserProfile(firebaseUser, trustedAdmin);
    return {
      firebaseUser,
      userProfile,
      role: userProfile.role,
    };
  } catch (err) {
    await signOut(auth).catch(() => {});
    throw err;
  }
}

/**
 * Customer Google Sign-In workflow:
 * Authenticates via Google popup, verifies whether UID belongs to an active admin,
 * and either loads admin permissions or creates/retrieves the customer profile.
 */
export async function signInCustomerWithGoogle() {
  ensureFirebaseReady();

  if (!googleProvider) {
    throw createAuthError('Google authentication provider is unavailable.', 'auth/provider-missing');
  }

  const result = await signInWithPopup(auth, googleProvider);
  return resolveUserSession(result.user);
}

async function completeVerifiedAdminSignIn(signedInUser) {
  try {
    const trustedAdmin = await verifyTrustedAdminRole(signedInUser, { forceRefresh: true });

    if (trustedAdmin.isInactiveAdmin) {
      throw createAuthError(
        'Access denied. Your administrator account is inactive.',
        'auth/admin-inactive',
      );
    }

    if (!trustedAdmin.isVerifiedAdmin) {
      throw createAuthError(
        'Access denied. This account does not have verified administrator privileges.',
        'auth/not-an-admin',
      );
    }

    const userProfile = await ensureAdminUserProfile(signedInUser);

    return {
      firebaseUser: signedInUser,
      userProfile,
      role: ROLES.ADMIN,
    };
  } catch (err) {
    await signOut(auth).catch(() => {});
    throw err;
  }
}

/**
 * Admin Email & Password Sign-In workflow:
 * Authenticates credentials via Firebase Auth, verifies trusted active admin status,
 * and immediately signs out + throws if the account is not a verified active admin.
 */
export async function signInAdminWithEmail(email, password) {
  ensureFirebaseReady();

  const trimmedEmail = typeof email === 'string' ? email.trim() : '';
  if (!trimmedEmail || !password) {
    throw createAuthError('Email and password are required.', 'auth/missing-credentials');
  }

  const credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
  return completeVerifiedAdminSignIn(credential.user);
}

/**
 * Admin Google Sign-In workflow:
 * Authenticates via Google popup, verifies trusted active admin status,
 * and immediately signs out + throws if the Google account is not a verified active admin.
 */
export async function signInAdminWithGoogle() {
  ensureFirebaseReady();

  if (!googleProvider) {
    throw createAuthError('Google authentication provider is unavailable.', 'auth/provider-missing');
  }

  const credential = await signInWithPopup(auth, googleProvider);
  return completeVerifiedAdminSignIn(credential.user);
}

export async function signOutCurrentUser() {
  if (!auth) return;
  await signOut(auth);
}
