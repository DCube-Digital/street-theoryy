/**
 * Counter Initialization Script for STREET.THEORYY
 * 
 * This script initializes the Firestore counters/orders and counters/customers
 * documents required for sequential ID generation.
 * 
 * Run this once before the first order/customer registration:
 * node scripts/initCounters.js
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

// Load environment variables (you may need to adjust this path)
import dotenv from 'dotenv';
dotenv.config();

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function initializeCounters() {
  console.log('🚀 Initializing Firestore counters...\n');
  
  const counters = ['orders', 'customers'];
  
  for (const counterId of counters) {
    try {
      const counterRef = doc(db, 'counters', counterId);
      const counterSnap = await getDoc(counterRef);
      
      if (!counterSnap.exists()) {
        await setDoc(counterRef, {
          count: 0,
          updatedAt: serverTimestamp(),
        });
        console.log(`✅ Created counters/${counterId} with count: 0`);
      } else {
        const currentCount = counterSnap.data()?.count || 0;
        console.log(`ℹ️  counters/${counterId} already exists with count: ${currentCount}`);
      }
    } catch (error) {
      console.error(`❌ Failed to initialize counters/${counterId}:`, error.message);
      if (error.code === 'permission-denied') {
        console.error('   Make sure Firestore rules are deployed!');
      }
    }
  }
  
  console.log('\n✨ Counter initialization complete!');
  process.exit(0);
}

initializeCounters().catch((error) => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});
