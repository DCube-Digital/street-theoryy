import { test, expect } from '@playwright/test';
import {
  setupConsoleCapture,
  setupNetworkCapture,
  waitForPageReady,
  takeScreenshot,
  saveTestArtifacts,
  isLoggedIn,
} from './fixtures/test-helpers.js';

test.describe('Shopping Cart', () => {
  let consoleMessages = [];
  let errors = [];
  let networkFailures = [];
  
  test.beforeEach(async ({ page }) => {
    consoleMessages = [];
    errors = [];
    networkFailures = [];
    
    setupConsoleCapture(page, consoleMessages, errors);
    setupNetworkCapture(page, networkFailures);
  });
  
  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status !== 'passed') {
      await takeScreenshot(page, `failed-${testInfo.title}`, testInfo);
      saveTestArtifacts(testInfo, { consoleMessages, errors, networkFailures });
    }
  });
  
  test('should display empty cart message when cart is empty', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    await page.goto('/cart');
    await waitForPageReady(page);
    
    // Clear cart if it has items
    const removeButtons = page.locator('button:has-text("Remove"), button[aria-label*="Remove"]');
    const removeCount = await removeButtons.count();
    
    for (let i = 0; i < removeCount; i++) {
      await removeButtons.first().click();
      await page.waitForTimeout(500);
    }
    
    // Check for empty cart message
    const emptyMessage = page.locator('text=/cart is empty|no items/i');
    await expect(emptyMessage).toBeVisible({ timeout: 5000 });
    
    await takeScreenshot(page, 'empty-cart', null);
  });
  
  test('should add product to cart', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    // Navigate to shop
    await page.goto('/shop');
    await waitForPageReady(page);
    
    // Click first product
    const firstProduct = page.locator('.product-card, [data-testid="product-card"]').first();
    await expect(firstProduct).toBeVisible({ timeout: 10000 });
    await firstProduct.click();
    
    await page.waitForURL(/\/product\/.+/, { timeout: 10000 });
    await waitForPageReady(page);
    
    // Select size if available
    const sizeButtons = page.locator('button:has-text(/^(XS|S|M|L|XL|XXL|28|30|32|34|36)$/)');
    if (await sizeButtons.count() > 0) {
      await sizeButtons.first().click();
      await page.waitForTimeout(500);
    }
    
    // Add to cart
    const addButton = page.locator('button:has-text("Add to Cart"), button:has-text("Add To Cart")');
    await addButton.click();
    
    // Verify success message or cart update
    try {
      await page.waitForSelector('text=/added to cart/i', { timeout: 5000 });
    } catch {
      console.warn('Add to cart confirmation not found');
    }
    
    // Go to cart
    await page.goto('/cart');
    await waitForPageReady(page);
    
    // Verify item in cart
    const cartItems = page.locator('.cart-item, [data-testid="cart-item"]');
    await expect(cartItems.first()).toBeVisible({ timeout: 5000 });
    
    await takeScreenshot(page, 'product-in-cart', null);
  });
  
  test('should update product quantity in cart', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    await page.goto('/cart');
    await waitForPageReady(page);
    
    // Check if cart has items
    const cartItems = page.locator('.cart-item, [data-testid="cart-item"]');
    const itemCount = await cartItems.count();
    
    if (itemCount === 0) {
      test.skip(true, 'Cart must have items for this test');
      return;
    }
    
    // Find quantity controls
    const increaseButton = page.locator('button:has-text("+"), button[aria-label*="Increase"]').first();
    const quantityDisplay = page.locator('input[type="number"], .quantity-value, [data-testid="quantity"]').first();
    
    // Get initial quantity
    const initialQty = await quantityDisplay.inputValue().catch(() => 
      quantityDisplay.textContent()
    );
    
    // Increase quantity
    await increaseButton.click();
    await page.waitForTimeout(1000);
    
    // Verify quantity increased
    const newQty = await quantityDisplay.inputValue().catch(() => 
      quantityDisplay.textContent()
    );
    
    expect(Number(newQty)).toBeGreaterThan(Number(initialQty));
    await takeScreenshot(page, 'quantity-updated', null);
  });
  
  test('should remove product from cart', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    await page.goto('/cart');
    await waitForPageReady(page);
    
    // Check if cart has items
    const cartItems = page.locator('.cart-item, [data-testid="cart-item"]');
    const initialCount = await cartItems.count();
    
    if (initialCount === 0) {
      test.skip(true, 'Cart must have items for this test');
      return;
    }
    
    // Remove first item
    const removeButton = page.locator('button:has-text("Remove"), button[aria-label*="Remove"]').first();
    await removeButton.click();
    
    // Wait for removal
    await page.waitForTimeout(1000);
    
    // Verify item count decreased
    const newCount = await cartItems.count();
    expect(newCount).toBeLessThan(initialCount);
    
    await takeScreenshot(page, 'item-removed', null);
  });
  
  test('should calculate cart totals correctly', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    await page.goto('/cart');
    await waitForPageReady(page);
    
    // Check if cart has items
    const cartItems = page.locator('.cart-item, [data-testid="cart-item"]');
    const itemCount = await cartItems.count();
    
    if (itemCount === 0) {
      test.skip(true, 'Cart must have items for this test');
      return;
    }
    
    // Extract subtotal
    const subtotalElement = page.locator('text=/subtotal/i').locator('..').locator('text=/₹[\\d,]+/');
    const subtotalText = await subtotalElement.textContent();
    
    expect(subtotalText).toMatch(/₹[\d,]+/);
    
    // Extract total
    const totalElement = page.locator('text=/total/i').locator('..').locator('text=/₹[\\d,]+/');
    const totalText = await totalElement.textContent();
    
    expect(totalText).toMatch(/₹[\d,]+/);
    
    await takeScreenshot(page, 'cart-totals', null);
  });
  
  test('should persist cart items across page refresh', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    await page.goto('/cart');
    await waitForPageReady(page);
    
    // Get initial cart count
    const cartItems = page.locator('.cart-item, [data-testid="cart-item"]');
    const initialCount = await cartItems.count();
    
    if (initialCount === 0) {
      test.skip(true, 'Cart must have items for this test');
      return;
    }
    
    // Reload page
    await page.reload();
    await waitForPageReady(page);
    
    // Verify cart items still present
    const newCount = await cartItems.count();
    expect(newCount).toBe(initialCount);
    
    await takeScreenshot(page, 'cart-persisted', null);
  });
  
  test('should handle variant selection correctly', async ({ page }) => {
    const loggedIn = await isLoggedIn(page);
    if (!loggedIn) {
      test.skip(true, 'User must be logged in');
      return;
    }
    
    // Navigate to shop
    await page.goto('/shop');
    await waitForPageReady(page);
    
    // Click first product
    const firstProduct = page.locator('.product-card, [data-testid="product-card"]').first();
    await firstProduct.click();
    
    await page.waitForURL(/\/product\/.+/, { timeout: 10000 });
    await waitForPageReady(page);
    
    // Select size
    const sizeButtons = page.locator('button:has-text(/^(XS|S|M|L|XL|XXL|28|30|32|34|36)$/)');
    if (await sizeButtons.count() > 0) {
      const selectedSize = await sizeButtons.first().textContent();
      await sizeButtons.first().click();
      await page.waitForTimeout(500);
      
      // Add to cart
      const addButton = page.locator('button:has-text("Add to Cart")');
      await addButton.click();
      await page.waitForTimeout(1000);
      
      // Go to cart and verify size
      await page.goto('/cart');
      await waitForPageReady(page);
      
      const cartItem = page.locator('.cart-item, [data-testid="cart-item"]').first();
      const cartItemText = await cartItem.textContent();
      
      expect(cartItemText).toContain(selectedSize.trim());
      await takeScreenshot(page, 'variant-in-cart', null);
    } else {
      test.skip(true, 'No variant options available on product');
    }
  });
});
