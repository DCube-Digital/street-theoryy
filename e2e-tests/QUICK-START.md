# Quick Start Guide - Playwright E2E Testing

## 🚀 Get Started in 3 Steps

### Step 1: Fix the Order Creation Bug (2 minutes)

**Option A - Firebase Console (Recommended):**

1. Open [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `streettheoryy-01`
3. Go to **Firestore Database**
4. Click **"+ Start collection"**
5. Collection ID: `counters`
6. Click **"Next"**
7. Document ID: `orders`
8. Add fields:
   - Field: `count` | Type: `number` | Value: `0`
   - Field: `updatedAt` | Type: `timestamp` | Value: `[click to set current time]`
9. Click **"Save"**
10. Click **"+ Add document"** (in counters collection)
11. Document ID: `customers`
12. Add same fields as above
13. Click **"Save"**

**Done!** Your system is now ready for order creation.

---

### Step 2: Run Your First Test (30 seconds)

```bash
# Open Playwright UI (interactive mode)
npm run test:e2e:ui
```

**What you'll see:**
1. Playwright Test UI opens in your browser
2. List of all available tests
3. Click ▶ icon next to any test to run it
4. Watch it execute in real-time!

---

### Step 3: Test the Order Flow

**In Playwright UI:**
1. Click on `customer-order-flow.spec.js`
2. Click the ▶ icon next to "should complete order flow"
3. Watch the test:
   - Opens your site
   - Browses products
   - Adds to cart
   - Goes to checkout
   - **Submits order** ✅ (should now work!)

**Result:**
- If the counter fix worked: ✅ Test PASSES
- If still failing: ❌ Test shows exact error with screenshots

---

## 📋 Available Tests

### 1. Authentication Tests (`customer-auth.spec.js`)
- ✅ Login page loading
- ✅ Protected routes
- ✅ Session persistence
- ✅ Logout

### 2. Cart Tests (`cart.spec.js`)
- ✅ Add products
- ✅ Update quantity
- ✅ Remove items
- ✅ Cart persistence

### 3. Order Flow (`customer-order-flow.spec.js`)
- ✅ Browse products
- ✅ Select variants
- ✅ Checkout process
- ✅ Order submission

---

## 🎯 Test Commands

```bash
# Interactive UI mode (recommended for first time)
npm run test:e2e:ui

# Run all tests
npm run test:e2e

# Run with visible browser
npm run test:e2e:headed

# Debug mode (step through tests)
npm run test:e2e:debug

# Run specific test file
npx playwright test e2e-tests/cart.spec.js

# View HTML report
npm run test:e2e:report
```

---

## 📸 Where to Find Test Results

After running tests:

```
📁 test-results/
  📸 screenshots/        ← Failure screenshots
  🎥 videos/            ← Video recordings
  📄 results.json       ← Test data

📁 playwright-report/
  📊 index.html         ← Open this for visual report
```

**To view report:**
```bash
npm run test:e2e:report
```

---

## 🐛 If Tests Fail

### 1. Check the Error
The test output shows:
- ❌ Which test failed
- 📸 Screenshot of the failure
- 📋 Console errors
- 🌐 Network failures

### 2. Common Issues & Fixes

**"User must be logged in"**
- Tests require a logged-in session
- Manually log in to your site first
- Or implement auth in test setup

**"Timeout" errors**
- Dev server not running: `npm run dev`
- Slow network: Increase timeout in `playwright.config.js`

**Firestore permission errors**
- Counter documents not created yet
- Go back to Step 1 ☝️

**Element not found**
- UI might have changed
- Check if element exists on the page
- Update test selector

### 3. Debug Mode

```bash
npm run test:e2e:debug
```

This opens Playwright Inspector where you can:
- ⏯️ Step through test line by line
- 🔍 Inspect page elements
- 📸 Take screenshots
- 🛠️ Try different selectors

---

## 💡 Tips

### For Development:
```bash
# Terminal 1: Run dev server
npm run dev

# Terminal 2: Run tests with UI
npm run test:e2e:ui
```

### Quick Test Loop:
1. Make a code change
2. Save file
3. Click "Reload" in Playwright UI
4. Watch test run with your changes

### Before Deployment:
```bash
# Run all tests
npm run test:e2e

# If all pass ✅, safe to deploy
```

---

## 📚 Learn More

- **Full Documentation**: [`e2e-tests/README.md`](./README.md)
- **Bug Analysis**: [`e2e-tests/BUG-ANALYSIS.md`](./BUG-ANALYSIS.md)
- **Setup Details**: [`PLAYWRIGHT-SETUP-COMPLETE.md`](../PLAYWRIGHT-SETUP-COMPLETE.md)
- **Playwright Docs**: [playwright.dev](https://playwright.dev)

---

## ✅ Checklist

Before running tests for the first time:

- [ ] Counter documents created in Firestore (`counters/orders` and `counters/customers`)
- [ ] Dev server is running (`npm run dev`)
- [ ] You are logged in to the site (for order tests)
- [ ] Playwright installed (`npx playwright install chromium`)

**All checked?** Run:
```bash
npm run test:e2e:ui
```

---

## 🎉 Success!

When all tests pass ✅:

```
✓ customer-auth.spec.js (6 tests) - 15s
✓ cart.spec.js (7 tests) - 22s
✓ customer-order-flow.spec.js (4 tests) - 18s

All tests passed! 🎉
```

You now have:
- ✅ Working order creation
- ✅ Automated testing
- ✅ Error detection
- ✅ Quality assurance

**Happy Testing! 🚀**

---

*Need help? Check the full documentation in the e2e-tests folder.*
