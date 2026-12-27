import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  let jsError = null;
  
  page.on('pageerror', error => {
    jsError = error.message;
    console.log('\n❌ JAVASCRIPT ERROR FOUND:');
    console.log('═'.repeat(70));
    console.log(error.message);
    console.log('═'.repeat(70));
    console.log('\nStack:', error.stack);
  });
  
  console.log('Loading page...');
  
  try {
    await page.goto('http://localhost:5174/', { timeout: 8000 });
  } catch (err) {
    console.log('Page load timeout (expected if JS crashed)');
  }
  
  await page.waitForTimeout(3000);
  
  if (!jsError) {
    console.log('\n✅ No JavaScript errors detected!');
    console.log('Checking if content is visible...');
    
    const bodyText = await page.textContent('body');
    console.log('Body text length:', bodyText.length);
    
    if (bodyText.length > 100) {
      console.log('✅ Page has content! White screen should be fixed.');
    } else {
      console.log('⚠️ Page loaded but very little content.');
    }
  }
  
  await page.screenshot({ path: 'current-state.png', fullPage: true });
  console.log('\n📸 Screenshot saved to: current-state.png');
  
  console.log('\nBrowser staying open for 20 seconds...');
  await page.waitForTimeout(20000);
  
  await browser.close();
})();
