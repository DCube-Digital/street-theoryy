/**
 * Initialize Sequential Counters Script
 * 
 * This script initializes the counter documents required for sequential ID generation.
 * Run this once when setting up a new Firebase project or environment.
 * 
 * Usage:
 *   node scripts/initialize-counters.js
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

// Import Firebase config
// Note: In production, use environment variables
const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

const COLLECTIONS = {
  COUNTERS: 'counters',
};

/**
 * Initialize all sequential counters
 */
async function initializeSequentialCounters() {
  console.log('🔧 Initializing sequential counters...\n');
  
  const counters = [
    { id: 'customers', label: 'Customer IDs' },
    { id: 'orders', label: 'Order IDs' },
  ];
  
  let initialized = 0;
  let skipped = 0;
  
  for (const counter of counters) {
    try {
      const counterRef = doc(db, COLLECTIONS.COUNTERS, counter.id);
      const counterSnap = await getDoc(counterRef);
      
      if (counterSnap.exists()) {
        const data = counterSnap.data();
        console.log(`✓ Counter "${counter.id}" already exists (count: ${data.count})`);
        skipped++;
      } else {
        await setDoc(counterRef, {
          count: 0,
          updatedAt: serverTimestamp(),
        });
        console.log(`✓ Counter "${counter.id}" initialized (${counter.label})`);
        initialized++;
      }
    } catch (error) {
      console.error(`✗ Failed to initialize counter "${counter.id}":`, error.message);
      throw error;
    }
  }
  
  console.log('\n📊 Summary:');
  console.log(`   Initialized: ${initialized}`);
  console.log(`   Skipped (already exist): ${skipped}`);
  console.log(`   Total: ${counters.length}`);
  
  if (initialized > 0) {
    console.log('\n✅ Counter initialization completed successfully!');
  } else {
    console.log('\n✅ All counters were already initialized.');
  }
}

/**
 * Verify counter documents
 */
async function verifyCounters() {
  console.log('\n🔍 Verifying counters...\n');
  
  const counters = ['customers', 'orders'];
  
  for (const counterId of counters) {
    const counterRef = doc(db, COLLECTIONS.COUNTERS, counterId);
    const counterSnap = await getDoc(counterRef);
    
    if (counterSnap.exists()) {
      const data = counterSnap.data();
      console.log(`✓ ${counterId}:`, {
        count: data.count,
        updatedAt: data.updatedAt?.toDate?.() || data.updatedAt,
      });
    } else {
      console.log(`✗ ${counterId}: NOT FOUND`);
    }
  }
}

/**
 * Main execution
 */
async function main() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log('  Street Theory - Counter Initialization Script');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  // Check if Firebase config is loaded
  if (!firebaseConfig.projectId) {
    console.error('❌ Error: Firebase configuration not found!');
    console.error('   Make sure environment variables are set:\n');
    console.error('   - VITE_FIREBASE_API_KEY');
    console.error('   - VITE_FIREBASE_AUTH_DOMAIN');
    console.error('   - VITE_FIREBASE_PROJECT_ID');
    console.error('   - VITE_FIREBASE_STORAGE_BUCKET');
    console.error('   - VITE_FIREBASE_MESSAGING_SENDER_ID');
    console.error('   - VITE_FIREBASE_APP_ID\n');
    process.exit(1);
  }
  
  console.log(`📦 Project: ${firebaseConfig.projectId}\n`);
  
  // Prompt for authentication if needed
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  
  if (email && password) {
    console.log('🔐 Authenticating...');
    try {
      await signInWithEmailAndPassword(auth, email, password);
      console.log(`✓ Authenticated as ${email}\n`);
    } catch (error) {
      console.error('✗ Authentication failed:', error.message);
      console.log('\n⚠️  Continuing without authentication...');
      console.log('   If you get permission errors, make sure:');
      console.log('   1. Firestore rules allow counter document creation');
      console.log('   2. Or set ADMIN_EMAIL and ADMIN_PASSWORD environment variables\n');
    }
  } else {
    console.log('⚠️  Running without authentication');
    console.log('   Make sure Firestore rules allow counter document creation\n');
  }
  
  try {
    await initializeSequentialCounters();
    await verifyCounters();
    
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  Initialization Complete');
    console.log('═══════════════════════════════════════════════════════════\n');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Initialization failed:');
    console.error('   ', error.message);
    
    if (error.code === 'permission-denied') {
      console.error('\n💡 Tip: This error usually means:');
      console.error('   1. Firestore security rules are blocking the operation');
      console.error('   2. You need to authenticate as an admin user');
      console.error('   3. Or you need to temporarily relax the security rules');
      console.error('\n   To authenticate, set these environment variables:');
      console.error('   - ADMIN_EMAIL=your-admin@email.com');
      console.error('   - ADMIN_PASSWORD=your-password');
      console.error('\n   Or create the counter documents manually in Firebase Console:');
      console.error('   - Collection: counters');
      console.error('   - Document ID: customers');
      console.error('   - Fields: { count: 0, updatedAt: <timestamp> }');
      console.error('   - Document ID: orders');
      console.error('   - Fields: { count: 0, updatedAt: <timestamp> }\n');
    }
    
    process.exit(1);
  }
}

// Run the script
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
