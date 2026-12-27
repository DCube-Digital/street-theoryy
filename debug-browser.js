import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 1000 
  });
  
  const context = await browser.newContext();
  const page = await context.newPage();
  
  // Listen for console messages
  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    console.log(`[${type.toUpperCase()}] ${text}`);
  });
  
  // Listen for errors
  page.on('pageerror', error => {
    console.log('❌ PAGE ERROR:', error.message);
    console.log('Stack:', error.stack);
  });
  
  // Listen for failed requests
  page.on('requestfailed', request => {
    console.log('❌ REQUEST FAILED:', request.url());
    console.log('Failure:', request.failure());
  });
  
  console.log('🌐 Opening http://localhost:5174/');
  
  try {
    await page.goto('http://localhost:5174/', { 
      waitUntil: 'networkidle',
      timeout: 10000 
    });
    
    console.log('✅ Page loaded');
    
    // Wait a bit to see what happens
    await page.waitForTimeout(5000);
    
    // Take a screenshot
    await page.screenshot({ path: 'debug-screenshot.png', fullPage: true });
    console.log('📸 Screenshot saved to debug-screenshot.png');
    
    // Get page title
    const title = await page.title();
    console.log('📄 Page title:', title);
    
    // Check if there's any visible content
    const bodyText = await page.textContent('body');
    console.log('📝 Body text length:', bodyText.length);
    
    if (bodyText.length < 50) {
      console.log('⚠️ Very little content on page!');
      console.log('Body content:', bodyText);
    }
    
  } catch (error) {
    console.log('❌ ERROR:', error.message);
  }
  
  console.log('\n👀 Browser will stay open for 30 seconds so you can inspect...');
  await page.waitForTimeout(30000);
  
  await browser.close();
})();
