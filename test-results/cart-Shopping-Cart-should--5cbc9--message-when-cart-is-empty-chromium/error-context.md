# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: cart.spec.js >> Shopping Cart >> should display empty cart message when cart is empty
- Location: e2e-tests\cart.spec.js:32:3

# Error details

```
Error: page.screenshot: Target page, context or browser has been closed
```

# Test source

```ts
  128 |     console.warn('Could not logout via UI, clearing cookies instead');
  129 |     await page.context().clearCookies();
  130 |   }
  131 | }
  132 | 
  133 | /**
  134 |  * Navigate to a specific product
  135 |  */
  136 | export async function navigateToProduct(page, productSlug) {
  137 |   await page.goto(`/product/${productSlug}`);
  138 |   await waitForPageReady(page);
  139 | }
  140 | 
  141 | /**
  142 |  * Add product to cart with variant selection
  143 |  */
  144 | export async function addToCart(page, { size, color }) {
  145 |   // Select size
  146 |   if (size) {
  147 |     await page.click(`button:has-text("${size}")`);
  148 |   }
  149 |   
  150 |   // Select color (if color selector exists)
  151 |   if (color) {
  152 |     const colorButton = page.locator(`button[aria-label*="${color}"], button[title*="${color}"]`).first();
  153 |     if (await colorButton.isVisible({ timeout: 2000 })) {
  154 |       await colorButton.click();
  155 |     }
  156 |   }
  157 |   
  158 |   // Add to cart
  159 |   await page.click('button:has-text("Add to Cart")');
  160 |   
  161 |   // Wait for success feedback
  162 |   await page.waitForSelector('text=/added to cart/i', { timeout: 5000 });
  163 | }
  164 | 
  165 | /**
  166 |  * Navigate to cart
  167 |  */
  168 | export async function goToCart(page) {
  169 |   await page.goto('/cart');
  170 |   await waitForPageReady(page);
  171 | }
  172 | 
  173 | /**
  174 |  * Proceed to checkout
  175 |  */
  176 | export async function proceedToCheckout(page) {
  177 |   await page.click('button:has-text("Proceed to Checkout")');
  178 |   await page.waitForURL('/checkout', { timeout: 10000 });
  179 |   await waitForPageReady(page);
  180 | }
  181 | 
  182 | /**
  183 |  * Fill delivery address
  184 |  */
  185 | export async function fillDeliveryAddress(page, address) {
  186 |   await page.fill('input[name="fullName"], input[placeholder*="Full Name"]', address.fullName);
  187 |   await page.fill('input[name="mobileNumber"], input[placeholder*="Mobile"], input[placeholder*="Phone"]', address.mobileNumber);
  188 |   await page.fill('input[name="houseAddress"], input[placeholder*="House"], input[placeholder*="Address Line"]', address.houseAddress);
  189 |   await page.fill('input[name="area"], input[placeholder*="Area"]', address.area || '');
  190 |   await page.fill('input[name="city"], input[placeholder*="City"]', address.city);
  191 |   await page.fill('input[name="state"], input[placeholder*="State"]', address.state);
  192 |   await page.fill('input[name="pincode"], input[placeholder*="PIN"]', address.pincode);
  193 | }
  194 | 
  195 | /**
  196 |  * Complete order
  197 |  */
  198 | export async function completeOrder(page) {
  199 |   await page.click('button:has-text("Complete Order")');
  200 |   
  201 |   // Wait for either success or error
  202 |   await page.waitForSelector('text=/order placed|error|failed/i', { timeout: 15000 });
  203 | }
  204 | 
  205 | /**
  206 |  * Extract error message from page
  207 |  */
  208 | export async function getErrorMessage(page) {
  209 |   try {
  210 |     const errorElement = await page.locator('[role="alert"], .error, .alert-error, text=/error|failed/i').first();
  211 |     if (await errorElement.isVisible({ timeout: 2000 })) {
  212 |       return await errorElement.textContent();
  213 |     }
  214 |   } catch {
  215 |     return null;
  216 |   }
  217 |   return null;
  218 | }
  219 | 
  220 | /**
  221 |  * Take a screenshot with a descriptive name
  222 |  */
  223 | export async function takeScreenshot(page, name, testInfo) {
  224 |   const sanitizedName = name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
  225 |   const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  226 |   const filename = `${sanitizedName}-${timestamp}.png`;
  227 |   
> 228 |   await page.screenshot({
      |              ^ Error: page.screenshot: Target page, context or browser has been closed
  229 |     path: `test-results/screenshots/${filename}`,
  230 |     fullPage: true,
  231 |   });
  232 |   
  233 |   if (testInfo) {
  234 |     await testInfo.attach(name, {
  235 |       path: `test-results/screenshots/${filename}`,
  236 |       contentType: 'image/png',
  237 |     });
  238 |   }
  239 |   
  240 |   return filename;
  241 | }
  242 | 
  243 | /**
  244 |  * Save test artifacts
  245 |  */
  246 | export function saveTestArtifacts(testInfo, { consoleMessages, errors, networkFailures }) {
  247 |   if (consoleMessages && consoleMessages.length > 0) {
  248 |     testInfo.attach('console-logs', {
  249 |       body: JSON.stringify(consoleMessages, null, 2),
  250 |       contentType: 'application/json',
  251 |     });
  252 |   }
  253 |   
  254 |   if (errors && errors.length > 0) {
  255 |     testInfo.attach('errors', {
  256 |       body: JSON.stringify(errors, null, 2),
  257 |       contentType: 'application/json',
  258 |     });
  259 |   }
  260 |   
  261 |   if (networkFailures && networkFailures.length > 0) {
  262 |     testInfo.attach('network-failures', {
  263 |       body: JSON.stringify(networkFailures, null, 2),
  264 |       contentType: 'application/json',
  265 |     });
  266 |   }
  267 | }
  268 | 
  269 | /**
  270 |  * Generate test data
  271 |  */
  272 | export function generateTestData() {
  273 |   const timestamp = Date.now();
  274 |   const random = Math.random().toString(36).substring(7);
  275 |   
  276 |   return {
  277 |     customer: {
  278 |       fullName: `Test Customer ${random}`,
  279 |       mobileNumber: `9${Math.floor(100000000 + Math.random() * 900000000)}`,
  280 |       houseAddress: `${Math.floor(Math.random() * 999) + 1} Test Street`,
  281 |       area: 'Test Area',
  282 |       city: 'Mumbai',
  283 |       state: 'Maharashtra',
  284 |       pincode: '400001',
  285 |     },
  286 |     admin: {
  287 |       email: process.env.TEST_ADMIN_EMAIL || 'admin@streettheoryy.com',
  288 |       password: process.env.TEST_ADMIN_PASSWORD || 'test-password',
  289 |     },
  290 |   };
  291 | }
  292 | 
```