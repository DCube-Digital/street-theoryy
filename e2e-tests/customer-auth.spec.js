import { test, expect } from '@playwright/test';
import {
  setupConsoleCapture,
  setupNetworkCapture,
  waitForPageReady,
  takeScreenshot,
  saveTestArtifacts,
  isLoggedIn,
  logout,
} from './fixtures/test-helpers.js';

test.describe('Customer Authentication', () => {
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
      
      console.log('\n=== TEST FAILURE DETAILS ===');
      console.log('Console Errors:', JSON.stringify(errors, null, 2));
      console.log('Network Failures:', JSON.stringify(networkFailures, null, 2));
      console.log('============================\n');
    }
  });
  
  test('should load login page successfully', async ({ page }) => {
    await page.goto('/login');
    await waitForPageReady(page);
    
    // Check for Google Sign In button
    const googleSignInButton = page.locator('button:has-text("Sign in with Google"), button:has-text("Continue with Google")');
    await expect(googleSignInButton).toBeVisible({ timeout: 10000 });
    
    // Check for no console errors
    const criticalErrors = errors.filter(e => 
      !e.text?.includes('warning') && 
      !e.message?.includes('warning')
    );
    
    expect(criticalErrors.length).toBe(0);
    await takeScreenshot(page, 'login-page-loaded', null);
  });
  
  test('should show appropriate UI when not logged in', async ({ page }) => {
    await page.goto('/');
    await waitForPageReady(page);
    
    const loggedIn = await isLoggedIn(page);
    
    if (!loggedIn) {
      // Should see login/signup options in header
      const authLinks = page.locator('a[href="/login"], button:has-text("Sign In"), button:has-text("Login")');
      await expect(authLinks.first()).toBeVisible({ timeout: 5000 });
    }
    
    await takeScreenshot(page, 'homepage-not-logged-in', null);
  });
  
  test('should redirect to login when accessing protected routes', async ({ page }) => {
    // Clear any existing session
    await page.context().clearCookies();
    await page.context().clearPermissions();
    
    // Try to access profile page
    await page.goto('/profile');
    
    // Should redirect to login
    await page.waitForURL('/login', { timeout: 10000 });
    await waitForPageReady(page);
    
    expect(page.url()).toContain('/login');
    await takeScreenshot(page, 'redirected-to-login', null);
  });
  
  test('should protect checkout page from unauthenticated users', async ({ page }) => {
    // Clear any existing session
    await page.context().clearCookies();
    
    // Try to access checkout
    await page.goto('/checkout');
    
    // Should redirect to login or show auth required message
    await page.waitForTimeout(2000);
    
    const currentUrl = page.url();
    const hasAuthError = await page.locator('text=/login|sign in|authenticate/i').isVisible({ timeout: 2000 });
    
    expect(currentUrl.includes('/login') || hasAuthError).toBeTruthy();
    await takeScreenshot(page, 'checkout-auth-required', null);
  });
  
  test('should handle logout successfully', async ({ page }) => {
    await page.goto('/');
    await waitForPageReady(page);
    
    const loggedIn = await isLoggedIn(page);
    
    if (loggedIn) {
      await logout(page);
      
      // Verify logged out
      await page.waitForTimeout(1000);
      const stillLoggedIn = await isLoggedIn(page);
      expect(stillLoggedIn).toBe(false);
      
      await takeScreenshot(page, 'after-logout', null);
    } else {
      test.skip(true, 'User must be logged in to test logout');
    }
  });
  
  test('should maintain session across page navigation', async ({ page }) => {
    await page.goto('/');
    await waitForPageReady(page);
    
    const initialLoginState = await isLoggedIn(page);
    
    if (initialLoginState) {
      // Navigate to different pages
      await page.goto('/shop');
      await waitForPageReady(page);
      expect(await isLoggedIn(page)).toBe(true);
      
      await page.goto('/profile');
      await waitForPageReady(page);
      expect(await isLoggedIn(page)).toBe(true);
      
      await page.goto('/');
      await waitForPageReady(page);
      expect(await isLoggedIn(page)).toBe(true);
    } else {
      test.skip(true, 'User must be logged in for this test');
    }
  });
});
