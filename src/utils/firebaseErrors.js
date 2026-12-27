const FIREBASE_ERROR_MESSAGES = {
  'auth/popup-closed-by-user':
    'Google sign-in was cancelled before completion. Please try again.',
  'auth/cancelled-popup-request':
    'Sign-in request was superseded by another window. Please try again.',
  'auth/popup-blocked':
    'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.',
  'auth/unauthorized-domain':
    'This domain is not authorized in Firebase Authentication settings. Add it under Authorized Domains in the Firebase Console.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/user-disabled':
    'This account has been disabled. Contact support or an administrator.',
  'auth/user-not-found': 'Invalid email or password.',
  'auth/wrong-password': 'Invalid email or password.',
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/too-many-requests':
    'Too many failed sign-in attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed':
    'Network error while contacting Firebase. Check your connection and try again.',
  'auth/account-exists-with-different-credential':
    'An account already exists with this email using a different sign-in method.',
  'permission-denied':
    'You do not have permission to access or modify this resource.',
  unavailable:
    'Unable to reach Cloud Firestore. If your browser console shows ERR_BLOCKED_BY_CLIENT, disable ad-blockers or Brave Shields for firestore.googleapis.com and refresh.',
  'deadline-exceeded':
    'Firestore request timed out. Check your internet connection and try again.',
  aborted:
    'Firestore connection was interrupted before completing. Please try again.',
  'failed-precondition':
    'Database query requires an index or valid state. Please retry or check Firebase Console.',
  'resource-exhausted':
    'Firestore quota or rate limit was temporarily reached. Please wait a moment and try again.',
};

export function getReadableFirebaseError(error, fallbackMessage = 'Authentication failed. Please try again.') {
  if (!error) return fallbackMessage;
  if (error.isAppError && error.message) return error.message;

  const code = error.code || '';
  const message = typeof error.message === 'string' ? error.message.trim() : '';

  if (
    /ERR_BLOCKED_BY_CLIENT|blocked by client/i.test(message) ||
    (code === 'unavailable' && typeof navigator !== 'undefined' && navigator.onLine !== false)
  ) {
    return FIREBASE_ERROR_MESSAGES.unavailable;
  }

  if (code && FIREBASE_ERROR_MESSAGES[code]) {
    return FIREBASE_ERROR_MESSAGES[code];
  }

  if (message) {
    return message;
  }

  return fallbackMessage;
}

export function createAuthError(message, code = 'auth/unauthorized-role') {
  const err = new Error(message);
  err.code = code;
  err.isAppError = true;
  return err;
}
