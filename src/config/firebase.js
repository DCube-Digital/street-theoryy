import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const ENV_KEY_MAP = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

function cleanEnvValue(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

const env = import.meta.env || {};

const firebaseConfig = {
  apiKey: cleanEnvValue(env.VITE_FIREBASE_API_KEY),
  authDomain: cleanEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: cleanEnvValue(env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnvValue(env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnvValue(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnvValue(env.VITE_FIREBASE_APP_ID),
};

export const missingFirebaseEnvKeys = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => ENV_KEY_MAP[key]);

export const isFirebaseConfigured = missingFirebaseEnvKeys.length === 0;

let app = null;
let auth = null;
let db = null;
let storage = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);

  const forceLongPolling = cleanEnvValue(env.VITE_FIRESTORE_FORCE_LONG_POLLING) === 'true';
  try {
    db = initializeFirestore(
      app,
      forceLongPolling
        ? { experimentalForceLongPolling: true, ignoreUndefinedProperties: true }
        : { experimentalAutoDetectLongPolling: true, ignoreUndefinedProperties: true },
    );
  } catch {
    // Fallback cleanly if Firestore was already initialized during Vite HMR
    db = getFirestore(app);
  }

  storage = getStorage(app);

  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({
    prompt: 'select_account',
  });
}

export { app, auth, db, storage, googleProvider };
