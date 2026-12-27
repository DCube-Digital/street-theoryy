import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../config/firebase';
import {
  resolveUserSession,
  signInAdminWithEmail,
  signInAdminWithGoogle,
  signInCustomerWithGoogle,
  signOutCurrentUser,
} from '../services/authService';
import {
  saveCustomerDefaultAddress,
  updatePermittedUserProfile,
} from '../services/userService';
import { getReadableFirebaseError } from '../utils/firebaseErrors';
import { ROLES } from '../utils/roles';

const AuthContext = createContext(null);

function clearClientUserCaches() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('st_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));

    const sessionKeys = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith('st_')) {
        sessionKeys.push(key);
      }
    }
    sessionKeys.forEach((key) => window.sessionStorage.removeItem(key));
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [authError, setAuthError] = useState(null);

  const activeUidRef = useRef(null);
  const requestSeqRef = useRef(0);
  const manualAuthLockRef = useRef(false);

  const resetSessionState = useCallback(() => {
    activeUidRef.current = null;
    setFirebaseUser(null);
    setUserProfile(null);
    setRole(null);
    clearClientUserCaches();
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      return undefined;
    }

    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      const reqId = ++requestSeqRef.current;
      const nextUid = nextUser?.uid || null;

      // Immediately discard previous account profile & role on UID change to prevent leakage.
      if (nextUid !== activeUidRef.current) {
        activeUidRef.current = nextUid;
        setUserProfile(null);
        setRole(null);
        clearClientUserCaches();
      }

      if (!nextUser) {
        setFirebaseUser(null);
        setUserProfile(null);
        setRole(null);
        setLoading(false);
        return;
      }

      // If an explicit login action (e.g. Admin Login verification) is coordinating the sign-in,
      // wait for it to finish verifying or signing out before committing session state.
      if (manualAuthLockRef.current) {
        return;
      }

      setLoading(true);
      setFirebaseUser(nextUser);

      try {
        const session = await resolveUserSession(nextUser);
        if (requestSeqRef.current !== reqId) return;

        if (session) {
          setFirebaseUser(session.firebaseUser);
          setUserProfile(session.userProfile);
          setRole(session.role);
          setAuthError(null);
        } else {
          resetSessionState();
        }
      } catch (err) {
        if (requestSeqRef.current !== reqId) return;
        resetSessionState();
        setAuthError(getReadableFirebaseError(err));
      } finally {
        if (requestSeqRef.current === reqId) {
          setLoading(false);
        }
      }
    });

    return () => unsubscribe();
  }, [resetSessionState]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    manualAuthLockRef.current = true;
    const reqId = ++requestSeqRef.current;

    try {
      // Trigger Google popup synchronously from the user click gesture before clearing prior state.
      const session = await signInCustomerWithGoogle();
      activeUidRef.current = session.firebaseUser.uid;
      setFirebaseUser(session.firebaseUser);
      setUserProfile(session.userProfile);
      setRole(session.role);
      setLoading(false);
      return session;
    } catch (err) {
      if (requestSeqRef.current === reqId) {
        if (!auth?.currentUser) {
          resetSessionState();
        }
        setLoading(false);
      }
      const message = getReadableFirebaseError(err, 'Google sign-in failed. Please try again.');
      setAuthError(message);
      throw err;
    } finally {
      manualAuthLockRef.current = false;
    }
  }, [resetSessionState]);

  const loginAdmin = useCallback(
    async (email, password) => {
      setAuthError(null);
      manualAuthLockRef.current = true;
      const reqId = ++requestSeqRef.current;

      try {
        if (auth?.currentUser) {
          await signOutCurrentUser();
        }
        resetSessionState();

        const session = await signInAdminWithEmail(email, password);
        activeUidRef.current = session.firebaseUser.uid;
        setFirebaseUser(session.firebaseUser);
        setUserProfile(session.userProfile);
        setRole(session.role);
        setLoading(false);
        return session;
      } catch (err) {
        if (requestSeqRef.current === reqId) {
          resetSessionState();
          setLoading(false);
        }
        const message = getReadableFirebaseError(err, 'Administrator authentication failed.');
        setAuthError(message);
        throw err;
      } finally {
        manualAuthLockRef.current = false;
      }
    },
    [resetSessionState],
  );

  const loginAdminWithGoogle = useCallback(async () => {
    setAuthError(null);
    manualAuthLockRef.current = true;
    const reqId = ++requestSeqRef.current;

    try {
      // Trigger Google popup synchronously from click gesture, then verify active admin role.
      const session = await signInAdminWithGoogle();
      activeUidRef.current = session.firebaseUser.uid;
      setFirebaseUser(session.firebaseUser);
      setUserProfile(session.userProfile);
      setRole(session.role);
      setLoading(false);
      return session;
    } catch (err) {
      if (requestSeqRef.current === reqId) {
        if (!auth?.currentUser) {
          resetSessionState();
        }
        setLoading(false);
      }
      const message = getReadableFirebaseError(err, 'Administrator Google sign-in failed.');
      setAuthError(message);
      throw err;
    } finally {
      manualAuthLockRef.current = false;
    }
  }, [resetSessionState]);

  const logout = useCallback(async () => {
    requestSeqRef.current += 1;
    manualAuthLockRef.current = false;
    setAuthError(null);
    resetSessionState();
    await signOutCurrentUser();
    setLoading(false);
  }, [resetSessionState]);

  const refreshProfile = useCallback(async () => {
    if (!auth?.currentUser) return null;
    const session = await resolveUserSession(auth.currentUser);
    if (session) {
      setFirebaseUser(session.firebaseUser);
      setUserProfile(session.userProfile);
      setRole(session.role);
    }
    return session;
  }, []);

  const updateProfile = useCallback(
    async (updates) => {
      if (!firebaseUser) {
        throw new Error('Must be signed in to update profile.');
      }
      const updated = await updatePermittedUserProfile(firebaseUser.uid, updates);
      if (updated) {
        setUserProfile((prev) => ({
          ...prev,
          name: updated.name,
          phone: updated.phone ?? updated.mobileNumber ?? '',
          mobileNumber: updated.mobileNumber ?? updated.phone ?? '',
          updatedAt: updated.updatedAt,
        }));
      }
      return updated;
    },
    [firebaseUser],
  );

  const saveDefaultAddress = useCallback(
    async (addressValues) => {
      if (!firebaseUser) {
        throw new Error('Must be signed in to save a delivery address.');
      }
      const updated = await saveCustomerDefaultAddress(firebaseUser.uid, addressValues);
      if (updated) {
        setUserProfile((prev) => ({
          ...prev,
          phone: updated.phone ?? updated.mobileNumber ?? prev?.phone ?? '',
          mobileNumber: updated.mobileNumber ?? updated.phone ?? prev?.mobileNumber ?? '',
          defaultAddress: updated.defaultAddress ?? prev?.defaultAddress ?? null,
          updatedAt: updated.updatedAt ?? prev?.updatedAt ?? null,
        }));
      }
      return updated;
    },
    [firebaseUser],
  );

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const isAuthenticated = Boolean(firebaseUser && userProfile && role);
  const isAdmin = Boolean(isAuthenticated && role === ROLES.ADMIN);
  const isCustomer = Boolean(isAuthenticated && role === ROLES.CUSTOMER);

  const value = useMemo(
    () => ({
      firebaseUser,
      userProfile,
      role,
      loading,
      authError,
      isAuthenticated,
      isAdmin,
      isCustomer,
      loginWithGoogle,
      loginAdmin,
      loginAdminWithGoogle,
      logout,
      refreshProfile,
      updateProfile,
      saveDefaultAddress,
      clearAuthError,
    }),
    [
      firebaseUser,
      userProfile,
      role,
      loading,
      authError,
      isAuthenticated,
      isAdmin,
      isCustomer,
      loginWithGoogle,
      loginAdmin,
      loginAdminWithGoogle,
      logout,
      refreshProfile,
      updateProfile,
      saveDefaultAddress,
      clearAuthError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
