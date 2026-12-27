import { chromium } from 'playwright';

(async () => {
  console.log('🛒 Direct Cart Page Test\n');
  
  const browser = await chromium.launch({ headless: false, slowMo: 500 });
  const page = await browser.newPage();
  
  const errors = [];
  page.on('pageerror', error => {
    errors.push(error.message);
    console.log('❌ ERROR:', error.message);
  });
  
  try {
    // Test 1: Cart page directly
    console.log('📍 Loading cart page directly...');
    await page.goto('http://localhost:5174/cart', { waitUntil: 'domcontentloaded', timeout: 10000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'cart-direct.png', fullPage: true });
    console.log('✅ Cart page loaded\n');
    
    // Analyze cart page
    const pageText = await page.textContent('body');
    
    console.log('📊 Cart Page Analysis:');
    console.log('═'.repeat(50));
    
    // Check for key elements
    const hasHeader = pageText.includes('Cart') || pageText.includes('CART');
    const isEmpty = pageText.toLowerCase().includes('empty') || pageText.toLowerCase().includes('no items');
    const hasItems = await page.locator('[data-testid="cart-item"]').count();
    const hasQtyControls = await page.locator('input[type="number"]').count();
    const hasRemoveBtn = await page.locator('button:has-text("Remove")').count();
    const hasCheckoutBtn = await page.locator('button:has-text("Checkout"), a:has-text("Checkout")').count();
    const hasSubtotal = pageText.includes('Subtotal');
    const hasTotal = pageText.includes('Total');
    
    console.log(`Header present: ${hasHeader ? 'Yes' : 'No'}`);
    console.log(`Empty message: ${isEmpty ? 'Yes' : 'No'}`);
    console.log(`Cart items: ${hasItems}`);
    console.log(`Quantity controls: ${hasQtyControls}`);
    console.log(`Remove buttons: ${hasRemoveBtn}`);
    console.log(`Checkout button: ${hasCheckoutBtn > 0 ? 'Yes' : 'No'}`);
    console.log(`Subtotal displayed: ${hasSubtotal ? 'Yes' : 'No'}`);
    console.log(`Total displayed: ${hasTotal ? 'Yes' : 'No'}`);
    console.log(`JavaScript errors: ${errors.length}`);
    
    console.log('\n' + '═'.repeat(50));
    
    if (errors.length > 0) {
      console.log('\n❌ ERRORS FOUND:');
      errors.forEach((err, i) => console.log(`${i + 1}. ${err}`));
    } else {
      console.log('\n✅ No JavaScript errors!');
    }
    
    if (isEmpty || hasItems === 0) {
      console.log('\n⚠️  Cart is empty - need to add products first');
    } else {
      console.log('\n✅ Cart has items and appears functional');
    }
    
    console.log('\n📸 Screenshot: cart-direct.png');
    
  } catch (error) {
    console.log('\n❌ FAILED:', error.message);
  }
  
  console.log('\n👀 Browser open for 30 seconds...');
  await page.waitForTimeout(30000);
  
  await browser.close();
})();
