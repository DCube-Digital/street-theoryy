# 🆔 Customer ID Migration Guide

## Overview

This migration adds friendly Customer IDs (CUST001, CUST002, etc.) to your system.

### **Before Migration:**
```
Orders show: abc123xyz789 (Firebase UID)
Hard to reference and track
```

### **After Migration:**
```
Orders show: CUST001 (Clean, friendly ID)
Easy to reference: "Process payment for CUST001"
```

---

## 🎯 What This Migration Does

### **Step 1: Generate Customer IDs**
- Assigns CUST001, CUST002, CUST003... to all existing users
- Oldest customers get lower numbers
- Stored in `users` collection under `customerId` field

### **Step 2: Update Orders**
- Adds `customerId` (friendly ID like CUST001)
- Adds `customerUid` (Firebase UID for queries)
- All existing orders are updated

### **Step 3: Update Code**
- Order creation now uses friendly Customer IDs
- Orders table shows clean Customer IDs
- All queries updated to use `customerUid`

---

## 🚀 How to Run Migration

### **Option 1: Run Migration Script (Recommended)**

1. **Install dependencies (if not already):**
   ```powershell
   npm install
   ```

2. **Set environment variables:**
   Make sure your `.env` file has all Firebase config variables.

3. **Run the migration:**
   ```powershell
   node scripts/migrate-customer-ids.js
   ```

4. **Wait for completion:**
   The script will:
   - Generate Customer IDs for all users
   - Update all orders
   - Show progress and summary

### **Option 2: Manual Migration via Firebase Console**

If you prefer manual control:

1. **For each user in Firestore:**
   - Go to `users` collection
   - Add field: `customerId` = `CUST001` (increment for each user)

2. **For each order in Firestore:**
   - Go to `orders` collection
   - Update `customerId` to friendly ID (e.g., `CUST001`)
   - Add `customerUid` with original Firebase UID

---

## 📊 Expected Results

### **Users Collection (Firestore)**
```javascript
{
  uid: "abc123xyz789",
  customerId: "CUST001",        // ← NEW
  name: "John Doe",
  email: "john@example.com"
}
```

### **Orders Collection (Firestore)**
```javascript
{
  orderId: "ORD20240101-001",
  customerId: "CUST001",        // ← UPDATED (was Firebase UID)
  customerUid: "abc123xyz789",  // ← NEW (for queries)
  customerName: "John Doe"
}
```

### **Admin Orders Page**
```
┌────────────────┬─────────────┬──────────────┬─────────────┐
│ Order ID       │ Customer ID │ Customer Name│ Actions     │
├────────────────┼─────────────┼──────────────┼─────────────┤
│ ORD20240101-01 │ CUST001     │ John Doe     │ [View]      │
│ ORD20240101-02 │ CUST002     │ Jane Smith   │ [View]      │
└────────────────┴─────────────┴──────────────┴─────────────┘
```

---

## ✅ Verification Steps

After migration, verify:

### **1. Check Users:**
1. Go to Firebase Console → Firestore → `users` collection
2. Open any user document
3. Verify `customerId` field exists (e.g., `CUST001`)

### **2. Check Orders:**
1. Go to Firebase Console → Firestore → `orders` collection
2. Open any order document
3. Verify:
   - `customerId` = Friendly ID (e.g., `CUST001`)
   - `customerUid` = Firebase UID (e.g., `abc123xyz789`)

### **3. Test Admin Dashboard:**
1. Go to `http://localhost:5173/admin/orders`
2. Verify Customer ID column shows `CUST001`, `CUST002`, etc.
3. NOT Firebase UIDs like `abc123xyz789`

### **4. Test Customer Orders:**
1. Login as a customer
2. Go to "My Orders"
3. Verify orders still show correctly
4. Place a new order
5. Check it has friendly Customer ID

---

## 🔄 Rollback Plan

If something goes wrong:

### **Rollback Code Changes:**
```powershell
git revert HEAD
git push
```

### **Rollback Data (if needed):**

**Option 1: Restore from Firebase backup**
- Use Firebase Console → Backups
- Restore to point before migration

**Option 2: Manual cleanup**
- Remove `customerId` and `customerUid` fields
- System will work with Firebase UIDs again

---

## 🎨 Code Changes Made

### **1. Order Creation (orderService.js)**
```javascript
// Before
customerId: userId,  // Firebase UID

// After
customerId: userProfile.customerId || `TEMP-${userId}`,  // Friendly ID
customerUid: userId,  // Firebase UID for queries
```

### **2. Order Queries (orderService.js)**
```javascript
// Before
where('customerId', '==', userId)

// After
where('customerUid', '==', userId)  // Query by UID
```

### **3. Orders Table Display (OrderTable.jsx)**
```javascript
// Before
<td>{order.customerId}</td>  // Shows Firebase UID

// After
<td className="text-[#D4AF37] font-bold">
  {order.customerId}  // Shows CUST001
</td>
```

---

## 📝 New Customer ID Format

**Pattern:** `CUST` + `###` (3-digit number)

**Examples:**
- First customer: `CUST001`
- Second customer: `CUST002`
- Tenth customer: `CUST010`
- Hundredth customer: `CUST100`
- Thousandth customer: `CUST1000` (auto-expands)

**Sorting:**
- Oldest customers get lower numbers
- Based on account creation date
- Consistent and predictable

---

## 🐛 Troubleshooting

### **Issue: Script fails with "Firebase not initialized"**

**Solution:**
Check `.env` file has all required variables:
```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

### **Issue: "Permission denied" error**

**Solution:**
1. Check Firestore security rules allow admin access
2. Use Firebase Admin SDK credentials
3. Run script with admin privileges

### **Issue: Orders not showing after migration**

**Solution:**
1. Check Firestore indexes are created for `customerUid`
2. Clear browser cache
3. Verify migration completed successfully

### **Issue: Customer IDs show as "N/A"**

**Solution:**
Migration might not have completed. Re-run:
```powershell
node scripts/migrate-customer-ids.js
```

---

## 📞 Support

If migration fails or you need help:

1. **Check migration logs** for specific errors
2. **Backup your data** before attempting fixes
3. **Share error messages** for debugging

---

## ✨ Benefits After Migration

✅ **Clean Admin UI**
- See `CUST001` instead of `abc123xyz789`
- Easy to reference in conversations
- Professional appearance

✅ **Better Order Management**
- "Process Order ORD123 for Customer CUST001"
- Clear audit trail
- Easy to track customer history

✅ **Improved Communication**
- "Customer CUST001 has 3 pending orders"
- Simple to reference in notes
- Better customer support

✅ **System Integrity**
- Both IDs stored (friendly + Firebase UID)
- Queries still work perfectly
- No data loss

---

## 🎉 You're All Set!

After migration:
1. ✅ All users have friendly Customer IDs
2. ✅ All orders updated with both IDs
3. ✅ Admin dashboard shows clean IDs
4. ✅ System works seamlessly

**Happy managing!** 🚀
