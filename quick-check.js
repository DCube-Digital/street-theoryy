import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  const errors = [];
  
  page.on('pageerror', error => {
    errors.push(error.message);
  });
  
  try {
    await page.goto('http://localhost:5174/', { timeout: 5000 });
    await page.waitForTimeout(2000);
    
    const bodyText = await page.textContent('body');
    
    if (errors.length > 0) {
      console.log('ERRORS FOUND:');
      errors.forEach(err => console.log('  -', err));
    } else if (bodyText.length > 100) {
      console.log('SUCCESS! Page loaded with content.');
    } else {
      console.log('WARNING: Page loaded but very little content.');
    }
  } catch (err) {
    console.log('FAIL:', err.message);
  }
  
  await browser.close();
})();
