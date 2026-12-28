/**
 * Migration Script: Generate Customer IDs and Update Orders
 * 
 * This script:
 * 1. Generates friendly Customer IDs (CUST001, CUST002, etc.) for all users
 * 2. Updates all existing orders to include the friendly Customer ID
 * 
 * Run this once to migrate existing data.
 */

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, writeBatch, query, where } from 'firebase/firestore';

// Firebase config (copy from your .env)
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

async function migrateCustomerIds() {
  console.log('🚀 Starting Customer ID migration...\n');

  try {
    // Step 1: Get all users (customers)
    console.log('📋 Step 1: Fetching all users...');
    const usersRef = collection(db, 'users');
    const usersSnapshot = await getDocs(usersRef);
    
    const users = [];
    usersSnapshot.forEach((doc) => {
      const data = doc.data();
      // Skip admin users
      if (data.role !== 'admin') {
        users.push({
          uid: doc.id,
          ...data
        });
      }
    });
    
    console.log(`   Found ${users.length} customers\n`);

    // Step 2: Sort by creation date and generate Customer IDs
    console.log('🔢 Step 2: Generating Customer IDs...');
    users.sort((a, b) => {
      const aTime = a.createdAt?.seconds || 0;
      const bTime = b.createdAt?.seconds || 0;
      return aTime - bTime; // Oldest first
    });

    const userIdMap = new Map(); // uid -> customerId
    let batch = writeBatch(db);
    let batchCount = 0;

    for (let i = 0; i < users.length; i++) {
      const user = users[i];
      const customerNum = String(i + 1).padStart(3, '0');
      const customerId = `CUST${customerNum}`;
      
      userIdMap.set(user.uid, customerId);

      // Update user document with customerId if not already set
      if (!user.customerId) {
        const userRef = doc(db, 'users', user.uid);
        batch.update(userRef, { customerId });
        batchCount++;
        
        console.log(`   ${customerId} → ${user.name || user.email}`);
      } else {
        userIdMap.set(user.uid, user.customerId);
        console.log(`   ${user.customerId} → ${user.name || user.email} (already set)`);
      }

      // Commit batch every 500 operations
      if (batchCount >= 500) {
        await batch.commit();
        batch = writeBatch(db);
        batchCount = 0;
        console.log('   💾 Committed batch...');
      }
    }

    // Commit remaining user updates
    if (batchCount > 0) {
      await batch.commit();
      console.log('   ✅ All users updated with Customer IDs\n');
    }

    // Step 3: Update all orders with friendly Customer IDs
    console.log('📦 Step 3: Updating orders with Customer IDs...');
    const ordersRef = collection(db, 'orders');
    const ordersSnapshot = await getDocs(ordersRef);
    
    console.log(`   Found ${ordersSnapshot.size} orders to update`);

    batch = writeBatch(db);
    batchCount = 0;
    let ordersUpdated = 0;

    for (const orderDoc of ordersSnapshot.docs) {
      const orderData = orderDoc.data();
      const customerUid = orderData.customerId || orderData.userId;
      
      if (customerUid && userIdMap.has(customerUid)) {
        const friendlyCustomerId = userIdMap.get(customerUid);
        const orderRef = doc(db, 'orders', orderDoc.id);
        
        batch.update(orderRef, {
          customerId: friendlyCustomerId,      // Friendly ID (CUST001)
          customerUid: customerUid,            // Firebase UID
        });
        
        ordersUpdated++;
        batchCount++;
        
        if (batchCount % 50 === 0) {
          console.log(`   Updated ${batchCount} orders...`);
        }

        // Commit batch every 500 operations
        if (batchCount >= 500) {
          await batch.commit();
          batch = writeBatch(db);
          batchCount = 0;
          console.log('   💾 Committed batch...');
        }
      }
    }

    // Commit remaining order updates
    if (batchCount > 0) {
      await batch.commit();
    }

    console.log(`   ✅ Updated ${ordersUpdated} orders with Customer IDs\n`);

    // Summary
    console.log('═══════════════════════════════════════');
    console.log('✅ Migration completed successfully!');
    console.log('═══════════════════════════════════════');
    console.log(`📊 Summary:`);
    console.log(`   • Users processed: ${users.length}`);
    console.log(`   • Orders updated: ${ordersUpdated}`);
    console.log(`\n🎉 All done! Customer IDs are now in place.\n`);

  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  }
}

// Run migration
migrateCustomerIds()
  .then(() => {
    console.log('✅ Script completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });
