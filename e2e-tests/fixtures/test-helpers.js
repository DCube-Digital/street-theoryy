/**
 * Test helper utilities for Street Theory E2E tests
 */

/**
 * Capture browser console messages
 */
export function setupConsoleCapture(page, consoleMessages = [], errors = []) {
  page.on('console', (msg) => {
    const text = msg.text();
    const type = msg.type();
    consoleMessages.push({ type, text, timestamp: new Date().toISOString() });
    
    if (type === 'error') {
      errors.push({ text, timestamp: new Date().toISOString() });
    }
  });
  
  page.on('pageerror', (error) => {
    errors.push({
      message: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString(),
    });
  });
  
  return { consoleMessages, errors };
}

/**
 * Capture network failures
 */
export function setupNetworkCapture(page, networkFailures = []) {
  page.on('requestfailed', (request) => {
    networkFailures.push({
      url: request.url(),
      method: request.method(),
      failure: request.failure()?.errorText || 'Unknown error',
      timestamp: new Date().toISOString(),
    });
  });
  
  page.on('response', (response) => {
    if (response.status() >= 400) {
      networkFailures.push({
        url: response.url(),
        method: response.request().method(),
        status: response.status(),
        statusText: response.statusText(),
        timestamp: new Date().toISOString(),
      });
    }
  });
  
  return networkFailures;
}

/**
 * Wait for Firebase Auth to initialize
 */
export async function waitForFirebaseAuth(page, timeout = 10000) {
  try {
    await page.waitForFunction(
      () => {
        return window.__FIREBASE_AUTH_READY__ === true || 
               (window.firebase && window.firebase.auth);
      },
      { timeout }
    );
  } catch (error) {
    console.warn('Firebase auth initialization check timed out');
  }
}

/**
 * Wait for page to be fully loaded including React hydration
 */
export async function waitForPageReady(page, timeout = 10000) {
  await page.waitForLoadState('networkidle', { timeout });
  await page.waitForFunction(
    () => document.readyState === 'complete',
    { timeout }
  );
}

/**
 * Check if user is logged in
 */
export async function isLoggedIn(page) {
  try {
    // Check for user menu or profile indicators
    const logoutButton = await page.locator('text=/log ?out/i').first();
    return await logoutButton.isVisible({ timeout: 2000 });
  } catch {
    return false;
  }
}

/**
 * Login helper (supports Google Auth simulation)
 */
export async function login(page, credentials) {
  await page.goto('/login');
  
  // For now, we'll handle the actual Google Auth flow
  // In production, you might want to use Firebase Auth Emulator
  await page.click('button:has-text("Sign in with Google")');
  
  // Wait for redirect back to the app
  await page.waitForURL(/\/(home|shop|profile)/i, { timeout: 30000 });
  await waitForPageReady(page);
}

/**
 * Logout helper
 */
export async function logout(page) {
  const isUserLoggedIn = await isLoggedIn(page);
  if (!isUserLoggedIn) {
    return;
  }
  
  // Try to find and click logout button
  try {
    await page.click('text=/log ?out/i', { timeout: 5000 });
    await page.waitForURL('/login', { timeout: 10000 });
  } catch (error) {
    console.warn('Could not logout via UI, clearing cookies instead');
    await page.context().clearCookies();
  }
}

/**
 * Navigate to a specific product
 */
export async function navigateToProduct(page, productSlug) {
  await page.goto(`/product/${productSlug}`);
  await waitForPageReady(page);
}

/**
 * Add product to cart with variant selection
 */
export async function addToCart(page, { size, color }) {
  // Select size
  if (size) {
    await page.click(`button:has-text("${size}")`);
  }
  
  // Select color (if color selector exists)
  if (color) {
    const colorButton = page.locator(`button[aria-label*="${color}"], button[title*="${color}"]`).first();
    if (await colorButton.isVisible({ timeout: 2000 })) {
      await colorButton.click();
    }
  }
  
  // Add to cart
  await page.click('button:has-text("Add to Cart")');
  
  // Wait for success feedback
  await page.waitForSelector('text=/added to cart/i', { timeout: 5000 });
}

/**
 * Navigate to cart
 */
export async function goToCart(page) {
  await page.goto('/cart');
  await waitForPageReady(page);
}

/**
 * Proceed to checkout
 */
export async function proceedToCheckout(page) {
  await page.click('button:has-text("Proceed to Checkout")');
  await page.waitForURL('/checkout', { timeout: 10000 });
  await waitForPageReady(page);
}

/**
 * Fill delivery address
 */
export async function fillDeliveryAddress(page, address) {
  await page.fill('input[name="fullName"], input[placeholder*="Full Name"]', address.fullName);
  await page.fill('input[name="mobileNumber"], input[placeholder*="Mobile"], input[placeholder*="Phone"]', address.mobileNumber);
  await page.fill('input[name="houseAddress"], input[placeholder*="House"], input[placeholder*="Address Line"]', address.houseAddress);
  await page.fill('input[name="area"], input[placeholder*="Area"]', address.area || '');
  await page.fill('input[name="city"], input[placeholder*="City"]', address.city);
  await page.fill('input[name="state"], input[placeholder*="State"]', address.state);
  await page.fill('input[name="pincode"], input[placeholder*="PIN"]', address.pincode);
}

/**
 * Complete order
 */
export async function completeOrder(page) {
  await page.click('button:has-text("Complete Order")');
  
  // Wait for either success or error
  await page.waitForSelector('text=/order placed|error|failed/i', { timeout: 15000 });
}

/**
 * Extract error message from page
 */
export async function getErrorMessage(page) {
  try {
    const errorElement = await page.locator('[role="alert"], .error, .alert-error, text=/error|failed/i').first();
    if (await errorElement.isVisible({ timeout: 2000 })) {
      return await errorElement.textContent();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Take a screenshot with a descriptive name
 */
export async function takeScreenshot(page, name, testInfo) {
  const sanitizedName = name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${sanitizedName}-${timestamp}.png`;
  
  await page.screenshot({
    path: `test-results/screenshots/${filename}`,
    fullPage: true,
  });
  
  if (testInfo) {
    await testInfo.attach(name, {
      path: `test-results/screenshots/${filename}`,
      contentType: 'image/png',
    });
  }
  
  return filename;
}

/**
 * Save test artifacts
 */
export function saveTestArtifacts(testInfo, { consoleMessages, errors, networkFailures }) {
  if (consoleMessages && consoleMessages.length > 0) {
    testInfo.attach('console-logs', {
      body: JSON.stringify(consoleMessages, null, 2),
      contentType: 'application/json',
    });
  }
  
  if (errors && errors.length > 0) {
    testInfo.attach('errors', {
      body: JSON.stringify(errors, null, 2),
      contentType: 'application/json',
    });
  }
  
  if (networkFailures && networkFailures.length > 0) {
    testInfo.attach('network-failures', {
      body: JSON.stringify(networkFailures, null, 2),
      contentType: 'application/json',
    });
  }
}

/**
 * Generate test data
 */
export function generateTestData() {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  
  return {
    customer: {
      fullName: `Test Customer ${random}`,
      mobileNumber: `9${Math.floor(100000000 + Math.random() * 900000000)}`,
      houseAddress: `${Math.floor(Math.random() * 999) + 1} Test Street`,
      area: 'Test Area',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400001',
    },
    admin: {
      email: process.env.TEST_ADMIN_EMAIL || 'admin@streettheoryy.com',
      password: process.env.TEST_ADMIN_PASSWORD || 'test-password',
    },
  };
}
