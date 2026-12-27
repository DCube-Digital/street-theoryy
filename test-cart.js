import { chromium } from 'playwright';

(async () => {
  console.log('🚀 Starting Cart Section Test...\n');
  
  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 500
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  
  const page = await context.newPage();
  
  const errors = [];
  const logs = [];
  
  // Capture console logs
  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    logs.push(`[${type.toUpperCase()}] ${text}`);
    if (type === 'error') {
      console.log(`❌ [ERROR] ${text}`);
    }
  });
  
  // Capture page errors
  page.on('pageerror', error => {
    errors.push(error.message);
    console.log(`❌ PAGE ERROR: ${error.message}`);
  });
  
  // Capture failed requests
  page.on('requestfailed', request => {
    console.log(`❌ REQUEST FAILED: ${request.url()}`);
  });
  
  try {
    console.log('📄 Step 1: Loading homepage...');
    await page.goto('http://localhost:5174/', { 
      waitUntil: 'networkidle',
      timeout: 15000 
    });
    
    await page.waitForTimeout(2000);
    
    // Take screenshot of homepage
    await page.screenshot({ path: 'test-1-homepage.png', fullPage: true });
    console.log('✅ Homepage loaded - screenshot saved\n');
    
    // Check if page has content
    const bodyText = await page.textContent('body');
    if (bodyText.length < 100) {
      console.log('⚠️  WARNING: Very little content on homepage!');
      console.log('Body text:', bodyText.substring(0, 200));
      console.log('\nErrors found:', errors);
      await browser.close();
      return;
    }
    
    console.log('📄 Step 2: Navigating to Shop page...');
    // Try to click Shop link or navigate directly
    try {
      await page.click('a[href="/shop"], a:has-text("Shop")');
      await page.waitForURL('**/shop', { timeout: 5000 });
    } catch {
      await page.goto('http://localhost:5174/shop', { 
        waitUntil: 'networkidle',
        timeout: 10000 
      });
    }
    
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'test-2-shop.png', fullPage: true });
    console.log('✅ Shop page loaded\n');
    
    console.log('📄 Step 3: Looking for products...');
    // Wait for products to load
    const productsVisible = await page.locator('.product-card, [data-testid="product-card"], article').count();
    console.log(`Found ${productsVisible} product elements\n`);
    
    if (productsVisible === 0) {
      console.log('⚠️  No products found on shop page');
      console.log('Trying to find "Add to Cart" buttons...');
    }
    
    console.log('📄 Step 4: Finding Add to Cart button...');
    // Look for Add to Cart buttons
    const addToCartButtons = await page.locator('button:has-text("Add to Cart"), button:has-text("Add To Cart")').all();
    
    if (addToCartButtons.length === 0) {
      console.log('❌ No "Add to Cart" buttons found');
      console.log('Page content sample:', bodyText.substring(0, 500));
    } else {
      console.log(`✅ Found ${addToCartButtons.length} "Add to Cart" buttons\n`);
      
      console.log('📄 Step 5: Clicking first "Add to Cart" button...');
      await addToCartButtons[0].click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: 'test-3-after-add.png', fullPage: true });
      console.log('✅ Clicked Add to Cart\n');
    }
    
    console.log('📄 Step 6: Navigating to Cart page...');
    // Navigate to cart
    try {
      await page.click('a[href="/cart"], a:has-text("Cart")');
      await page.waitForURL('**/cart', { timeout: 5000 });
    } catch {
      await page.goto('http://localhost:5174/cart', { 
        waitUntil: 'networkidle',
        timeout: 10000 
      });
    }
    
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'test-4-cart.png', fullPage: true });
    console.log('✅ Cart page loaded\n');
    
    console.log('📄 Step 7: Analyzing Cart page...');
    
    // Check cart content
    const cartText = await page.textContent('body');
    
    // Look for cart elements
    const cartItems = await page.locator('[data-testid="cart-item"], .cart-item, .cart-product').count();
    console.log(`Cart items found: ${cartItems}`);
    
    // Look for empty cart message
    if (cartText.includes('empty') || cartText.includes('Empty')) {
      console.log('ℹ️  Cart appears to be empty');
    }
    
    // Check for quantity controls
    const quantityInputs = await page.locator('input[type="number"], input[aria-label*="quantity"]').count();
    console.log(`Quantity inputs found: ${quantityInputs}`);
    
    // Check for remove buttons
    const removeButtons = await page.locator('button:has-text("Remove"), button[aria-label*="remove"]').count();
    console.log(`Remove buttons found: ${removeButtons}`);
    
    // Check for checkout button
    const checkoutButtons = await page.locator('button:has-text("Checkout"), a:has-text("Checkout")').count();
    console.log(`Checkout buttons found: ${checkoutButtons}`);
    
    // Check for total/subtotal
    const hasTotals = cartText.includes('Subtotal') || cartText.includes('Total');
    console.log(`Price totals visible: ${hasTotals ? 'Yes' : 'No'}`);
    
    console.log('\n📸 Screenshots saved:');
    console.log('  - test-1-homepage.png');
    console.log('  - test-2-shop.png');
    console.log('  - test-3-after-add.png');
    console.log('  - test-4-cart.png');
    
    console.log('\n📋 Summary:');
    console.log(`  Total errors: ${errors.length}`);
    console.log(`  Cart items: ${cartItems}`);
    console.log(`  Quantity controls: ${quantityInputs}`);
    console.log(`  Remove buttons: ${removeButtons}`);
    console.log(`  Checkout buttons: ${checkoutButtons}`);
    
    if (errors.length > 0) {
      console.log('\n❌ Errors detected:');
      errors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
    } else {
      console.log('\n✅ No JavaScript errors detected!');
    }
    
  } catch (error) {
    console.log('\n❌ TEST FAILED:', error.message);
    await page.screenshot({ path: 'test-error.png', fullPage: true });
  }
  
  console.log('\n👀 Browser will stay open for 60 seconds for manual inspection...');
  await page.waitForTimeout(60000);
  
  await browser.close();
  console.log('\n✅ Test complete!');
})();
