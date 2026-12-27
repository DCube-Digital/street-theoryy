/**
 * Quick Counter Fix Script
 * Run this to create the counter documents immediately
 * Usage: node scripts/fix-counters-now.js
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

// Firebase configuration from your .env file
const firebaseConfig = {
  apiKey: "AIzaSyD7liHn9miKY7EqKMfocFSpIeQDAlAulUQ",
  authDomain: "streettheoryy-01.firebaseapp.com",
  projectId: "streettheoryy-01",
  storageBucket: "streettheoryy-01.firebasestorage.app",
  messagingSenderId: "314098545777",
  appId: "1:314098545777:web:83c3494f81ffb1617a57d0"
};

console.log('\n🔧 Street Theory - Counter Initialization\n');
console.log('=' .repeat(50));

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function createCounters() {
  const counters = [
    { id: 'orders', name: 'Order IDs' },
    { id: 'customers', name: 'Customer IDs' }
  ];

  console.log(`\n📦 Project: ${firebaseConfig.projectId}\n`);

  for (const counter of counters) {
    try {
      const counterRef = doc(db, 'counters', counter.id);
      
      // Check if already exists
      const counterSnap = await getDoc(counterRef);
      
      if (counterSnap.exists()) {
        const data = counterSnap.data();
        console.log(`✓ Counter "${counter.id}" already exists`);
        console.log(`  Current count: ${data.count || 0}`);
      } else {
        // Create counter
        await setDoc(counterRef, {
          count: 0,
          updatedAt: serverTimestamp()
        });
        console.log(`✓ Counter "${counter.id}" created successfully`);
        console.log(`  Initial count: 0`);
      }
      console.log('');
    } catch (error) {
      console.error(`✗ Failed to create counter "${counter.id}":`, error.message);
      console.error('  Error code:', error.code);
      console.log('');
    }
  }

  console.log('=' .repeat(50));
  console.log('\n✅ Counter initialization complete!\n');
  console.log('Next steps:');
  console.log('1. Test by placing an order on your website');
  console.log('2. Order should save successfully');
  console.log('3. WhatsApp should open with order details');
  console.log('4. Message sent to: +91 8248134357\n');
}

createCounters()
  .then(() => {
    console.log('🎉 Success! You can now place orders.\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Check your internet connection');
    console.error('2. Verify Firebase project is accessible');
    console.error('3. Check Firestore security rules allow write access');
    console.error('4. Or create counter documents manually in Firebase Console\n');
    process.exit(1);
  });
