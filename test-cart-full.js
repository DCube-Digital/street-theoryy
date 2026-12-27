import { chromium } from 'playwright';

(async () => {
  console.log('🛒 Testing Cart Functionality\n');
  console.log('═'.repeat(70));
  
  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 300
  });
  
  const page = await browser.newPage();
  
  const errors = [];
  page.on('pageerror', error => {
    errors.push(error.message);
    console.log('❌ JS ERROR:', error.message);
  });
  
  try {
    // Step 1: Go to homepage
    console.log('\n📍 Step 1: Loading homepage...');
    await page.goto('http://localhost:5174/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'cart-test-1-home.png' });
    console.log('✅ Homepage loaded');
    
    // Step 2: Navigate to Shop
    console.log('\n📍 Step 2: Going to Shop page...');
    await page.click('text=SHOP');
    await page.waitForURL('**/shop');
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'cart-test-2-shop.png' });
    console.log('✅ Shop page loaded');
    
    // Check if products are visible
    const productCount = await page.locator('[data-testid="product-card"]').count();
    console.log(`   Found ${productCount} products`);
    
    if (productCount === 0) {
      console.log('⚠️  No products visible');
    }
    
    // Step 3: Click on first product
    console.log('\n📍 Step 3: Clicking first product...');
    const firstProduct = page.locator('[data-testid="product-card"]').first();
    await firstProduct.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'cart-test-3-product.png' });
    console.log('✅ Product details page loaded');
    
    // Step 4: Add to cart
    console.log('\n📍 Step 4: Adding product to cart...');
    
    // Check if size selection is required
    const sizeButtons = await page.locator('button:has-text("S"), button:has-text("M"), button:has-text("L")').count();
    if (sizeButtons > 0) {
      console.log('   Selecting size M...');
      await page.click('button:has-text("M")');
      await page.waitForTimeout(500);
    }
    
    // Click Add to Cart
    const addToCartBtn = page.locator('button:has-text("Add to Cart"), button:has-text("Add To Cart")').first();
    await addToCartBtn.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'cart-test-4-added.png' });
    console.log('✅ Clicked Add to Cart');
    
    // Check for success message or cart badge update
    const cartBadge = await page.locator('[data-testid="cart-badge"], .cart-badge').textContent().catch(() => '0');
    console.log(`   Cart badge shows: ${cartBadge}`);
    
    // Step 5: Go to cart
    console.log('\n📍 Step 5: Navigating to Cart page...');
    await page.click('a[href="/cart"], text=CART');
    await page.waitForURL('**/cart');
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'cart-test-5-cart.png' });
    console.log('✅ Cart page loaded');
    
    // Step 6: Analyze cart page
    console.log('\n📍 Step 6: Analyzing Cart page...');
    
    const pageContent = await page.textContent('body');
    
    // Check for empty cart message
    if (pageContent.toLowerCase().includes('empty')) {
      console.log('⚠️  Cart shows as EMPTY');
    } else {
      console.log('✅ Cart has items');
    }
    
    // Count cart items
    const cartItems = await page.locator('[data-testid="cart-item"], .cart-item').count();
    console.log(`   Cart items: ${cartItems}`);
    
    // Check for quantity controls
    const qtyInputs = await page.locator('input[type="number"]').count();
    console.log(`   Quantity inputs: ${qtyInputs}`);
    
    // Check for increase/decrease buttons
    const increaseButtons = await page.locator('button:has-text("+"), button[aria-label*="increase"]').count();
    const decreaseButtons = await page.locator('button:has-text("-"), button[aria-label*="decrease"]').count();
    console.log(`   Increase buttons: ${increaseButtons}`);
    console.log(`   Decrease buttons: ${decreaseButtons}`);
    
    // Check for remove buttons
    const removeButtons = await page.locator('button:has-text("Remove"), button[aria-label*="remove"]').count();
    console.log(`   Remove buttons: ${removeButtons}`);
    
    // Check for prices
    const hasSubtotal = pageContent.includes('Subtotal');
    const hasTotal = pageContent.includes('Total');
    console.log(`   Subtotal visible: ${hasSubtotal ? 'Yes' : 'No'}`);
    console.log(`   Total visible: ${hasTotal ? 'Yes' : 'No'}`);
    
    // Check for checkout button
    const checkoutBtn = await page.locator('button:has-text("Checkout"), a:has-text("Checkout")').count();
    console.log(`   Checkout button: ${checkoutBtn > 0 ? 'Yes' : 'No'}`);
    
    // Step 7: Test quantity controls (if items exist)
    if (cartItems > 0 && increaseButtons > 0) {
      console.log('\n📍 Step 7: Testing quantity controls...');
      
      // Get current quantity
      const qtyInput = page.locator('input[type="number"]').first();
      const initialQty = await qtyInput.inputValue();
      console.log(`   Initial quantity: ${initialQty}`);
      
      // Click increase button
      await page.locator('button:has-text("+")').first().click();
      await page.waitForTimeout(1000);
      await page.screenshot({ path: 'cart-test-6-increased.png' });
      
      const newQty = await qtyInput.inputValue();
      console.log(`   After increase: ${newQty}`);
      
      if (parseInt(newQty) > parseInt(initialQty)) {
        console.log('✅ Quantity increase works');
      } else {
        console.log('❌ Quantity increase FAILED');
      }
    }
    
    // Step 8: Test remove button (if exists)
    if (removeButtons > 0) {
      console.log('\n📍 Step 8: Testing remove button...');
      await page.locator('button:has-text("Remove")').first().click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: 'cart-test-7-removed.png' });
      
      const remainingItems = await page.locator('[data-testid="cart-item"], .cart-item').count();
      console.log(`   Items after remove: ${remainingItems}`);
      
      if (remainingItems < cartItems) {
        console.log('✅ Remove works');
      } else {
        console.log('❌ Remove FAILED');
      }
    }
    
    // Final summary
    console.log('\n' + '═'.repeat(70));
    console.log('📊 CART TEST SUMMARY');
    console.log('═'.repeat(70));
    console.log(`JavaScript Errors: ${errors.length}`);
    console.log(`Cart Items Found: ${cartItems}`);
    console.log(`Quantity Controls: ${qtyInputs > 0 ? 'Present' : 'Missing'}`);
    console.log(`Remove Buttons: ${removeButtons > 0 ? 'Present' : 'Missing'}`);
    console.log(`Checkout Button: ${checkoutBtn > 0 ? 'Present' : 'Missing'}`);
    console.log(`Price Display: ${hasSubtotal && hasTotal ? 'Complete' : 'Incomplete'}`);
    
    if (errors.length === 0 && cartItems > 0) {
      console.log('\n✅ CART FUNCTIONALITY: WORKING');
    } else if (errors.length === 0 && cartItems === 0) {
      console.log('\n⚠️  CART FUNCTIONALITY: Needs investigation (empty cart)');
    } else {
      console.log('\n❌ CART FUNCTIONALITY: ERRORS FOUND');
      console.log('\nErrors:');
      errors.forEach((err, i) => console.log(`  ${i + 1}. ${err}`));
    }
    
    console.log('\n📸 Screenshots saved:');
    console.log('  - cart-test-1-home.png');
    console.log('  - cart-test-2-shop.png');
    console.log('  - cart-test-3-product.png');
    console.log('  - cart-test-4-added.png');
    console.log('  - cart-test-5-cart.png');
    
  } catch (error) {
    console.log('\n❌ TEST FAILED:', error.message);
    await page.screenshot({ path: 'cart-test-error.png' });
  }
  
  console.log('\n👀 Browser will stay open for 30 seconds...');
  await page.waitForTimeout(30000);
  
  await browser.close();
  console.log('\n✅ Test complete!');
})();
