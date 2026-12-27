# Counter Initialization Guide

## Problem
The first order creation fails because the `counters/orders` document doesn't exist in Firestore yet.

## Quick Fix (Firebase Console - Recommended)

1. **Open Firebase Console**
   - Go to: https://console.firebase.google.com/
   - Select your project: `streettheoryy-01`

2. **Navigate to Firestore Database**
   - Click "Firestore Database" in the left sidebar
   - Click on the "Data" tab

3. **Create the counters collection**
   - Click "+ Start collection"
   - Collection ID: `counters`
   - Click "Next"

4. **Create the orders counter document**
   - Document ID: `orders`
   - Add field:
     - Field name: `count`
     - Field type: `number`
     - Value: `0`
   - Add another field:
     - Field name: `updatedAt`
     - Field type: `timestamp`
     - Value: (click "Set to current time")
   - Click "Save"

5. **Create the customers counter document**
   - In the `counters` collection, click "+ Add document"
   - Document ID: `customers`
   - Add field:
     - Field name: `count`
     - Field type: `number`
     - Value: `0`
   - Add another field:
     - Field name: `updatedAt`
     - Field type: `timestamp`
     - Value: (click "Set to current time")
   - Click "Save"

6. **Verify the setup**
   - You should see two documents in the `counters` collection:
     - `counters/orders` with `{count: 0, updatedAt: <timestamp>}`
     - `counters/customers` with `{count: 0, updatedAt: <timestamp>}`

7. **Test order creation**
   - Go to your app: http://localhost:5173/checkout
   - Add items to cart if needed
   - Fill in delivery details
   - Click "Place Order & Proceed to WhatsApp"
   - The order should now be created successfully as `ST-ORD-000001`

## Alternative: Use the Initialization Script

If you prefer using a script:

```bash
# Install dotenv if not already installed
npm install dotenv

# Run the initialization script
node scripts/initCounters.js
```

## Verification

After initialization, you can verify by running this in the browser console on your app:

```javascript
// Check if counters exist
import { getFirestore, doc, getDoc } from 'firebase/firestore';
const db = getFirestore();
const orderCounter = await getDoc(doc(db, 'counters', 'orders'));
console.log('Orders counter:', orderCounter.data());
```

## Troubleshooting

### "Permission denied" error when creating counters manually
- **Solution**: Make sure Firestore rules are deployed
- Run: `npx -y firebase-tools@latest deploy --only firestore:rules`

### Counter exists but orders still fail
- **Check**: Make sure the counter document has exactly these fields:
  - `count` (number, >= 0)
  - `updatedAt` (timestamp)
- **Check**: Make sure Firestore rules are deployed (see above)

### Script fails with "Firebase not initialized"
- **Check**: Make sure your `.env` file has all required Firebase configuration
- **Check**: Environment variables start with `VITE_` prefix

## Why This Happens

The Firestore security rules require the `counters/orders` document to exist before orders can be created. The rules allow:
- **CREATE** when `count == 1` (first order)
- **UPDATE** when `count == previous_count + 1` (subsequent orders)

However, the transaction must create the counter document with `count: 1` on the very first order, which can sometimes fail due to transaction timing or Firestore limitations.

The safest approach is to pre-create the counter documents with `count: 0`, so all orders use the UPDATE path instead.
