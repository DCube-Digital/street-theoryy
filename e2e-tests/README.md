# Street Theory E2E Tests

Comprehensive end-to-end tests for the Street Theory ecommerce platform using Playwright.

## Setup

### Prerequisites

1. Node.js installed
2. Project dependencies installed (`npm install`)
3. Firebase project configured

### Installation

```bash
# Install Playwright browsers
npx playwright install chromium

# Copy environment template
copy .env.test.example .env.test

# Configure .env.test with your test credentials
```

### Configuration

Edit `.env.test` with your test environment settings:

- `PLAYWRIGHT_BASE_URL`: The URL where your app is running (default: http://localhost:5173)
- Firebase configuration for your test project
- Test admin credentials (optional)

## Running Tests

### Run all tests
```bash
npm run test:e2e
```

### Run tests with UI mode (interactive)
```bash
npm run test:e2e:ui
```

### Run tests in headed mode (see the browser)
```bash
npm run test:e2e:headed
```

### Debug tests
```bash
npm run test:e2e:debug
```

### View test report
```bash
npm run test:e2e:report
```

### Run specific test file
```bash
npx playwright test e2e-tests/customer-order-flow.spec.js
```

### Run tests matching a pattern
```bash
npx playwright test --grep "should complete order"
```

## Test Structure

### Test Files

- `customer-auth.spec.js` - Customer authentication tests
- `customer-order-flow.spec.js` - Complete order flow from product selection to checkout
- `cart.spec.js` - Shopping cart functionality tests

### Test Helpers

Located in `fixtures/test-helpers.js`:

- Console and network monitoring
- Page navigation helpers
- Form filling utilities
- Screenshot and artifact capture

## Test Features

### Automatic Monitoring

All tests automatically capture:

- ✅ Browser console messages (logs, warnings, errors)
- ✅ Network failures and HTTP errors
- ✅ JavaScript errors
- ✅ Screenshots on failure
- ✅ Video recordings on failure
- ✅ Execution traces on failure

### Artifacts

Failed test artifacts are saved to:

- `test-results/` - Test execution data
- `test-results/screenshots/` - Failure screenshots
- `test-results/videos/` - Video recordings
- `playwright-report/` - HTML report

## Writing New Tests

### Basic Test Template

```javascript
import { test, expect } from '@playwright/test';
import {
  setupConsoleCapture,
  setupNetworkCapture,
  waitForPageReady,
  takeScreenshot,
  saveTestArtifacts,
} from './fixtures/test-helpers.js';

test.describe('Feature Name', () => {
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
  
  test('should do something', async ({ page }) => {
    await page.goto('/');
    await waitForPageReady(page);
    
    // Your test code here
    
    await takeScreenshot(page, 'test-state', null);
  });
});
```

## Known Issues

### Current Bugs Being Tested

1. **Order Creation Firestore Permission Error**
   - **Test**: `customer-order-flow.spec.js` - "should complete order flow"
   - **Error**: "Order creation write commit was denied by Firestore security rules"
   - **Cause**: Counter document creation/update permission issue
   - **Status**: ⚠️ Documented in test, fix needed in orderService.js or firestore.rules

## Troubleshooting

### Tests timing out

- Increase timeout in `playwright.config.js`
- Check if dev server started properly
- Verify network connectivity to Firebase

### Authentication issues

- Tests require a logged-in session
- Use Google Auth or implement Firebase Auth Emulator
- Some tests will skip if user not logged in

### Firestore permission errors

- Verify Firestore rules are deployed
- Check counter documents exist in Firestore
- Ensure test user has proper permissions

### Browser not installing

```bash
# Manually install browsers
npx playwright install chromium --with-deps
```

## CI/CD Integration

Tests are configured for CI/CD with:

- Automatic retries on failure (2 retries in CI)
- Parallel execution disabled (to avoid database conflicts)
- HTML and JSON reporters
- Artifact retention on failure

### GitHub Actions Example

```yaml
- name: Install dependencies
  run: npm ci
  
- name: Install Playwright
  run: npx playwright install chromium --with-deps
  
- name: Run E2E tests
  run: npm run test:e2e
  env:
    CI: true
    
- name: Upload test results
  if: failure()
  uses: actions/upload-artifact@v3
  with:
    name: playwright-report
    path: playwright-report/
```

## Best Practices

1. **Isolate tests**: Each test should be independent
2. **Use test data**: Generate unique test data to avoid conflicts
3. **Clean up**: Remove test data after tests (when possible)
4. **Handle async**: Always wait for elements and state changes
5. **Capture context**: Take screenshots at key points
6. **Monitor console**: Check for errors that don't throw
7. **Test failures**: Write tests that document known bugs

## Firebase Emulator (Recommended)

For true isolation, use Firebase Emulator:

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Start emulators
firebase emulators:start

# Update .env.test
USE_FIREBASE_EMULATOR=true
FIREBASE_EMULATOR_HOST=localhost:8080
```

## Support

For issues or questions:

1. Check test output and artifacts
2. Review console logs and network captures
3. Run tests in debug mode
4. Check Firebase console for data issues
